import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function detectOMRBubbles(imageBase64: string, numQuestions: number) {
  const model = "gemini-3-flash-preview";
  
  const prompt = `
    Analyze this OMR sheet image. There are ${numQuestions} questions.
    For each question, identify which bubble (A, B, C, or D) is filled.
    If no bubble is filled or it's unclear, mark it as "None".
    
    Return the results as a JSON array of strings, where each string is "A", "B", "C", "D", or "None".
    The array length must be exactly ${numQuestions}.
    
    Example output: ["A", "B", "None", "D", "C"]
  `;

  const imagePart = {
    inlineData: {
      mimeType: "image/jpeg",
      data: imageBase64,
    },
  };

  const response = await ai.models.generateContent({
    model,
    contents: [{ parts: [imagePart, { text: prompt }] }],
    config: {
      responseMimeType: "application/json",
    },
  });

  try {
    const results = JSON.parse(response.text || "[]");
    return results as string[];
  } catch (error) {
    console.error("Failed to parse Gemini response:", error);
    return new Array(numQuestions).fill("None");
  }
}
