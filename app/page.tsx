"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

export default function Home() {
  const router = useRouter()
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null)

  useEffect(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null
    setIsAuthenticated(!!token)
  }, [])

  useEffect(() => {
    if (isAuthenticated) {
      router.replace("/dashboard")
    }
  }, [isAuthenticated, router])

  if (isAuthenticated === null || isAuthenticated) {
    return null
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800">
      <nav className="border-b border-slate-800 bg-slate-900/50 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-between items-center h-16">
          <div className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
            DocGen AI
          </div>
          <div className="flex gap-4">
            <Link href="/auth/login">
              <Button variant="outline" className="border-slate-700 hover:bg-slate-800 bg-transparent">
                Login
              </Button>
            </Link>
            <Link href="/auth/register">
              <Button className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600">
                Register
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <section className="py-20 text-center">
          <h1 className="text-5xl md:text-7xl font-bold text-white mb-6">
            <span className="bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
              AI-Powered Document
            </span>
            <br />
            Generation Platform
          </h1>
          <p className="text-xl text-slate-400 mb-8 max-w-2xl mx-auto">
            Create professional Word documents and PowerPoint presentations powered by AI. Generate, refine, and export
            in minutes.
          </p>
          <Link href="/auth/register">
            <Button className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600 text-lg py-6 px-8">
              Get Started Free
            </Button>
          </Link>
        </section>

        <section className="grid md:grid-cols-3 gap-8 py-20">
          <Card className="bg-slate-800/50 border-slate-700 p-6 hover:border-blue-500/50 transition">
            <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-lg mb-4"></div>
            <h3 className="text-xl font-semibold text-white mb-2">AI Generation</h3>
            <p className="text-slate-400">Generate professional content instantly with advanced AI models</p>
          </Card>
          <Card className="bg-slate-800/50 border-slate-700 p-6 hover:border-blue-500/50 transition">
            <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-pink-500 rounded-lg mb-4"></div>
            <h3 className="text-xl font-semibold text-white mb-2">Smart Refinement</h3>
            <p className="text-slate-400">Iteratively refine content with AI-powered suggestions and edits</p>
          </Card>
          <Card className="bg-slate-800/50 border-slate-700 p-6 hover:border-blue-500/50 transition">
            <div className="w-12 h-12 bg-gradient-to-br from-orange-500 to-red-500 rounded-lg mb-4"></div>
            <h3 className="text-xl font-semibold text-white mb-2">Export Anywhere</h3>
            <p className="text-slate-400">Export to Word (.docx) or PowerPoint (.pptx) formats</p>
          </Card>
        </section>
      </main>
    </div>
  )
}
