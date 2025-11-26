import { type NextRequest, NextResponse } from "next/server"
import { sql, verifyToken } from "@/lib/db"

// Helper to extract and verify token
function getAuthUser(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (!authHeader?.startsWith("Bearer ")) {
    return null
  }
  const token = authHeader.slice(7)
  return verifyToken(token)
}

export async function GET(request: NextRequest) {
  try {
    const user = getAuthUser(request)
    if (!user) {
      return NextResponse.json({ detail: "Unauthorized" }, { status: 401 })
    }

    const projects = await sql`
      SELECT id, user_id, title, document_type, main_topic, status, created_at, updated_at
      FROM projects
      WHERE user_id = ${user.user_id}
      ORDER BY updated_at DESC
    `

    console.log("[v0] Retrieved", projects.length, "projects for user:", user.user_id)
    return NextResponse.json(projects)
  } catch (error) {
    console.error("[v0] Get projects error:", error)
    return NextResponse.json({ detail: "Failed to fetch projects" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = getAuthUser(request)
    if (!user) {
      return NextResponse.json({ detail: "Unauthorized" }, { status: 401 })
    }

    const { name, document_type, topic } = await request.json()

    // Validate input
    if (!name || !document_type || !topic) {
      return NextResponse.json({ detail: "Name, document type, and topic are required" }, { status: 400 })
    }

    if (!["docx", "pptx"].includes(document_type)) {
      return NextResponse.json({ detail: "Document type must be 'docx' or 'pptx'" }, { status: 400 })
    }

    const result = await sql`
      INSERT INTO projects (user_id, title, document_type, main_topic, status)
      VALUES (${user.user_id}, ${name}, ${document_type}, ${topic}, 'draft')
      RETURNING id, user_id, title, document_type, main_topic, status, created_at
    `

    const project = result[0]
    console.log("[v0] Project created:", project.title, "for user:", user.user_id)

    return NextResponse.json({
      project_id: project.id,
      status: "created",
      project,
    })
  } catch (error) {
    console.error("[v0] Create project error:", error)
    return NextResponse.json({ detail: "Failed to create project" }, { status: 500 })
  }
}
