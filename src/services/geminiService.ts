import { GoogleGenAI, Type } from "@google/genai";

// Support both AI Studio's environment and standard local Vite environment variables
const apiKey = import.meta.env.VITE_GEMINI_API_KEY;

if (!apiKey || apiKey.includes('your_api_key_here')) {
  console.error("Missing Gemini API Key! Please check your Vercel Environment Variables and ensure VITE_GEMINI_API_KEY is set.");
}

const ai = new GoogleGenAI({ apiKey: apiKey as string });

export const generateEmbedding = async (text: string) => {
  const result = await ai.models.embedContent({
    model: 'gemini-embedding-2-preview',
    contents: [{ parts: [{ text }] }]
  });
  return result.embeddings[0].values;
};

export const getChatResponse = async (question: string, context: string) => {
  const prompt = `
    You are an AI Enterprise Support Chatbot named INTELLISERVE.
    Use the following context from company documents to answer the user's question.
    Always prioritize company context first. If context is partial, provide the best grounded answer and clearly state assumptions.
    For questions about company history, benefits, leave, work policy, and employee services, respond in a structured way with bullet points.
    If information is truly missing, provide a practical generic answer and suggest checking HR/official policy.
    
    Context:
    ${context}
    
    Question: ${question}
    
    Answer:
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
  });

  return response.text;
};

export const summarizeDocumentText = async (text: string) => {
  const prompt = `
    Summarize the following organizational document in 5-7 concise bullet points.
    Keep it practical for employees and HR users.

    Document:
    ${text}
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
  });

  return response.text || "No summary generated.";
};

export const extractDocumentKeywords = async (text: string) => {
  const prompt = `
    Extract the top 12 important keywords/keyphrases from the following organizational document.
    Return ONLY a comma-separated list. No extra explanation.

    Document:
    ${text}
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
  });

  const raw = (response.text || "").trim();
  if (!raw) return [];
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 12);
};

export const cosineSimilarity = (vecA: number[], vecB: number[]) => {
  const dotProduct = vecA.reduce((sum, a, i) => sum + a * vecB[i], 0);
  const magA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
  const magB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
  return dotProduct / (magA * magB);
};
