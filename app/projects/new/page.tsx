"use client"

import type React from "react"
import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { FileText, Presentation, ArrowLeft } from "lucide-react"

export default function NewProject() {
  const router = useRouter()
  const [formData, setFormData] = useState({
    name: "",
    topic: "",
    document_type: "docx",
  })
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value })
    setError("")
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    const token = localStorage.getItem("token")
    if (!token) {
      router.push("/auth/login")
      return
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/projects`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(formData),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || "Failed to create project")
      }

      router.push(`/projects/${data.project_id}`)
    } catch (err) {
      console.error("[v0] Error creating project:", err)
      setError(err instanceof Error ? err.message : "An error occurred")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 px-4 py-12">
      <div className="max-w-2xl mx-auto">
        <Link href="/dashboard" className="inline-flex items-center text-slate-400 hover:text-white mb-6">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Dashboard
        </Link>

        <Card className="bg-slate-800 border-slate-700">
          <div className="p-8">
            <h1 className="text-3xl font-bold text-white mb-2">Create New Project</h1>
            <p className="text-slate-400 mb-6">Set up your AI-powered document generation project</p>

            {error && (
              <Alert className="mb-6 bg-red-500/10 border-red-500/50">
                <AlertDescription className="text-red-400">{error}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Project Name */}
              <div className="space-y-2">
                <Label htmlFor="name" className="text-slate-300">
                  Project Name
                </Label>
                <Input
                  id="name"
                  type="text"
                  name="name"
                  placeholder="e.g., Q4 2025 Market Analysis Report"
                  value={formData.name}
                  onChange={handleChange}
                  className="bg-slate-700 border-slate-600 text-white"
                  required
                />
              </div>

              {/* Document Type */}
              <div className="space-y-2">
                <Label className="text-slate-300">Document Type</Label>
                <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, document_type: "docx" })}
                    className={`p-4 rounded-lg border-2 transition flex flex-col items-center gap-2 ${
                      formData.document_type === "docx"
                        ? "border-blue-500 bg-blue-500/10"
                        : "border-slate-600 hover:border-slate-500"
                    }`}
                  >
                    <FileText
                      className={`h-8 w-8 ${formData.document_type === "docx" ? "text-blue-400" : "text-slate-400"}`}
                    />
                    <span className={formData.document_type === "docx" ? "text-white" : "text-slate-300"}>
                      Word Document
                    </span>
                    <span className="text-xs text-slate-500">.docx</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, document_type: "pptx" })}
                    className={`p-4 rounded-lg border-2 transition flex flex-col items-center gap-2 ${
                      formData.document_type === "pptx"
                        ? "border-orange-500 bg-orange-500/10"
                        : "border-slate-600 hover:border-slate-500"
                    }`}
                  >
                    <Presentation
                      className={`h-8 w-8 ${formData.document_type === "pptx" ? "text-orange-400" : "text-slate-400"}`}
                    />
                    <span className={formData.document_type === "pptx" ? "text-white" : "text-slate-300"}>
                      PowerPoint
                    </span>
                    <span className="text-xs text-slate-500">.pptx</span>
                  </button>
                </div>
              </div>

              {/* Topic/Prompt */}
              <div className="space-y-2">
                <Label htmlFor="topic" className="text-slate-300">
                  Main Topic / Prompt
                </Label>
                <Textarea
                  id="topic"
                  name="topic"
                  placeholder="Describe what you want to generate. For example: 'A comprehensive market analysis of the electric vehicle industry in 2025, including market trends, key players, and future projections.'"
                  value={formData.topic}
                  onChange={handleChange}
                  className="bg-slate-700 border-slate-600 text-white min-h-32"
                  required
                />
                <p className="text-xs text-slate-500">Be as detailed as possible for better content generation</p>
              </div>

              <Button
                type="submit"
                disabled={loading || !formData.name || !formData.topic}
                className="w-full bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
              >
                {loading ? "Creating Project..." : "Create Project"}
              </Button>
            </form>
          </div>
        </Card>
      </div>
    </div>
  )
}
