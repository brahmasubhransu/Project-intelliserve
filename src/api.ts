import express from "express";
import { getMongoDb } from "./mongodb.js";
import { PDFParse } from "pdf-parse";
import { GoogleGenAI } from "@google/genai";

const api = express.Router();

api.use(express.json());

// Health check
api.get("/health", (req, res) => {
  console.log("Health check requested");
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

const toClientDoc = (doc: any) => {
  if (!doc) return doc;
  const { _id, ...rest } = doc;
  return { id: String(_id), ...rest };
};

const extractTextFromDataUrlPdf = async (fileData: string) => {
  const base64 = fileData.split(",")[1];
  if (!base64) return "";
  const buffer = Buffer.from(base64, "base64");
  const parser = new PDFParse({ data: buffer });
  const parsed = await parser.getText();
  return parsed.text || "";
};

api.get("/users", async (req, res) => {
  try {
    const db = await getMongoDb();
    const role = String(req.query.role || "");
    const filter = role ? { role } : {};
    const users = await db.collection("users").find(filter).sort({ createdAt: -1 }).toArray();
    res.json(users.map(toClientDoc));
  } catch (error) {
    console.error("Failed to fetch users:", error);
    res.status(500).json({ message: "Failed to fetch users" });
  }
});

api.post("/document-insights", async (req, res) => {
  try {
    const { content, chunks, fileData, mode } = req.body || {};
    let text = "";

    if (typeof content === "string" && content.trim()) {
      text = content.trim();
    } else if (Array.isArray(chunks) && chunks.length > 0) {
      text = chunks.join("\n\n").trim();
    } else if (typeof fileData === "string" && fileData.startsWith("data:application/pdf")) {
      text = await extractTextFromDataUrlPdf(fileData);
    }

    if (!text) {
      return res.status(400).json({ message: "No text content available in this document." });
    }

    if (mode === "extractText") {
      return res.json({ text });
    }

    const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ message: "Gemini API key is missing on server." });
    }

    const ai = new GoogleGenAI({ apiKey });
    if (mode === "keywords") {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Extract top 12 keywords/keyphrases from this document. Return only comma-separated values.\n\n${text}`,
      });
      const raw = (response.text || "").trim();
      const keywords = raw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 12);
      return res.json({ keywords });
    }

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Summarize this organizational document in 5-7 concise bullet points for employees.\n\n${text}`,
    });
    return res.json({ summary: response.text || "No summary generated." });
  } catch (error) {
    console.error("Failed to process document insights:", error);
    res.status(500).json({ message: "Failed to process document." });
  }
});

api.get("/users/:uid", async (req, res) => {
  try {
    const db = await getMongoDb();
    const user = await db.collection("users").findOne({ uid: req.params.uid });
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(toClientDoc(user));
  } catch (error) {
    console.error("Failed to fetch user:", error);
    res.status(500).json({ message: "Failed to fetch user" });
  }
});

api.put("/users/:uid", async (req, res) => {
  try {
    const uid = req.params.uid;
    const data = req.body || {};
    const db = await getMongoDb();
    const result = await db.collection("users").findOneAndUpdate(
      { uid },
      { $set: { ...data, uid, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
      { upsert: true, returnDocument: "after" }
    );
    res.json(toClientDoc(result));
  } catch (error) {
    console.error("Failed to upsert user:", error);
    res.status(500).json({ message: "Failed to save user" });
  }
});

export default api;
