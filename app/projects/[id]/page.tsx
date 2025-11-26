"use client"

import { useState, useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  ArrowLeft,
  Settings,
  Sparkles,
  PenTool,
  Download,
  ThumbsUp,
  ThumbsDown,
  Loader2,
  Wand2,
  Plus,
  Trash2,
  GripVertical,
  FileText,
  Presentation,
} from "lucide-react"

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface Section {
  id: number
  title: string
  content: string
  feedback?: "like" | "dislike" | null
  comment?: string | null
}

interface Project {
  id: number
  title: string
  document_type: "docx" | "pptx"
  main_topic: string
  status: string
  sections: Section[]
  structure?: Array<{ title: string }>
}

export default function ProjectPage() {
  const params = useParams()
  const router = useRouter()
  const projectId = params.id as string

  const [project, setProject] = useState<Project | null>(null)
  const [structureItems, setStructureItems] = useState<string[]>([])
  const [newItem, setNewItem] = useState("")
  const [refinementPrompts, setRefinementPrompts] = useState<Record<number, string>>({})
  const [comments, setComments] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [refiningSection, setRefiningSection] = useState<number | null>(null)
  const [suggestingOutline, setSuggestingOutline] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [activeTab, setActiveTab] = useState<"config" | "generate" | "refine" | "export">("config")

  useEffect(() => {
    const token = localStorage.getItem("token")
    if (!token) {
      router.push("/auth/login")
      return
    }
    fetchProject(token)
  }, [projectId, router])

  const fetchProject = async (token: string) => {
    try {
      console.log("[v0] Fetching project:", projectId)
      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      })

      const contentType = response.headers.get("content-type") || ""

      if (!response.ok) {
        const raw = await response.text().catch(() => "")
        console.error("[v0] Project API error:", response.status, raw)
        throw new Error("Failed to fetch project")
      }

      if (!contentType.includes("application/json")) {
        const raw = await response.text().catch(() => "")
        console.error("[v0] Project API returned non-JSON:", raw)
        throw new Error("Project API did not return JSON")
      }

      const data = await response.json()
      console.log("[v0] Project data received:", data)

      // 🔹 normalize sections: ensure it's always an array without null/undefined
      const normalizedSections: Section[] = Array.isArray(data.sections)
        ? (data.sections.filter((s: Section | null | undefined) => !!s) as Section[])
        : []

      setProject({
        ...data,
        sections: normalizedSections,
      })

      if (normalizedSections.length > 0) {
        setStructureItems(normalizedSections.map((s: Section) => s.title))
        const existingComments: Record<number, string> = {}
        normalizedSections.forEach((s: Section) => {
          if (s.comment) existingComments[s.id] = s.comment
        })
        setComments(existingComments)
      }
    } catch (err) {
      console.error("[v0] Error loading project:", err instanceof Error ? err.message : err)
      setError(err instanceof Error ? err.message : "Error loading project")
    } finally {
      setLoading(false)
    }
  }

  const suggestOutline = async () => {
    const token = localStorage.getItem("token")
    if (!token || !project) return

    setSuggestingOutline(true)
    setError("")

    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/suggest-outline`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          main_topic: project.main_topic,
          document_type: project.document_type,
        }),
      })

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}))
        throw new Error(errData.detail || "Failed to suggest outline")
      }

      const data = await response.json()
      setStructureItems(data.outline)
      setSuccess("AI suggested outline generated! You can edit or accept it.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to suggest outline")
    } finally {
      setSuggestingOutline(false)
    }
  }

  const addStructureItem = () => {
    if (newItem.trim()) {
      setStructureItems([...structureItems, newItem.trim()])
      setNewItem("")
    }
  }

  const removeStructureItem = (index: number) => {
    setStructureItems(structureItems.filter((_, i) => i !== index))
  }

  const moveItem = (index: number, direction: "up" | "down") => {
    const newItems = [...structureItems]
    const newIndex = direction === "up" ? index - 1 : index + 1
    if (newIndex >= 0 && newIndex < newItems.length) {
      ;[newItems[index], newItems[newIndex]] = [newItems[newIndex], newItems[index]]
      setStructureItems(newItems)
    }
  }

  const saveConfiguration = async () => {
    const token = localStorage.getItem("token")
    if (!token || !project || structureItems.length === 0) {
      setError("Please add at least one section/slide")
      return
    }

    setLoading(true)
    setError("")

    try {
      const structure = structureItems.map((title) => ({ title }))
      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/config`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ structure }),
      })

      if (!response.ok) throw new Error("Failed to save configuration")

      await fetchProject(token)
      setActiveTab("generate")
      setSuccess("Configuration saved! Now generate content for each section.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error saving configuration")
    } finally {
      setLoading(false)
    }
  }

  const generateContent = async (sectionIndex: number) => {
    const token = localStorage.getItem("token")
    if (!token || !project) return

    setGenerating(true)
    setError("")

    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ section_id: sectionIndex.toString() }),
      })

      if (!response.ok) throw new Error("Failed to generate content")

      const data = await response.json()

      const updatedSections = [...(project.sections || [])]
      if (updatedSections[sectionIndex]) {
        updatedSections[sectionIndex].content = data.content
      } else {
        updatedSections[sectionIndex] = {
          id: data.section_id,
          title: structureItems[sectionIndex],
          content: data.content,
        }
      }

      setProject({ ...project, sections: updatedSections })
      setSuccess(`Content generated for "${structureItems[sectionIndex]}"`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error generating content")
    } finally {
      setGenerating(false)
    }
  }

  const generateAllContent = async () => {
    for (let i = 0; i < structureItems.length; i++) {
      await generateContent(i)
    }
    setActiveTab("refine")
  }

  const refineContent = async (sectionId: number) => {
    const token = localStorage.getItem("token")
    if (!token || !refinementPrompts[sectionId]) return

    setRefiningSection(sectionId)
    setError("")

    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/refine`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          section_id: sectionId,
          refinement_prompt: refinementPrompts[sectionId],
        }),
      })

      if (!response.ok) throw new Error("Failed to refine content")

      const data = await response.json()

      if (project) {
        const updatedSections = project.sections.map((s) =>
          s.id === sectionId ? { ...s, content: data.refined_content } : s,
        )
        setProject({ ...project, sections: updatedSections })
      }

      setRefinementPrompts({ ...refinementPrompts, [sectionId]: "" })
      setSuccess("Content refined successfully!")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error refining content")
    } finally {
      setRefiningSection(null)
    }
  }

  const submitFeedback = async (sectionId: number, feedback: "like" | "dislike") => {
    const token = localStorage.getItem("token")
    if (!token) return

    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/feedback`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          section_id: sectionId,
          feedback,
          comment: comments[sectionId] || null,
        }),
      })

      if (!response.ok) throw new Error("Failed to save feedback")

      if (project) {
        const updatedSections = project.sections.map((s) =>
          s.id === sectionId ? { ...s, feedback, comment: comments[sectionId] || null } : s,
        )
        setProject({ ...project, sections: updatedSections })
      }

      setSuccess("Feedback saved!")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error saving feedback")
    }
  }

  const exportDocument = async (format: "docx" | "pptx") => {
    const token = localStorage.getItem("token")
    if (!token || !project) return

    setLoading(true)
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/export/${format}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!response.ok) throw new Error("Failed to export")

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `${project.title}.${format}`
      a.click()
      window.URL.revokeObjectURL(url)
      setSuccess(`Document exported as ${format.toUpperCase()}!`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error exporting")
    } finally {
      setLoading(false)
    }
  }

  if (loading && !project) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
      </div>
    )
  }

  const tabs = [
    { id: "config", label: "Configure", icon: Settings },
    { id: "generate", label: "Generate", icon: Sparkles },
    { id: "refine", label: "Refine", icon: PenTool },
    { id: "export", label: "Export", icon: Download },
  ]

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800">
      <nav className="border-b border-slate-800 bg-slate-900/50 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-between items-center h-16">
          <div className="flex items-center gap-4">
            <Link href="/dashboard">
              <Button variant="ghost" size="sm" className="text-slate-300 hover:text-white hover:bg-slate-800">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
            </Link>
            <div>
              <h1 className="text-xl font-bold text-white">{project?.title}</h1>
              <p className="text-sm text-slate-400">
                {project?.document_type === "docx" ? "Word Document" : "PowerPoint"} - {project?.main_topic}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 capitalize">
              {project?.status || "draft"}
            </span>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <Alert className="mb-6 bg-red-500/10 border-red-500/50">
            <AlertDescription className="text-red-400">{error}</AlertDescription>
          </Alert>
        )}

        {success && (
          <Alert className="mb-6 bg-green-500/10 border-green-500/50">
            <AlertDescription className="text-green-400">{success}</AlertDescription>
          </Alert>
        )}

        {/* Tab Navigation */}
        <div className="flex gap-2 mb-8 border-b border-slate-700 pb-4">
          {tabs.map((tab) => (
            <Button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              variant={activeTab === tab.id ? "default" : "ghost"}
              className={`flex items-center gap-2 ${
                activeTab === tab.id
                  ? "bg-gradient-to-r from-blue-500 to-cyan-500 text-white"
                  : "text-slate-300 hover:text-white hover:bg-slate-800"
              }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </Button>
          ))}
        </div>

        {/* Configuration Tab */}
        {activeTab === "config" && (
          <Card className="p-6 bg-slate-800 border-slate-700">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h2 className="text-2xl font-bold text-white">Document Structure</h2>
                <p className="text-slate-400">
                  {project?.document_type === "docx"
                    ? "Add section headers for your Word document"
                    : "Define slide titles for your PowerPoint"}
                </p>
              </div>
              <Button
                onClick={suggestOutline}
                disabled={suggestingOutline}
                className="flex items-center gap-2 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600"
              >
                {suggestingOutline ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                AI-Suggest Outline
              </Button>
            </div>

            {/* Structure Items List */}
            <div className="space-y-2 mb-6">
              {structureItems.map((item, index) => (
                <div key={index} className="flex items-center gap-2 p-3 bg-slate-700/50 rounded-lg group">
                  <GripVertical className="h-4 w-4 text-slate-500" />
                  <span className="flex-1 font-medium text-white">{item}</span>
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => moveItem(index, "up")}
                      disabled={index === 0}
                      className="text-slate-400 hover:text-white"
                    >
                      Up
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => moveItem(index, "down")}
                      disabled={index === structureItems.length - 1}
                      className="text-slate-400 hover:text-white"
                    >
                      Down
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => removeStructureItem(index)}
                      className="text-red-400 hover:text-red-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add New Item */}
            <div className="flex gap-2 mb-6">
              <input
                type="text"
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addStructureItem()}
                placeholder={project?.document_type === "docx" ? "Enter section title..." : "Enter slide title..."}
                className="flex-1 px-3 py-2 border border-slate-600 rounded-md bg-slate-700 text-white placeholder:text-slate-400"
              />
              <Button
                onClick={addStructureItem}
                disabled={!newItem.trim()}
                className="bg-gradient-to-r from-blue-500 to-cyan-500"
              >
                <Plus className="h-4 w-4 mr-2" />
                Add
              </Button>
            </div>

            <Button
              onClick={saveConfiguration}
              disabled={loading || structureItems.length === 0}
              className="w-full bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Save Configuration & Continue
            </Button>
          </Card>
        )}

        {/* Generate Tab */}
        {activeTab === "generate" && (
          <Card className="p-6 bg-slate-800 border-slate-700">
            <h2 className="text-2xl font-bold mb-2 text-white">Generate Content</h2>
            <p className="text-slate-400 mb-6">
              Use AI to generate content for each {project?.document_type === "docx" ? "section" : "slide"}
            </p>

            {structureItems.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-slate-400 mb-4">No structure defined yet.</p>
                <Button onClick={() => setActiveTab("config")} className="bg-gradient-to-r from-blue-500 to-cyan-500">
                  Go to Configuration
                </Button>
              </div>
            ) : (
              <>
                <Button
                  onClick={generateAllContent}
                  disabled={generating}
                  className="w-full mb-6 bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
                >
                  {generating ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <Sparkles className="h-4 w-4 mr-2" />
                  )}
                  Generate All Content
                </Button>

                <div className="space-y-4">
                  {structureItems.map((item, index) => {
                    const section = project?.sections?.[index]
                    return (
                      <div key={index} className="border border-slate-600 rounded-lg p-4 bg-slate-700/50">
                        <div className="flex justify-between items-center mb-2">
                          <h3 className="font-semibold text-white">{item}</h3>
                          <Button
                            size="sm"
                            onClick={() => generateContent(index)}
                            disabled={generating}
                            className="bg-gradient-to-r from-blue-500 to-cyan-500"
                          >
                            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : "Generate"}
                          </Button>
                        </div>
                        {section?.content ? (
                          <p className="text-sm text-slate-300 line-clamp-3">{section.content}</p>
                        ) : (
                          <p className="text-sm text-slate-500 italic">No content generated yet</p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </Card>
        )}

        {/* Refine Tab */}
        {activeTab === "refine" && (
          <Card className="p-6 bg-slate-800 border-slate-700">
            <h2 className="text-2xl font-bold mb-2 text-white">Refine Content</h2>
            <p className="text-slate-400 mb-6">Review, provide feedback, and refine each section with AI assistance</p>

            {!project?.sections || project.sections.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-slate-400 mb-4">Generate content first to refine it.</p>
                <Button onClick={() => setActiveTab("generate")} className="bg-gradient-to-r from-blue-500 to-cyan-500">
                  Go to Generate
                </Button>
              </div>
            ) : (
              <div className="space-y-6">
                {project.sections
                  // 🔹 guard against undefined/null sections
                  .filter((section): section is Section => Boolean(section && section.id))
                  .map((section) => (
                    <div key={section.id} className="border border-slate-600 rounded-lg p-4 bg-slate-700/50">
                      <div className="flex justify-between items-start mb-4">
                        <h3 className="font-semibold text-lg text-white">
                          {section.title || `Section ${section.id}`}
                        </h3>
                        {/* Feedback Buttons */}
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant={section.feedback === "like" ? "default" : "outline"}
                            onClick={() => submitFeedback(section.id, "like")}
                            className={
                              section.feedback === "like"
                                ? "bg-green-500"
                                : "border-slate-600 text-slate-300 hover:bg-slate-700"
                            }
                          >
                            <ThumbsUp className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant={section.feedback === "dislike" ? "default" : "outline"}
                            onClick={() => submitFeedback(section.id, "dislike")}
                            className={
                              section.feedback === "dislike"
                                ? "bg-red-500"
                                : "border-slate-600 text-slate-300 hover:bg-slate-700"
                            }
                          >
                            <ThumbsDown className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>

                      {/* Content Preview */}
                      <div className="bg-slate-800 p-4 rounded-lg mb-4 max-h-48 overflow-y-auto">
                        <p className="text-slate-300 whitespace-pre-wrap">{section.content || "No content yet"}</p>
                      </div>

                      {/* Refinement Prompt */}
                      <div className="space-y-2">
                        <Textarea
                          placeholder="Enter refinement instructions (e.g., 'Make this more formal', 'Add bullet points', 'Shorten to 100 words')"
                          value={refinementPrompts[section.id] || ""}
                          onChange={(e) =>
                            setRefinementPrompts({ ...refinementPrompts, [section.id]: e.target.value })
                          }
                          className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
                        />
                        <Button
                          onClick={() => refineContent(section.id)}
                          disabled={refiningSection === section.id || !refinementPrompts[section.id]}
                          className="w-full bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600"
                        >
                          {refiningSection === section.id ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          ) : (
                            <PenTool className="h-4 w-4 mr-2" />
                          )}
                          Refine with AI
                        </Button>
                      </div>

                      {/* Comment Box */}
                      <div className="mt-4">
                        <Textarea
                          placeholder="Add your notes or comments for this section..."
                          value={comments[section.id] || ""}
                          onChange={(e) => setComments({ ...comments, [section.id]: e.target.value })}
                          className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
                          rows={2}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </Card>
        )}

        {/* Export Tab */}
        {activeTab === "export" && (
          <Card className="p-6 bg-slate-800 border-slate-700">
            <h2 className="text-2xl font-bold mb-2 text-white">Export Document</h2>
            <p className="text-slate-400 mb-6">Download your completed document in your preferred format</p>

            {!project?.sections || project.sections.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-slate-400 mb-4">No content to export yet.</p>
                <Button onClick={() => setActiveTab("generate")} className="bg-gradient-to-r from-blue-500 to-cyan-500">
                  Go to Generate
                </Button>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-6">
                <button
                  onClick={() => exportDocument("docx")}
                  disabled={loading || project?.document_type !== "docx"}
                  className={`p-8 rounded-lg border-2 transition flex flex-col items-center gap-4 ${
                    project?.document_type === "docx"
                      ? "border-blue-500 bg-blue-500/10 hover:bg-blue-500/20 cursor-pointer"
                      : "border-slate-700 opacity-50 cursor-not-allowed"
                  }`}
                >
                  <FileText
                    className={`h-16 w-16 ${project?.document_type === "docx" ? "text-blue-400" : "text-slate-500"}`}
                  />
                  <span
                    className={`text-xl font-semibold ${
                      project?.document_type === "docx" ? "text-white" : "text-slate-500"
                    }`}
                  >
                    Word Document
                  </span>
                  <span className="text-slate-400">.docx format</span>
                </button>

                <button
                  onClick={() => exportDocument("pptx")}
                  disabled={loading || project?.document_type !== "pptx"}
                  className={`p-8 rounded-lg border-2 transition flex flex-col items-center gap-4 ${
                    project?.document_type === "pptx"
                      ? "border-orange-500 bg-orange-500/10 hover:bg-orange-500/20 cursor-pointer"
                      : "border-slate-700 opacity-50 cursor-not-allowed"
                  }`}
                >
                  <Presentation
                    className={`h-16 w-16 ${
                      project?.document_type === "pptx" ? "text-orange-400" : "text-slate-500"
                    }`}
                  />
                  <span
                    className={`text-xl font-semibold ${
                      project?.document_type === "pptx" ? "text-white" : "text-slate-500"
                    }`}
                  >
                    PowerPoint
                  </span>
                  <span className="text-slate-400">.pptx format</span>
                </button>
              </div>
            )}
          </Card>
        )}
      </main>
    </div>
  )
}
