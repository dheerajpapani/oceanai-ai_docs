from fastapi import FastAPI, Depends, HTTPException, status, UploadFile, File
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr
from datetime import datetime, timedelta, timezone
import jwt
import os
from typing import Optional, List
import asyncpg
import bcrypt
from docx import Document
from docx.shared import Pt, Inches
from pptx import Presentation
from pptx.util import Inches as PPTInches
from pptx.enum.text import PP_ALIGN
import json
import google.generativeai as genai
from contextlib import asynccontextmanager
from dotenv import load_dotenv
import logging
import tempfile  # <-- for cross-platform temp files

load_dotenv()

# Configuration
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://user:password@localhost/docgen")
JWT_SECRET = os.getenv("JWT_SECRET", "your-secret-key-change-in-production")
JWT_ALGORITHM = "HS256"
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
# Use a valid, current Gemini text model (supports generateContent)
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

logger.info(f"[v0] DATABASE_URL loaded: {DATABASE_URL[:50]}..." if DATABASE_URL else "[v0] DATABASE_URL is None!")
logger.info(f"[v0] GEMINI_API_KEY loaded: {'Yes' if GEMINI_API_KEY else 'No'}")
logger.info(f"[v0] GEMINI_MODEL: {GEMINI_MODEL}")
logger.info(f"[v0] JWT_SECRET loaded: {'Yes' if JWT_SECRET else 'No'}")
logger.info(f"[v0] FRONTEND_URL: {FRONTEND_URL}")

if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)

# Global connection pool
db_pool = None


def get_utc_now():
    """Return timezone-aware UTC datetime"""
    return datetime.now(timezone.utc)


