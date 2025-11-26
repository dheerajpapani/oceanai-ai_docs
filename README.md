# AI-Assisted Document Authoring and Generation Platform

A full-stack application that enables users to generate professional documents (Word, PowerPoint) with AI-powered content generation, refinement, and export capabilities.

## Features

- **User Authentication**: JWT-based secure authentication
- **Document Generation**: Support for .docx and .pptx formats
- **AI Integration**: Powered by Google Gemini API
- **Content Refinement**: Interactive interface for iterative content improvements
- **Export**: Download finalized documents in Word or PowerPoint format
- **Database**: PostgreSQL for persistent storage

## Architecture

### Backend
- **Framework**: FastAPI (Python)
- **Authentication**: JWT
- **Database**: PostgreSQL with asyncpg
- **AI**: Google Generative AI (Gemini)
- **Document Generation**: python-docx, python-pptx

### Frontend
- **Framework**: Next.js 15 (React)
- **Styling**: Tailwind CSS
- **UI Components**: shadcn/ui
- **State Management**: React hooks

## Setup Instructions

### Prerequisites
- Python 3.11+
- Node.js 18+
- PostgreSQL 14+
- Google Gemini API key

### Backend Setup

1. **Clone and navigate to backend**
\`\`\`bash
cd backend
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
\`\`\`

2. **Configure environment variables**
\`\`\`bash
cp .env.example .env
\`\`\`

Edit `.env` and add your credentials:
\`\`\`
DATABASE_URL=postgresql://user:password@localhost:5432/docgen
JWT_SECRET=your-super-secret-key-here
GEMINI_API_KEY=your-gemini-api-key
FRONTEND_URL=http://localhost:3000
\`\`\`

3. **Initialize database**
\`\`\`bash
psql -U postgres -d docgen -f init_db.sql
\`\`\`

4. **Run backend**
\`\`\`bash
python main.py
# Or with uvicorn:
uvicorn main:app --reload --host 0.0.0.0 --port 8000
\`\`\`

### Frontend Setup

1. **Install dependencies**
\`\`\`bash
npm install
\`\`\`

2. **Configure environment variables**
Create `.env.local`:
\`\`\`
NEXT_PUBLIC_API_URL=http://localhost:8000
\`\`\`

3. **Run development server**
\`\`\`bash
npm run dev
\`\`\`

Visit http://localhost:3000

## Usage Flow

1. **Register/Login**: Create an account or login
2. **Create Project**: Choose document type and main topic
3. **Configure Structure**: Define sections (for Word) or slide titles (for PowerPoint)
4. **Generate Content**: AI generates content for each section
5. **Refine**: Iteratively improve content with refinement prompts
6. **Export**: Download the finalized document

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user

### Projects
- `POST /api/projects` - Create new project
- `GET /api/projects` - List user's projects
- `GET /api/projects/{id}` - Get project details
- `POST /api/projects/{id}/config` - Save document configuration

### Generation & Refinement
- `POST /api/projects/{id}/generate` - Generate content
- `POST /api/projects/{id}/refine` - Refine content
- `POST /api/projects/{id}/feedback` - Submit feedback

### Export
- `GET /api/projects/{id}/export/{format}` - Export document (docx/pptx)

## Deployment

### Deploy Backend to Render

1. Create Render account and connect GitHub
2. Create new Web Service
3. Set build command: `pip install -r requirements.txt`
4. Set start command: `uvicorn main:app --host 0.0.0.0 --port 8000`
5. Add environment variables
6. Deploy

### Deploy Frontend to Vercel

1. Create Vercel account and connect GitHub
2. Import project
3. Add environment variable: `NEXT_PUBLIC_API_URL=<YOUR_RENDER_URL>`
4. Deploy

## Environment Variables

### Backend (.env)
- `DATABASE_URL`: PostgreSQL connection string
- `JWT_SECRET`: Secret key for JWT signing
- `GEMINI_API_KEY`: Google Gemini API key
- `FRONTEND_URL`: Frontend application URL

### Frontend (.env.local)
- `NEXT_PUBLIC_API_URL`: Backend API URL

## Tech Stack

- **Backend**: FastAPI, asyncpg, python-docx, python-pptx, Google Generative AI
- **Frontend**: Next.js 15, React, Tailwind CSS, shadcn/ui
- **Database**: PostgreSQL
- **Deployment**: Vercel (Frontend), Render (Backend)

## Project Structure

\`\`\`
.
├── backend/
│   ├── main.py              # FastAPI application
│   ├── init_db.sql          # Database schema
│   ├── requirements.txt      # Python dependencies
│   └── .env.example          # Environment template
├── app/
│   ├── page.tsx             # Landing page
│   ├── layout.tsx           # Root layout
│   ├── auth/
│   │   ├── login/
│   │   └── register/
│   ├── dashboard/           # Projects dashboard
│   └── projects/            # Project editor
├── components/              # React components
├── .env.local              # Environment configuration
└── README.md
\`\`\`

## Future Enhancements

- Multi-user collaboration
- Template library
- Version history
- Advanced formatting options
- Custom AI model selection
- Document comments/annotations
- Batch processing

## License

MIT
