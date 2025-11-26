# AI-Assisted Document Authoring and Generation Platform

A full-stack application that enables users to generate professional documents (Word, PowerPoint) with AI-powered content generation, refinement, and export capabilities.

🌐 **Live Deployments**
- **Backend (Render):** https://oceanai-ai-docs.onrender.com  
- **Frontend (Vercel):** https://oceanai-ai-docs.vercel.app  

These links represent the production-ready live version of the platform.

## Features

- **User Authentication** — Secure JWT-based login  
- **AI Content Generation** — Powered by Google Gemini  
- **Word & PowerPoint Output** — Export clean .docx and .pptx files  
- **Refinement Workflow** — Iterative AI-assisted improvements  
- **Feedback System** — Like/Dislike + comments per section  
- **PostgreSQL Persistence** — Full async workflow using asyncpg  

## Architecture

### Backend
- FastAPI  
- PostgreSQL + asyncpg  
- JWT authentication  
- Google Generative AI (Gemini)  
- python-docx & python-pptx  

### Frontend
- Next.js 15  
- Tailwind CSS  
- shadcn/ui components  
- React Hooks  

## Setup Instructions

### Prerequisites
- Python 3.11+
- Node.js 18+
- PostgreSQL
- Gemini API Key

---

## Backend Setup

```bash
cd backend
python -m venv venv
source venv/bin/activate     # Windows: venv\Scripts\activate
pip install -r requirements.txt
````

Create `.env`:

```
DATABASE_URL=postgresql://user:password@localhost:5432/docgen
JWT_SECRET=your-super-secret-key-here
GEMINI_API_KEY=your-gemini-api-key
FRONTEND_URL=http://localhost:3000
```

Initialize DB:

```bash
psql -U postgres -d docgen -f init_db.sql
```

Run backend:

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

---

## Frontend Setup

```bash
npm install
```

Create `.env.local`:

```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Run:

```bash
npm run dev
```

Visit: [http://localhost:3000](http://localhost:3000)

---

## Usage Flow

1. Register or log in
2. Create project
3. Configure structure
4. Generate AI content
5. Refine content
6. Export .docx / .pptx

---

## API Endpoints

### Auth

* POST `/api/auth/register`
* POST `/api/auth/login`

### Projects

* POST `/api/projects`
* GET `/api/projects`
* GET `/api/projects/{id}`
* POST `/api/projects/{id}/config`
* POST `/api/projects/{id}/suggest-outline`

### AI

* POST `/api/projects/{id}/generate`
* POST `/api/projects/{id}/refine`
* POST `/api/projects/{id}/feedback`

### Export

* GET `/api/projects/{id}/export/{format}`

---

## Deployment

### Backend on Render

Live URL → **[https://oceanai-ai-docs.onrender.com](https://oceanai-ai-docs.onrender.com)**

Render Settings:

* Build: `pip install -r requirements.txt`
* Start: `uvicorn main:app --host 0.0.0.0 --port 8000`
* Add environment variables
* Auto-deploy from GitHub

### Frontend on Vercel

Live URL → **[https://oceanai-ai-docs.vercel.app](https://oceanai-ai-docs.vercel.app)**

Vercel Settings:

* Add `NEXT_PUBLIC_API_URL=https://oceanai-ai-docs.onrender.com`
* Framework: Next.js
* Automatic deployments from GitHub

---

## Environment Variables

### Backend (.env)

```
DATABASE_URL=
JWT_SECRET=
GEMINI_API_KEY=
FRONTEND_URL=
```

### Frontend (.env.local)

```
NEXT_PUBLIC_API_URL=
```

---

## Project Structure

```
.
├── backend/
│   ├── main.py
│   ├── init_db.sql
│   ├── requirements.txt
│   └── .env.example
├── app/
│   ├── page.tsx
│   ├── layout.tsx
│   ├── auth/
│   ├── dashboard/
│   └── projects/
├── components/
├── .env.local
└── README.md
```

---

## Future Enhancements

* Real-time collaboration
* Template library
* Document version history
* Advanced formatting tools
* Multiple AI model choices
* Commenting & annotation system
* Batch document generation

---

## License

```
MIT
```
