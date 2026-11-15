# DevAgent

**AI Software Engineering Agent Orchestration Platform**

A Supervisor agent classifies each software engineering task and routes it to a specialised Coding, Debugging or Study agent. File changes made by the AI go through a human-in-the-loop approval workflow, so nothing is written to disk without review.

**Live demo:** https://dev-agent-woad.vercel.app

## Features

- **Multi-agent routing:** Supervisor, Coding, Debugging and Study agents
- **Persistent conversation memory** and LLM tool calling
- **Background jobs** with Celery and Redis, plus execution tracing and observability
- **Safe file modification:** `PROPOSE → DIFF → HUMAN APPROVAL → APPLY`
  - Unified diffs generated with `difflib` and shown in a review UI
  - SHA-256 stale-file protection (returns `409 Conflict` if the file changed after the proposal)
  - Atomic writes using a temp file and `os.replace`, so no partial or corrupted files
  - The AI can never edit files on disk without explicit human approval
- **Security:** JWT auth with bcrypt password hashing, role-based access control, per-user data isolation, rate limiting, request size limits, security headers (CSP, X-Frame-Options and more), path traversal protection, safe error handling with no secret or stack trace leakage

## Architecture

```
React Dashboard (Vite) <-> FastAPI Backend <-> Supervisor Agent <-> Specialised Agents <-> Tools & Memory
```

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, JavaScript, CSS, react-markdown |
| Backend | Python, FastAPI, Uvicorn, Pydantic, SQLAlchemy |
| Database | SQLite (dev), PostgreSQL on Neon (production) |
| Jobs | Celery + Redis (Upstash) |
| LLM | Groq via an OpenAI-compatible API (any compatible provider works) |
| Deployment | Vercel (frontend), Render (backend) |

## Project Structure

```
DevAgent/
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI entry point
│   │   ├── config.py        # Environment-based config and validation
│   │   ├── agents/          # Supervisor and specialised agents
│   │   ├── tools/           # Tool registry
│   │   ├── routes/          # API endpoints
│   │   ├── services/        # Business logic (LLM, tools)
│   │   ├── schemas/         # Pydantic models
│   │   ├── memory/          # Conversation memory
│   │   ├── hitl/            # Human-in-the-loop workflows
│   │   ├── database/        # SQLAlchemy models and session
│   │   ├── observability/   # Execution tracing
│   │   ├── jobs/            # Background job management
│   │   ├── workers/         # Celery tasks
│   │   └── middleware/      # Security headers, rate limiter, request size
│   ├── tests/               # pytest suite
│   ├── .env.example
│   └── requirements.txt
└── frontend/
    └── src/
        ├── components/
        ├── App.jsx
        ├── main.jsx
        └── index.css
```

## Getting Started

### Prerequisites

- Python 3.11+
- Node.js 18+
- An OpenAI-compatible API key (Groq, OpenAI, OpenRouter, etc.)

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env          # then fill in your values
uvicorn app.main:app --reload --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

### Environment Variables

Edit `backend/.env`:

```env
LLM_API_KEY=your-api-key-here
LLM_MODEL=llama-3.1-70b-versatile
LLM_BASE_URL=https://api.groq.com/openai/v1
```

| Provider | LLM_BASE_URL |
|---|---|
| Groq | https://api.groq.com/openai/v1 |
| OpenAI | https://api.openai.com/v1 |
| OpenRouter | https://openrouter.ai/api/v1 |

## API Overview

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | Health check |
| POST | `/api/chat` | Send a message to the agents |
| POST | `/api/workspaces/{id}/changes` | Propose a file change |
| GET | `/api/workspaces/{id}/changes` | List change proposals |
| GET | `/api/workspaces/{id}/changes/{proposal_id}` | Get a proposal with its diff |
| POST | `/api/workspaces/{id}/changes/{proposal_id}/approve` | Approve and apply the change |
| POST | `/api/workspaces/{id}/changes/{proposal_id}/reject` | Reject the change |

## Testing

```bash
cd backend
pytest
```

## Roadmap

- [x] Supervisor and specialised agents
- [x] Tool calling and conversation memory
- [x] Human-in-the-loop approvals
- [x] Persistent memory and observability
- [x] Security hardening
- [x] Safe file modification with human approval
- [x] Production deployment (Vercel, Render, Neon, Upstash)
- [ ] CI/CD pipeline
- [ ] OpenTelemetry integration

## Author

**Gopal Nayak** · [Portfolio](https://gopalnayak980.github.io/gopal-portfolio) · [LinkedIn](https://www.linkedin.com/in/gopalnayak2005)

## License

MIT
