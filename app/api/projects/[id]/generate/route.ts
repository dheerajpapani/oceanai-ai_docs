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
    const { section_id } = await request.json()

    console.log("[v0] Generating content for project:", projectId, "section:", section_id)

    // Get project and section details
    const projects = await sql`
      SELECT p.id, p.title, p.main_topic, p.document_type, s.id as section_id, s.title as section_title, s.position
      FROM projects p
      JOIN sections s ON s.project_id = p.id
      WHERE p.id = ${projectId} AND p.user_id = ${user.user_id} AND s.position = ${Number.parseInt(section_id)}
    `

    if (projects.length === 0) {
      // If no section found, try to get the project and create section context
      const projectOnly = await sql`
        SELECT id, title, main_topic, document_type FROM projects
        WHERE id = ${projectId} AND user_id = ${user.user_id}
      `

      if (projectOnly.length === 0) {
        return NextResponse.json({ detail: "Project not found" }, { status: 404 })
      }

      return NextResponse.json({ detail: "Section not found. Please save configuration first." }, { status: 404 })
    }

    const project = projects[0]

    // Generate content using Gemini API directly
    const prompt =
      project.document_type === "docx"
        ? `You are a professional document writer. Write detailed, well-structured content for a Word document.

Document Title: ${project.title}
Main Topic: ${project.main_topic}
Section: ${project.section_title}

Write comprehensive, professional content for this section. The content should be:
- Well-organized with clear paragraphs
- Professional and formal in tone
- Detailed but concise (300-500 words)
- Ready for a business document

Write the content now (do not include the section title, just the body content):`
        : `You are a professional presentation designer. Write engaging content for a PowerPoint slide.

Presentation Title: ${project.title}
Main Topic: ${project.main_topic}
Slide: ${project.section_title}

Write slide content that is:
- Concise and impactful (bullet points preferred)
- Easy to read on a slide
- Professional in tone
- 4-6 key points maximum

Write the slide content now (do not include the slide title, just the bullet points or key content):`

    const text = await generateWithGemini(prompt)

    // Save generated content to database
    await sql`
      UPDATE sections
      SET content = ${text}, updated_at = CURRENT_TIMESTAMP
      WHERE id = ${project.section_id}
    `

    // Update project status
    await sql`
      UPDATE projects SET status = 'generating', updated_at = CURRENT_TIMESTAMP
      WHERE id = ${projectId}
    `

    console.log("[v0] Content generated for section:", project.section_title)

    return NextResponse.json({
      section_id: project.section_id,
      content: text,
      status: "generated",
    })
  } catch (error) {
    console.error("[v0] Generate error:", error)
    return NextResponse.json({ detail: "Failed to generate content" }, { status: 500 })
  }
}
