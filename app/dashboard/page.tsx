"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { FileText, Presentation, Plus, Trash2, LogOut } from "lucide-react"

interface Project {
  id: number
  title: string
  document_type: "docx" | "pptx"
  main_topic: string
  status: string
  created_at: string
  updated_at: string
}

export default function Dashboard() {
  const router = useRouter()
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [userName, setUserName] = useState("")
  const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

  useEffect(() => {
    const token = localStorage.getItem("token")
    const name = localStorage.getItem("user_name")
    if (!token) {
      router.push("/auth/login")
      return
    }
    setUserName(name || "User")
    fetchProjects(token)
  }, [router])

  const fetchProjects = async (token: string) => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      })

      const contentType = response.headers.get("content-type") || ""

      if (!response.ok) {
        const text = await response.text().catch(() => "")
        console.error("[v0] Projects API error:", response.status, text)
        if (response.status === 401) {
          localStorage.clear()
          router.push("/auth/login")
          return
        }
        throw new Error("Failed to fetch projects")
      }

      if (!contentType.includes("application/json")) {
        const text = await response.text().catch(() => "")
        console.error("[v0] Projects API returned non-JSON:", response.status, text)
        throw new Error("Projects API did not return JSON")
      }

      const data = await response.json()
      setProjects(data)
    } catch (err) {
      console.error("[v0] Error fetching projects:", err)
      setError(err instanceof Error ? err.message : "Error fetching projects")
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = () => {
    localStorage.clear()
    router.push("/")
  }

  const deleteProject = async (projectId: number) => {
    const token = localStorage.getItem("token")
    if (!token) return

    if (!confirm("Are you sure you want to delete this project?")) return

    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (response.ok) {
        setProjects(projects.filter((p) => p.id !== projectId))
      } else {
        const text = await response.text().catch(() => "")
        console.error("[v0] Error deleting project:", response.status, text)
      }
    } catch (err) {
      console.error("[v0] Error deleting project:", err)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "draft":
        return "bg-slate-500/20 text-slate-300"
      case "configured":
        return "bg-yellow-500/20 text-yellow-300"
      case "generating":
        return "bg-blue-500/20 text-blue-300"
      case "refining":
        return "bg-purple-500/20 text-purple-300"
      case "exported":
        return "bg-green-500/20 text-green-300"
      default:
        return "bg-slate-500/20 text-slate-300"
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 flex items-center justify-center">
        <div className="text-white text-xl">Loading...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800">
      <nav className="border-b border-slate-800 bg-slate-900/50 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-between items-center h-16">
          <div className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
            DocGen AI
          </div>
          <div className="flex items-center gap-4">
            <span className="text-slate-300">Welcome, {userName}</span>
            <Button onClick={handleLogout} variant="outline" className="border-slate-700 bg-transparent text-slate-300">
              <LogOut className="h-4 w-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-4xl font-bold text-white mb-2">My Projects</h1>
            <p className="text-slate-400">Create and manage your AI-generated documents</p>
          </div>
          <Link href="/projects/new">
            <Button className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600">
              <Plus className="h-4 w-4 mr-2" />
              New Project
            </Button>
          </Link>
        </div>

        {error && (
          <Alert className="mb-8 bg-red-500/10 border-red-500/50">
            <AlertDescription className="text-red-400">{error}</AlertDescription>
          </Alert>
        )}

        {projects.length === 0 ? (
          <Card className="bg-slate-800/50 border-slate-700 p-12 text-center">
            <div className="w-16 h-16 bg-slate-700 rounded-full flex items-center justify-center mx-auto mb-4">
              <FileText className="h-8 w-8 text-slate-400" />
            </div>
            <h3 className="text-xl font-semibold text-white mb-2">No projects yet</h3>
            <p className="text-slate-400 mb-6">Create your first AI-powered document to get started</p>
            <Link href="/projects/new">
              <Button className="bg-gradient-to-r from-blue-500 to-cyan-500">
                <Plus className="h-4 w-4 mr-2" />
                Create First Project
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map((project) => (
              <Card
                key={project.id}
                className="bg-slate-800/50 border-slate-700 hover:border-blue-500/50 transition group"
              >
                <Link href={`/projects/${project.id}`} className="block p-6">
                  <div className="flex items-start justify-between mb-3">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center">
                      {project.document_type === "docx" ? (
                        <FileText className="h-5 w-5 text-white" />
                      ) : (
                        <Presentation className="h-5 w-5 text-white" />
                      )}
                    </div>
                    <button
                      onClick={(e) => {
                        e.preventDefault()
                        deleteProject(project.id)
                      }}
                      className="opacity-0 group-hover:opacity-100 transition text-slate-400 hover:text-red-400 p-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <h3 className="text-lg font-semibold text-white mb-1 line-clamp-1">{project.title}</h3>
                  <p className="text-slate-400 text-sm mb-3 line-clamp-2">{project.main_topic}</p>
                  <div className="flex justify-between items-center">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${getStatusColor(project.status)}`}>
                      {project.status}
                    </span>
                    <span className="text-slate-500 text-xs">
                      {new Date(project.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </Link>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
