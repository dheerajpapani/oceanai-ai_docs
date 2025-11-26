import { type NextRequest, NextResponse } from "next/server"
import { sql, createToken, verifyPassword } from "@/lib/db"

export async function POST(request: NextRequest) {
  try {
    const { email, password } = await request.json()

    console.log("[v0] Login attempt:", email)

    // Validate input
    if (!email || !password) {
      return NextResponse.json({ detail: "Email and password are required" }, { status: 400 })
    }

    // Find user in database
    const users = await sql`
      SELECT id, email, password_hash, name FROM users WHERE email = ${email.toLowerCase()}
    `

    if (users.length === 0) {
      console.log("[v0] User not found:", email)
      return NextResponse.json({ detail: "Invalid email or password" }, { status: 401 })
    }

    const user = users[0]

    // Verify password
    if (!verifyPassword(password, user.password_hash)) {
      console.log("[v0] Invalid password for user:", email)
      return NextResponse.json({ detail: "Invalid email or password" }, { status: 401 })
    }

    console.log("[v0] User logged in successfully:", email)

    // Create JWT token
    const token = createToken({ user_id: user.id, email: user.email })

    return NextResponse.json({
      access_token: token,
      token_type: "bearer",
      user_id: user.id,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
    })
  } catch (error) {
    console.error("[v0] Login error:", error)
    const errorMessage = error instanceof Error ? error.message : "Login failed"
    return NextResponse.json({ detail: errorMessage }, { status: 500 })
  }
}