async def init_db(pool):
    """Create all necessary tables with timezone-aware timestamp columns - only if they don't exist"""
    async with pool.acquire() as conn:
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                email VARCHAR(255) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                full_name VARCHAR(255),
                created_at TIMESTAMP WITH TIME ZONE NOT NULL,
                updated_at TIMESTAMP WITH TIME ZONE NOT NULL
            );
            
            CREATE TABLE IF NOT EXISTS projects (
                id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title VARCHAR(255) NOT NULL,
                document_type VARCHAR(50) NOT NULL,
                main_topic TEXT,
                status VARCHAR(50) DEFAULT 'draft',
                structure JSONB,
                created_at TIMESTAMP WITH TIME ZONE NOT NULL,
                updated_at TIMESTAMP WITH TIME ZONE NOT NULL
            );
            
            CREATE TABLE IF NOT EXISTS sections (
                id SERIAL PRIMARY KEY,
                project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                title VARCHAR(255) NOT NULL,
                position INTEGER,
                created_at TIMESTAMP WITH TIME ZONE NOT NULL
            );
            
            CREATE TABLE IF NOT EXISTS content (
                id SERIAL PRIMARY KEY,
                section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
                content TEXT,
                version INTEGER DEFAULT 1,
                created_at TIMESTAMP WITH TIME ZONE NOT NULL,
                updated_at TIMESTAMP WITH TIME ZONE NOT NULL
            );
            
            CREATE TABLE IF NOT EXISTS revisions (
                id SERIAL PRIMARY KEY,
                content_id INTEGER NOT NULL REFERENCES content(id) ON DELETE CASCADE,
                old_content TEXT,
                new_content TEXT,
                refinement_prompt VARCHAR(500),
                created_at TIMESTAMP WITH TIME ZONE NOT NULL
            );
            
            CREATE TABLE IF NOT EXISTS feedback (
                id SERIAL PRIMARY KEY,
                section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
                feedback_type VARCHAR(50),
                comment TEXT,
                created_at TIMESTAMP WITH TIME ZONE NOT NULL
            );
        """)

        try:
            await conn.execute("CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);")
        except Exception:
            pass
        try:
            await conn.execute("CREATE INDEX IF NOT EXISTS idx_sections_project_id ON sections(project_id);")
        except Exception:
            pass
        try:
            await conn.execute("CREATE INDEX IF NOT EXISTS idx_content_section_id ON content(section_id);")
        except Exception:
            pass
        try:
            await conn.execute("CREATE INDEX IF NOT EXISTS idx_revisions_content_id ON revisions(content_id);")
        except Exception:
            pass
        try:
            await conn.execute("CREATE INDEX IF NOT EXISTS idx_feedback_section_id ON feedback(section_id);")
        except Exception:
            pass

        logger.info("[v0] Database schema initialized successfully")


@asynccontextmanager
async def lifespan(app: FastAPI):
    global db_pool
    db_pool = await asyncpg.create_pool(DATABASE_URL, min_size=10, max_size=20)
    logger.info("[v0] Database pool created successfully")

    # Initialize database schema on startup
    await init_db(db_pool)

    yield

    if db_pool:
        await db_pool.close()
    logger.info("[v0] Database pool closed")


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
        FRONTEND_URL,
        "*"  # Allow all origins in development
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allow_headers=["*"],
    expose_headers=["*"],
    max_age=3600,
)

security = HTTPBearer()


# Database helper
async def get_db():
    conn = await db_pool.acquire()
    try:
        yield conn
    finally:
        await db_pool.release(conn)


# Gemini helper
def get_gemini_model():
    if not GEMINI_API_KEY:
        raise HTTPException(status_code=500, detail="Gemini API key not configured")
    try:
        return genai.GenerativeModel(GEMINI_MODEL)
    except Exception as e:
        logger.error(f"[v0] Error creating Gemini model {GEMINI_MODEL}: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to initialize Gemini model: {GEMINI_MODEL}")


# Models (aligned with your frontend)

class UserRegister(BaseModel):
    email: EmailStr
    password: str
    name: str


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user_id: int


class ProjectCreate(BaseModel):
    name: str
    document_type: str
    topic: str


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    status: Optional[str] = None


# Frontend sends: { structure: [{ title: "..." }, ...] }
class DocumentConfig(BaseModel):
    structure: List[dict]


# Frontend sends: { section_id: number } where section_id is index in structure
class ContentGenerationRequest(BaseModel):
    section_id: int


# Frontend sends: { section_id, refinement_prompt }
class ContentRefinement(BaseModel):
    section_id: int
    refinement_prompt: str


# Frontend sends: { section_id, feedback, comment }
class FeedbackRequest(BaseModel):
    section_id: int
    feedback: str
    comment: Optional[str] = None


class SuggestOutlineRequest(BaseModel):
    main_topic: str
    document_type: str


# JWT Functions
def create_token(user_id: int, email: str):
    now = get_utc_now()
    payload = {
        "user_id": user_id,
        "email": email,
        "exp": now + timedelta(days=7),
        "iat": now,
    }
    token = jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
    return token


def verify_token(token: str):
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")


async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token = credentials.credentials
    payload = verify_token(token)
    payload["user_id"] = int(payload.get("user_id", 0))
    return payload


# Auth Routes
@app.post("/api/auth/register", response_model=TokenResponse)
async def register(user: UserRegister, db=Depends(get_db)):
    try:
        existing_user = await db.fetchrow("SELECT id FROM users WHERE email = $1", user.email)
        if existing_user:
            raise HTTPException(status_code=400, detail="Email already registered")

        hashed_password = bcrypt.hashpw(user.password.encode(), bcrypt.gensalt()).decode()
        now = get_utc_now()

        user_id = await db.fetchval(
            "INSERT INTO users (email, password, full_name, created_at, updated_at) "
            "VALUES ($1, $2, $3, $4, $5) RETURNING id",
            user.email,
            hashed_password,
            user.name,
            now,
            now,
        )

        token = create_token(user_id, user.email)
        logger.info(f"[v0] User registered: {user.email} (ID: {user_id})")
        return {"access_token": token, "token_type": "bearer", "user_id": user_id}
    except Exception as e:
        logger.error(f"[v0] Registration error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Registration failed: {str(e)}")


@app.post("/api/auth/login", response_model=TokenResponse)
async def login(user: UserLogin, db=Depends(get_db)):
    try:
        db_user = await db.fetchrow("SELECT id, password FROM users WHERE email = $1", user.email)
        if not db_user or not bcrypt.checkpw(user.password.encode(), db_user["password"].encode()):
            raise HTTPException(status_code=401, detail="Invalid credentials")

        token = create_token(db_user["id"], user.email)
        logger.info(f"[v0] User logged in: {user.email}")
        return {"access_token": token, "token_type": "bearer", "user_id": db_user["id"]}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[v0] Login error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Login failed: {str(e)}")


# Project Routes
@app.post("/api/projects")
async def create_project(project: ProjectCreate, current_user=Depends(get_current_user), db=Depends(get_db)):
    try:
        now = get_utc_now()
        user_id = int(current_user["user_id"])
        project_id = await db.fetchval(
            "INSERT INTO projects (user_id, title, document_type, main_topic, created_at, updated_at) "
            "VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
            user_id,
            project.name,
            project.document_type,
            project.topic,
            now,
            now,
        )
        logger.info(f"[v0] Project created: {project.name} (ID: {project_id})")
        return {"project_id": project_id, "status": "created"}
    except Exception as e:
        logger.error(f"[v0] Create project error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to create project: {str(e)}")


@app.get("/api/projects")
async def get_projects(current_user=Depends(get_current_user), db=Depends(get_db)):
    try:
        user_id = int(current_user["user_id"])
        projects = await db.fetch(
            "SELECT id, title, document_type, main_topic, status, created_at "
            "FROM projects WHERE user_id = $1 ORDER BY created_at DESC",
            user_id,
        )
        logger.info(f"[v0] Retrieved {len(projects)} projects for user {user_id}")
        return [dict(p) for p in projects]
    except Exception as e:
        logger.error(f"[v0] Get projects error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch projects: {str(e)}")


@app.get("/api/projects/{project_id}")
async def get_project(project_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    """
    Return project + sections + latest content + latest feedback
    in the shape your frontend expects.
    """
    try:
        user_id = int(current_user["user_id"])
        project = await db.fetchrow(
            "SELECT id, title, document_type, main_topic, status, structure, created_at, updated_at "
            "FROM projects WHERE id = $1 AND user_id = $2",
            project_id,
            user_id,
        )
        if not project:
            raise HTTPException(status_code=404, detail="Project not found")

        # structure can be a Python list (good) or a JSON string (old behavior / driver quirk)
        raw_structure = project["structure"]
        structure = raw_structure
        if isinstance(raw_structure, str):
            try:
                structure = json.loads(raw_structure)
            except Exception:
                structure = raw_structure  # worst case, just return as-is

        sections = await db.fetch(
            "SELECT id, title, position FROM sections WHERE project_id = $1 ORDER BY position, id",
            project_id,
        )

        section_ids = [s["id"] for s in sections]
        content_map = {}
        feedback_map = {}

        if section_ids:
            # Latest content per section
            contents = await db.fetch(
                """
                SELECT DISTINCT ON (section_id) section_id, content
                FROM content
                WHERE section_id = ANY($1::int[])
                ORDER BY section_id, version DESC, created_at DESC
                """,
                section_ids,
            )
            content_map = {c["section_id"]: c["content"] for c in contents}

            # Latest feedback per section
            feedback_rows = await db.fetch(
                """
                SELECT DISTINCT ON (section_id) section_id, feedback_type, comment
                FROM feedback
                WHERE section_id = ANY($1::int[])
                ORDER BY section_id, created_at DESC
                """,
                section_ids,
            )
            feedback_map = {
                f["section_id"]: {
                    "feedback": f["feedback_type"],
                    "comment": f["comment"],
                }
                for f in feedback_rows
            }

        section_list = [
            {
                "id": s["id"],
                "title": s["title"],
                "content": content_map.get(s["id"], ""),
                "feedback": feedback_map.get(s["id"], {}).get("feedback"),
                "comment": feedback_map.get(s["id"], {}).get("comment"),
            }
            for s in sections
        ]

        project_dict = {
            "id": project["id"],
            "title": project["title"],
            "document_type": project["document_type"],
            "main_topic": project["main_topic"],
            "status": project["status"],
            "structure": structure,
            "created_at": project["created_at"],
            "updated_at": project["updated_at"],
            "sections": section_list,
        }

        logger.info(f"[v0] Retrieved project {project_id} with {len(section_list)} sections")
        return project_dict
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[v0] Get project error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch project: {str(e)}")


@app.delete("/api/projects/{project_id}")
async def delete_project(project_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    try:
        user_id = int(current_user["user_id"])
        project = await db.fetchrow(
            "SELECT id FROM projects WHERE id = $1 AND user_id = $2",
            project_id,
            user_id,
        )
        if not project:
            raise HTTPException(status_code=404, detail="Project not found")

        await db.execute("DELETE FROM projects WHERE id = $1", project_id)
        logger.info(f"[v0] Project deleted: {project_id}")
        return {"status": "deleted"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[v0] Delete project error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to delete project: {str(e)}")


@app.post("/api/projects/{project_id}/config")
async def save_config(
    project_id: int,
    config: DocumentConfig,
    current_user=Depends(get_current_user),
    db=Depends(get_db),
):
    """
    Frontend sends: { structure: [{ title: "..." }, ...] }
    We store as JSON string to be compatible with both TEXT and JSONB columns.
    """
    try:
        project = await db.fetchrow(
            "SELECT id FROM projects WHERE id = $1 AND user_id = $2",
            project_id,
            current_user["user_id"],
        )
        if not project:
            raise HTTPException(status_code=404, detail="Project not found")

        logger.info(f"[v0] Saving config for project {project_id}, structure length={len(config.structure)}")

        now = get_utc_now()
        await db.execute(
            "UPDATE projects SET structure = $1, status = $2, updated_at = $3 WHERE id = $4",
            json.dumps(config.structure),  # <- store as JSON string
            "configured",
            now,
            project_id,
        )
        logger.info(f"[v0] Configuration saved for project {project_id}")
        return {"status": "saved"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[v0] Save config error: {repr(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to save configuration: {str(e)}")


@app.post("/api/projects/{project_id}/suggest-outline")
async def suggest_outline(
    project_id: int,
    body: SuggestOutlineRequest,
    current_user=Depends(get_current_user),
    db=Depends(get_db),
):
    """
    AI-suggested outline for a project.
    """
    try:
        # Verify project ownership
        project = await db.fetchrow(
            "SELECT id, title FROM projects WHERE id = $1 AND user_id = $2",
            project_id,
            current_user["user_id"],
        )
        if not project:
            raise HTTPException(status_code=404, detail="Project not found")

        main_topic = body.main_topic
        document_type = body.document_type

        model = get_gemini_model()

        if document_type == "docx":
            prompt = (
                f'You are a professional document planner. Create a well-structured outline for a Word document about: '
                f'"{main_topic}"\n\n'
                "Generate 5-8 section headers that would create a comprehensive and professional document.\n"
                "Return ONLY the section titles, one per line, no numbering or bullet points.\n"
                "Example format:\n"
                "Executive Summary\n"
                "Introduction\n"
                "Market Overview\n"
                "Key Findings\n"
                "Recommendations\n"
                "Conclusion"
            )
        else:
            prompt = (
                f'You are a professional presentation designer. Create a well-structured outline for a PowerPoint '
                f'presentation about: "{main_topic}"\n\n'
                "Generate 6-10 slide titles that would create an engaging and professional presentation.\n"
                "Return ONLY the slide titles, one per line, no numbering or bullet points.\n"
                "Example format:\n"
                "Title Slide\n"
                "Introduction\n"
                "Problem Statement\n"
                "Current Landscape\n"
                "Our Solution\n"
                "Key Benefits\n"
                "Implementation Plan\n"
                "Next Steps\n"
                "Q&A"
            )

        response = model.generate_content(prompt)
        text = response.text or ""

        outline = [
            line.strip()
            for line in text.split("\n")
            if line.strip()
            and not line.strip().startswith("#")
            and not line.strip().split()[0].rstrip(".").isdigit()
        ]

        logger.info(f"[v0] AI suggested outline for project {project_id}: {outline}")
        return {"outline": outline, "document_type": document_type}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[v0] Suggest outline error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to suggest outline: {str(e)}")


# AI Generation Routes
@app.post("/api/projects/{project_id}/generate")
async def generate_content(
    project_id: int,
    request: ContentGenerationRequest,
    current_user=Depends(get_current_user),
    db=Depends(get_db),
):
    """
    Frontend sends section_id as INDEX into project.structure.
    We:
      - read structure from project
      - use that index to get section title
      - generate text
      - upsert section for that position
      - insert content with proper versioning
    """
    try:
        project = await db.fetchrow(
            "SELECT * FROM projects WHERE id = $1 AND user_id = $2",
            project_id,
            current_user["user_id"],
        )
        if not project:
            raise HTTPException(status_code=404, detail="Project not found")

        raw_structure = project["structure"] or []
        structure = raw_structure
        if isinstance(raw_structure, str):
            try:
                structure = json.loads(raw_structure)
            except Exception:
                structure = []

        if not isinstance(structure, list) or len(structure) == 0:
            raise HTTPException(status_code=400, detail="Project has no structure configured")

        idx = request.section_id
        if idx < 0 or idx >= len(structure):
            raise HTTPException(status_code=400, detail="Invalid section index")

        section_meta = structure[idx]
        if isinstance(section_meta, dict):
            section_title = section_meta.get("title", f"Section {idx + 1}")
        else:
            section_title = str(section_meta)

        model = get_gemini_model()
        prompt = (
            f"Topic: {project['main_topic']}\n"
            f"Section title: {section_title}\n"
            "Generate professional, well-structured content for this section. "
            "Use clear paragraphs and avoid bullet points unless necessary."
        )

        response = model.generate_content(prompt)
        generated_text = response.text or ""

        now = get_utc_now()

        # Reuse existing section for same position if it exists
        existing_section = await db.fetchrow(
            "SELECT id FROM sections WHERE project_id = $1 AND position = $2",
            project_id,
            idx,
        )
        if existing_section:
            section_id = existing_section["id"]
        else:
            section_id = await db.fetchval(
                "INSERT INTO sections (project_id, title, position, created_at) "
                "VALUES ($1, $2, $3, $4) RETURNING id",
                project_id,
                section_title,
                idx,
                now,
            )

        # Proper versioning of content
        latest_version = await db.fetchval(
            "SELECT COALESCE(MAX(version), 0) FROM content WHERE section_id = $1",
            section_id,
        )
        new_version = (latest_version or 0) + 1

        await db.fetchval(
            "INSERT INTO content (section_id, content, version, created_at, updated_at) "
            "VALUES ($1, $2, $3, $4, $5) RETURNING id",
            section_id,
            generated_text,
            new_version,
            now,
            now,
        )

        logger.info(f"[v0] Content generated for section {section_id} (index {idx}, version {new_version})")
        return {"section_id": section_id, "content": generated_text}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[v0] Generate content error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to generate content: {str(e)}")


@app.post("/api/projects/{project_id}/refine")
async def refine_content(
    project_id: int,
    request: ContentRefinement,
    current_user=Depends(get_current_user),
    db=Depends(get_db),
):
    """
    Frontend sends: { section_id, refinement_prompt }
    """
    try:
        project = await db.fetchrow(
            "SELECT id FROM projects WHERE id = $1 AND user_id = $2",
            project_id,
            current_user["user_id"],
        )
        if not project:
            raise HTTPException(status_code=404, detail="Project not found")

        section = await db.fetchrow(
            "SELECT id, title FROM sections WHERE project_id = $1 AND id = $2",
            project_id,
            request.section_id,
        )
        if not section:
            raise HTTPException(status_code=404, detail="Section not found")

        content = await db.fetchrow(
            "SELECT id, content, version FROM content WHERE section_id = $1 ORDER BY version DESC LIMIT 1",
            request.section_id,
        )

        if not content:
            raise HTTPException(status_code=404, detail="Content not found")

        model = get_gemini_model()
        response = model.generate_content(
            f"Original content:\n{content['content']}\n\nRefinement request: {request.refinement_prompt}"
        )
        refined_text = response.text or ""

        now = get_utc_now()
        await db.execute(
            "INSERT INTO revisions (content_id, refinement_prompt, new_content, created_at) "
            "VALUES ($1, $2, $3, $4)",
            content["id"],
            request.refinement_prompt,
            refined_text,
            now,
        )

        await db.execute(
            "INSERT INTO content (section_id, content, version, created_at, updated_at) "
            "VALUES ($1, $2, $3, $4, $5)",
            request.section_id,
            refined_text,
            content["version"] + 1,
            now,
            now,
        )

        logger.info(f"[v0] Content refined for section {request.section_id}")
        return {"refined_content": refined_text}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[v0] Refine content error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to refine content: {str(e)}")


@app.post("/api/projects/{project_id}/feedback")
async def submit_feedback(
    project_id: int,
    feedback: FeedbackRequest,
    current_user=Depends(get_current_user),
    db=Depends(get_db),
):
    """
    Frontend sends: { section_id, feedback: "like"|"dislike", comment? }
    Stored as feedback_type/comment.
    """
    try:
        project = await db.fetchrow(
            "SELECT id FROM projects WHERE id = $1 AND user_id = $2",
            project_id,
            current_user["user_id"],
        )
        if not project:
            raise HTTPException(status_code=404, detail="Project not found")

        now = get_utc_now()
        await db.execute(
            "INSERT INTO feedback (section_id, feedback_type, comment, created_at) "
            "VALUES ($1, $2, $3, $4)",
            feedback.section_id,
            feedback.feedback,
            feedback.comment,
            now,
        )

        logger.info(f"[v0] Feedback submitted for section {feedback.section_id}")
        return {"status": "saved"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[v0] Submit feedback error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to submit feedback: {str(e)}")


# Export Routes
@app.get("/api/projects/{project_id}/export/{format}")
async def export_document(
    project_id: int,
    format: str,
    current_user=Depends(get_current_user),
    db=Depends(get_db),
):
    try:
        project = await db.fetchrow(
            "SELECT * FROM projects WHERE id = $1 AND user_id = $2",
            project_id,
            current_user["user_id"],
        )
        if not project:
            raise HTTPException(status_code=404, detail="Project not found")

        sections = await db.fetch(
            "SELECT * FROM sections WHERE project_id = $1 ORDER BY position, id",
            project_id,
        )

        if not sections:
            raise HTTPException(status_code=404, detail="No sections found")

        section_ids = [s["id"] for s in sections]
        if section_ids:
            contents = await db.fetch(
                """
                SELECT DISTINCT ON (section_id) section_id, content
                FROM content
                WHERE section_id = ANY($1::int[])
                ORDER BY section_id, version DESC, created_at DESC
                """,
                section_ids,
            )
            content_dict = {row["section_id"]: row["content"] for row in contents}
        else:
            content_dict = {}

        tmp_dir = tempfile.gettempdir()
        if format == "docx":
            doc = Document()
            doc.add_heading(project["title"], 0)
            for section in sections:
                doc.add_heading(section["title"], level=1)
                doc.add_paragraph(content_dict.get(section["id"], "") or "")

            filepath = os.path.join(tmp_dir, f"{project_id}.docx")
            doc.save(filepath)
        elif format == "pptx":
            prs = Presentation()
            blank_slide_layout = prs.slide_layouts[6]

            for section in sections:
                slide = prs.slides.add_slide(blank_slide_layout)
                title = slide.shapes.add_textbox(PPTInches(0.5), PPTInches(0.5), PPTInches(9), PPTInches(1))
                title.text = section["title"]
                content_box = slide.shapes.add_textbox(PPTInches(0.5), PPTInches(1.5), PPTInches(9), PPTInches(5))
                content_box.text = content_dict.get(section["id"], "") or ""

            filepath = os.path.join(tmp_dir, f"{project_id}.pptx")
            prs.save(filepath)
        else:
            raise HTTPException(status_code=400, detail="Invalid format")

        logger.info(f"[v0] Document exported: {project_id} as {format} -> {filepath}")
        return FileResponse(filepath, media_type="application/octet-stream", filename=f"{project['title']}.{format}")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[v0] Export document error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to export document: {str(e)}")


@app.get("/api/health")
async def health_check():
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
