import { type NextRequest, NextResponse } from "next/server"
import { sql, createToken, hashPassword } from "@/lib/db"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { email, password, confirmPassword, name } = body

    console.log("[v0] Register attempt:", { email, name })

    // Validate required fields
    if (!email || !password || !name) {
      return NextResponse.json(
        { detail: "Missing required fields: email, password, and name are required" },
        { status: 400 },
      )
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return NextResponse.json({ detail: "Invalid email format" }, { status: 400 })
    }

    // Validate password strength (min 6 characters)
    if (password.length < 6) {
      return NextResponse.json({ detail: "Password must be at least 6 characters long" }, { status: 400 })
    }

    // Validate password confirmation if provided
    if (confirmPassword && password !== confirmPassword) {
      return NextResponse.json({ detail: "Passwords do not match" }, { status: 400 })
    }

    // Validate name (min 2 characters)
    if (name.trim().length < 2) {
      return NextResponse.json({ detail: "Name must be at least 2 characters long" }, { status: 400 })
    }

    // Check if user already exists
    const existingUsers = await sql`
      SELECT id FROM users WHERE email = ${email.toLowerCase()}
    `

    if (existingUsers.length > 0) {
      console.log("[v0] Email already registered:", email)
      return NextResponse.json({ detail: "Email already registered" }, { status: 400 })
    }

    // Hash password and create user
    const passwordHash = hashPassword(password)

    const result = await sql`
      INSERT INTO users (email, password_hash, name)
      VALUES (${email.toLowerCase()}, ${passwordHash}, ${name.trim()})
      RETURNING id, email, name, created_at
    `

    const newUser = result[0]
    console.log("[v0] User registered successfully:", newUser.email, "ID:", newUser.id)

    // Create JWT token
    const token = createToken({ user_id: newUser.id, email: newUser.email })

    return NextResponse.json({
      access_token: token,
      token_type: "bearer",
      user_id: newUser.id,
      user: {
        id: newUser.id,
        email: newUser.email,
        name: newUser.name,
      },
    })
  } catch (error) {
    console.error("[v0] Registration error:", error)
    const errorMessage = error instanceof Error ? error.message : "Registration failed"
    return NextResponse.json({ detail: errorMessage }, { status: 500 })
  }
}
