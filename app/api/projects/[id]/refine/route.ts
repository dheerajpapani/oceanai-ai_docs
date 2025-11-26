import { type NextRequest, NextResponse } from "next/server"
import { sql, verifyToken } from "@/lib/db"
import { generateWithGemini } from "@/lib/gemini"

function getAuthUser(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (!authHeader?.startsWith("Bearer ")) return null
  return verifyToken(authHeader.slice(7))
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = getAuthUser(request)
    if (!user) {
      return NextResponse.json({ detail: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params
    const projectId = Number.parseInt(id)
    const { section_id, refinement_prompt } = await request.json()

    // Get section with current content
    const sections = await sql`
      SELECT s.id, s.title, s.content, p.main_topic
      FROM sections s
      JOIN projects p ON p.id = s.project_id
      WHERE s.id = ${section_id} AND p.id = ${projectId} AND p.user_id = ${user.user_id}
    `

    if (sections.length === 0) {
      return NextResponse.json({ detail: "Section not found" }, { status: 404 })
    }

    const section = sections[0]
    const originalContent = section.content

    // Generate refined content using Gemini API directly
    const prompt = `You are a professional editor. Refine the following content based on the user's instructions.

Original Content:
${originalContent}

User's Refinement Request: ${refinement_prompt}

Please provide the refined version of the content, incorporating the requested changes while maintaining professionalism and clarity:`

    const refinedContent = await generateWithGemini(prompt)

    // Save refined content
    await sql`
      UPDATE sections
      SET content = ${refinedContent}, updated_at = CURRENT_TIMESTAMP
      WHERE id = ${section_id}
    `

    // Save refinement history
    await sql`
      INSERT INTO refinement_history (section_id, prompt, original_content, refined_content)
      VALUES (${section_id}, ${refinement_prompt}, ${originalContent}, ${refinedContent})
    `

    // Update project status
    await sql`
      UPDATE projects SET status = 'refining', updated_at = CURRENT_TIMESTAMP
      WHERE id = ${projectId}
    `

    console.log("[v0] Content refined for section:", section.title)

    return NextResponse.json({
      section_id,
      refined_content: refinedContent,
      status: "refined",
    })
  } catch (error) {
    console.error("[v0] Refine error:", error)
    return NextResponse.json({ detail: "Failed to refine content" }, { status: 500 })
  }
}
