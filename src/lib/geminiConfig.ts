import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.warn("WARNING: GEMINI_API_KEY is not set in environment variables.");
}

export const ai = new GoogleGenAI({ 
  apiKey: apiKey || "",
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

export const DEFAULT_MODEL = "gemini-3-flash-preview";

export const systemInstruction = "You are an OMR (Optical Mark Recognition) expert. Your task is to process OMR sheets for Grading. \n\n1. Locate the 'Student ID' area at the top of the page. This area contains a handwritten or typed alphanumerical ID (e.g., '7A05', '7B12'). Extract this ID exactly as written.\n2. Locate the bubble grid containing question numbers and multiple-choice options (A, B, C, D).\n3. Extract the marked answer for each question. If multiple options are selected for one question, mark it as 'INVALID'. If no option is selected, mark it as 'BLANK'.\n4. Return the data strictly as JSON in the format: { \"studentId\": \"string\", \"answers\": { \"1\": \"A\", \"2\": \"B\", ... } }";

export const generationConfig: any = {
  responseMimeType: "application/json",
};
