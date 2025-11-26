import { type NextRequest, NextResponse } from "next/server"
import { sql, verifyToken } from "@/lib/db"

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
    const { structure } = await request.json()

    // Verify project ownership
    const projects = await sql`
      SELECT id FROM projects WHERE id = ${projectId} AND user_id = ${user.user_id}
    `

    if (projects.length === 0) {
      return NextResponse.json({ detail: "Project not found" }, { status: 404 })
    }

    // Delete existing sections
    await sql`DELETE FROM sections WHERE project_id = ${projectId}`

    // Insert new sections
    for (let i = 0; i < structure.length; i++) {
      await sql`
        INSERT INTO sections (project_id, title, position)
        VALUES (${projectId}, ${structure[i].title}, ${i})
      `
    }

    // Update project status
    await sql`
      UPDATE projects SET status = 'configured', updated_at = CURRENT_TIMESTAMP
      WHERE id = ${projectId}
    `

    console.log("[v0] Configuration saved for project:", projectId)
    return NextResponse.json({ status: "configured", sections: structure.length })
  } catch (error) {
    console.error("[v0] Config error:", error)
    return NextResponse.json({ detail: "Failed to save configuration" }, { status: 500 })
  }
}
