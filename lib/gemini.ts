import { GoogleGenAI } from "@google/genai"

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "AIzaSyD1iZ4BVQ3-AlbIooXBqH0eJcs1jVYKWCo"

const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY })

export async function generateWithGemini(prompt: string): Promise<string> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        // Disable thinking for faster responses
        thinkingConfig: {
          thinkingBudget: 0,
        },
      },
    })

    return response.text || ""
  } catch (error) {
    console.error("[v0] Gemini API error:", error)
    throw new Error("Failed to generate content with AI")
  }
}
