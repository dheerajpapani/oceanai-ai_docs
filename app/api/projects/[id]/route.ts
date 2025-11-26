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

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = getAuthUser(request)
    if (!user) {
      return NextResponse.json({ detail: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params
    const projectId = Number.parseInt(id)

    let projects
    try {
      projects = await sql`
        SELECT id, user_id, title, document_type, main_topic, status, created_at, updated_at
        FROM projects
        WHERE id = ${projectId} AND user_id = ${user.user_id}
      `
    } catch (dbError) {
      console.error("[v0] Database query error:", dbError)
      return NextResponse.json({ detail: "Database error" }, { status: 500 })
    }

    if (projects.length === 0) {
      return NextResponse.json({ detail: "Project not found" }, { status: 404 })
    }

    const project = projects[0]

    // Get sections for this project
    let sections = []
    try {
      sections = await sql`
        SELECT id, title, content, position, feedback, comment, created_at, updated_at
        FROM sections
        WHERE project_id = ${projectId}
        ORDER BY position ASC
      `
    } catch (dbError) {
      console.error("[v0] Sections query error:", dbError)
      // Continue with empty sections if query fails
    }

    return NextResponse.json({
      ...project,
      sections,
      structure: sections.map((s: { title: string }) => ({ title: s.title })),
    })
  } catch (error) {
    console.error("[v0] Get project error:", error)
    return NextResponse.json({ detail: "Failed to fetch project" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = getAuthUser(request)
    if (!user) {
      return NextResponse.json({ detail: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params
    const projectId = Number.parseInt(id)
    const { title, main_topic, status } = await request.json()

    const result = await sql`
      UPDATE projects
      SET title = COALESCE(${title}, title),
          main_topic = COALESCE(${main_topic}, main_topic),
          status = COALESCE(${status}, status),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ${projectId} AND user_id = ${user.user_id}
      RETURNING *
    `

    if (result.length === 0) {
      return NextResponse.json({ detail: "Project not found" }, { status: 404 })
    }

    return NextResponse.json(result[0])
  } catch (error) {
    console.error("[v0] Update project error:", error)
    return NextResponse.json({ detail: "Failed to update project" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = getAuthUser(request)
    if (!user) {
      return NextResponse.json({ detail: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params
    const projectId = Number.parseInt(id)

    const result = await sql`
      DELETE FROM projects
      WHERE id = ${projectId} AND user_id = ${user.user_id}
      RETURNING id
    `

    if (result.length === 0) {
      return NextResponse.json({ detail: "Project not found" }, { status: 404 })
    }

    console.log("[v0] Project deleted:", projectId)
    return NextResponse.json({ status: "deleted" })
  } catch (error) {
    console.error("[v0] Delete project error:", error)
    return NextResponse.json({ detail: "Failed to delete project" }, { status: 500 })
  }
}
