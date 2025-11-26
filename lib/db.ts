import { neon } from "@neondatabase/serverless"

// Create database connection using Neon with better error handling
let sql: ReturnType<typeof neon>

try {
  sql = neon(process.env.DATABASE_URL!, {
    // Suppress browser warning
    fetchOptions: {
      cache: "no-store",
    },
  })
} catch (error) {
  console.error("[v0] Database connection error:", error)
  throw error
}

export { sql }

// Types matching the documentation requirements
export interface User {
  id: number
  email: string
  password_hash: string
  name: string
  created_at: string
}

export interface Project {
  id: number
  user_id: number
  title: string
  document_type: "docx" | "pptx"
  main_topic: string
  status: string
  created_at: string
  updated_at: string
}

export interface Section {
  id: number
  project_id: number
  title: string
  content: string | null
  position: number
  feedback: "like" | "dislike" | null
  comment: string | null
  created_at: string
  updated_at: string
}

export interface RefinementHistory {
  id: number
  section_id: number
  prompt: string
  original_content: string
  refined_content: string
  created_at: string
}

// JWT utility functions
export function createToken(payload: object): string {
  const header = { alg: "HS256", typ: "JWT" }
  const encodedHeader = btoa(JSON.stringify(header))
  const encodedPayload = btoa(JSON.stringify({ ...payload, iat: Date.now() }))
  const signature = btoa(
    JSON.stringify({ data: encodedHeader + "." + encodedPayload, secret: process.env.JWT_SECRET || "secret-key" }),
  )
  return `${encodedHeader}.${encodedPayload}.${signature}`
}

export function verifyToken(token: string): { user_id: number; email: string } | null {
  try {
    const parts = token.split(".")
    if (parts.length !== 3) return null
    const payload = JSON.parse(atob(parts[1]))
    // Check if token is expired (24 hours)
    if (payload.iat && Date.now() - payload.iat > 24 * 60 * 60 * 1000) {
      return null
    }
    return payload
  } catch {
    return null
  }
}

// Password hashing utilities (simple for demo, use bcrypt in production)
export function hashPassword(password: string): string {
  // Simple hash for demo - in production use bcrypt
  const salt = "docgen_salt_2024"
  return btoa(salt + password + salt)
}

export function verifyPassword(password: string, hash: string): boolean {
  return hashPassword(password) === hash
}
