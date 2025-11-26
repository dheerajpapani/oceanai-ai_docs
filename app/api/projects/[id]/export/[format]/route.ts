import { NextResponse } from "next/server"

// This route is intentionally disabled.
// Export is now handled directly by the backend service (FastAPI)
// via NEXT_PUBLIC_API_URL on the frontend.
export async function GET() {
  return NextResponse.json(
    { detail: "Export endpoint is deprecated. Call the backend /api/projects/{id}/export/{format} directly." },
    { status: 410 },
  )
}
