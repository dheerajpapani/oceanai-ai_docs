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
    const { section_id, feedback, comment } = await request.json()

    // Verify ownership and update feedback
    const result = await sql`
      UPDATE sections s
      SET feedback = ${feedback}, comment = ${comment}, updated_at = CURRENT_TIMESTAMP
      FROM projects p
      WHERE s.id = ${section_id} AND s.project_id = p.id AND p.id = ${projectId} AND p.user_id = ${user.user_id}
      RETURNING s.id
    `

    if (result.length === 0) {
      return NextResponse.json({ detail: "Section not found" }, { status: 404 })
    }

    console.log("[v0] Feedback saved for section:", section_id)
    return NextResponse.json({ status: "saved", section_id })
  } catch (error) {
    console.error("[v0] Feedback error:", error)
    return NextResponse.json({ detail: "Failed to save feedback" }, { status: 500 })
  }
}
