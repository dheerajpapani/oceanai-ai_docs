import { type NextRequest, NextResponse } from "next/server"
import { sql, verifyToken } from "@/lib/db"
import { generateWithGemini } from "@/lib/gemini"

function getAuthUser(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (!authHeader?.startsWith("Bearer ")) return null
  return verifyToken(authHeader.slice(7))
}

// AI-Suggest Outline endpoint (Bonus Feature from documentation)
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = getAuthUser(request)
    if (!user) {
      return NextResponse.json({ detail: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params
    const projectId = Number.parseInt(id)
    const { main_topic, document_type } = await request.json()

    // Verify project ownership
    const projects = await sql`
      SELECT id, title FROM projects WHERE id = ${projectId} AND user_id = ${user.user_id}
    `

    if (projects.length === 0) {
      return NextResponse.json({ detail: "Project not found" }, { status: 404 })
    }

    // Generate outline using Gemini API directly
    const prompt =
      document_type === "docx"
        ? `You are a professional document planner. Create a well-structured outline for a Word document about: "${main_topic}"

Generate 5-8 section headers that would create a comprehensive and professional document.
Return ONLY the section titles, one per line, no numbering or bullet points.
Example format:
Executive Summary
Introduction
Market Overview
Key Findings
Recommendations
Conclusion`
        : `You are a professional presentation designer. Create a well-structured outline for a PowerPoint presentation about: "${main_topic}"

Generate 6-10 slide titles that would create an engaging and professional presentation.
Return ONLY the slide titles, one per line, no numbering or bullet points.
Example format:
Title Slide
Introduction
Problem Statement
Current Landscape
Our Solution
Key Benefits
Implementation Plan
Next Steps
Q&A`

    const text = await generateWithGemini(prompt)

    // Parse the response into an array of titles
    const outline = text
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith("#") && !line.match(/^\d+\./))

    console.log("[v0] AI suggested outline for project:", projectId, outline)

    return NextResponse.json({
      outline,
      document_type,
    })
  } catch (error) {
    console.error("[v0] Suggest outline error:", error)
    return NextResponse.json({ detail: "Failed to suggest outline" }, { status: 500 })
  }
}
