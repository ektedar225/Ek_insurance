# SecureShield — Smart Health Insurance Marketplace (Use Case 2)

A full-stack, demo-ready health insurance marketplace built with a **Python (FastAPI)** backend and **React 19 + Vite** frontend, featuring a deterministic `Decimal` rating engine, underwriting workflow, idempotent sandbox payments, claims tracking, an interactive **SecureShield AI Chatbot**, **AI-A Plan Advisor**, **AI-B Versioned Policy Knowledge RAG**, and **AI-C Claims & Policy Operations Agents** with guardrails G1–G8.

## Prerequisites
- **Python**: `3.14` (tested on `3.14.6`)
- **Node.js & npm**: `Node 22+` (`npm 10+`)
- **Database**: SQLite (`ek_insurance.db`, zero external DB setup required; configurable via `DATABASE_URL`)
- **Optional LLM keys**: Set `GEMINI_API_KEY` or `OPENAI_API_KEY` in `backend/.env` (works 100% deterministically offline even without an external LLM key!)

## One-Command Startup
```bash
chmod +x start.sh
./start.sh
```
- Frontend UI: `http://127.0.0.1:5173`
- Backend Swagger Docs: `http://127.0.0.1:8000/docs`

## Manual Build, Seed, and Test Commands
```bash
# Backend
cd backend
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt
./.venv/bin/python seed_db.py --reset
./.venv/bin/pytest -v
./.venv/bin/uvicorn app.main:app --reload --port 8000

# Frontend (in another terminal)
cd frontend
npm install
npm run dev
```

## Optional Firebase Authentication Setup
SecureShield supports **Firebase Authentication** (Email/Password & Google Sign-In) across the Customer, Claims Staff, and Admin portals:
1. Create a Firebase project and enable **Email/Password** and **Google** sign-in providers in Firebase Console.
2. Add `FIREBASE_PROJECT_ID="your-firebase-project-id"` to `backend/.env`.
3. Add `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID` to `frontend/.env` (or enter them directly in **Admin Portal → Settings**).
4. Note: Public Firebase/Google sign-in only creates `customer` accounts; `admin` and `claims_staff` portals require matching authorized staff roles in the backend database.

## Synthetic Demo Accounts (Password: `Demo@1234`)
| Role | Email | Notes |
| --- | --- | --- |
| Customer | `neha.kulkarni@example.com` | Main user (35, Pune 411013); holds Care Plus `POL-HF-25-001207` & claim `CL-26-0388` |
| Customer | `priya.nair@example.com` | Holds Family Shield `POL-HF-25-003108` started `22 Oct 2025` (wording `2025.2`) |
| Claims Officer | `sunil.pawar@ekinsurance.example` | Authority up to ₹1,00,000 |
| Senior Claims Manager | `rahul.verma@ekinsurance.example` | Authority above ₹1,00,000; approves AI-C proposals |
| Underwriter | `meena.iyer@ekinsurance.example` | Reviews referred proposals |
| Admin | `admin@ekinsurance.example` | Manages knowledge base versions & AI-C kill switch |

## Folder Map
- `backend/app/main.py` — FastAPI entrypoint & router wiring
- `backend/app/models.py` — SQLAlchemy models (`User`, `CustomerProfile`, `Plan`, `RatingBase`, `RatingFactor`, `Quote`, `Proposal`, `Payment`, `Policy`, `Claim`, `KnowledgeDocument`, `DocumentChunk`, `AiInteraction`, `AgentAction`, `AuditLog`)
- `backend/app/services/rating_engine.py` — Authoritative `Decimal` (`ROUND_HALF_UP`) rating engine
- `backend/app/services/underwriting.py` — Deterministic age, cover, and health declaration underwriting rules
- `backend/app/services/advisor_service.py` — AI-A Plan Advisor (structured Pydantic JSON + rating engine)
- `backend/app/services/rag_service.py` — AI-B Policy Knowledge RAG (section chunking, embeddings, metadata/version filtering, prompt injection guard)
- `backend/app/services/agent_service.py` — AI-C Orchestrator & Specialized Agents with Guardrails G1–G8
- `backend/knowledge_docs/` — Approved versioned Markdown knowledge documents
- `backend/tests/test_ek_insurance.py` — Automated pytest suite covering core math, security, AI-A, AI-B, and AI-C
- `frontend/src/components/` — All 12 marketplace screens + persistent `FloatingChatbot.jsx`
- `docs/ARCHITECTURE_AND_AI_EVIDENCE.md` — Architecture, ER summary, AI-A/AI-B/AI-C evidence, guardrails, and demo script
