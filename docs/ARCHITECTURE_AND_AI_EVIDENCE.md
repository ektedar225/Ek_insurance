# SecureShield — Architecture, AI Evidence & Demo Script

## 1. Architecture Overview
- **Frontend**: React 19 + Vite SPA (`frontend/src/`) communicating with FastAPI over `/api/*`. Includes a 12-screen quote-to-claim journey, Staff Console, and a persistent **SecureShield AI Chatbot**.
- **Backend**: Python 3.14 + FastAPI (`backend/app/`) with SQLAlchemy ORM (`ek_insurance.db`), Pydantic v2 schema validation, `bcrypt` password hashing, JWT RBAC tokens, and `Fernet` AES-128-CBC+HMAC encryption for PAN numbers.
- **Deterministic Business Engines**:
  - `rating_engine.py`: Uses `decimal.Decimal` with `ROUND_HALF_UP` (never floating point). Serves `/api/plans`, `/api/plans/compare`, `/api/quotes/preview`, `/api/quotes`, and AI-A (`advisor_service.py`).
  - `underwriting.py`: Evaluates entry age limits (adult 18–65, child 91d–25y), ₹20 lakh medical test threshold, and 5-year serious condition referrals.

## 2. AI Pipelines & Guardrails
### AI-A: Plan Advisor (`POST /api/ai/advisor`)
- Extracts family members, cover amount, budget, and priorities (via LLM JSON mode if `GEMINI_API_KEY`/`OPENAI_API_KEY` is configured, or deterministic NLU fallback).
- Calls `calculate_plan_premium()` in Python code for every candidate plan. The model never computes or overrides prices.
- Enforces: no coverage guarantees ("Will Family Shield definitely pay all our claims?" returns a no-guarantee explanation), clarifying question when ages/cover/city are missing, and explicit `Above budget (+₹X)` tags.

### AI-B: Policy Knowledge RAG (`POST /api/ai/knowledge/ask`)
- Ingests Markdown/PDF documents split by `## Section` headings into `DocumentChunk` with 256-dim vector embeddings.
- Metadata filtering runs **before** similarity scoring:
  - `audience`: Customers never retrieve `Staff` documents (`Claims Approval Authority Matrix`).
  - `wording_version`: Resolves the active customer's policy `start_date` to select the exact wording in force (`2025.2` for Priya Nair's 22 Oct 2025 policy vs `2026.1` for new buyers).
- Returns `{answer, confidence, sources, followUpRequired}` and an honest "not covered in approved documents" message when below `0.65` similarity (e.g., Singapore treatment).

### AI-C: Claims & Policy Operations Agents (`POST /api/agents/run`)
- Guardrails G1–G8 enforced in Python code:
  - **G1**: Allow-listed tools per agent.
  - **G2 / G4**: Agents only create `proposed` actions; any direct approval attempt is blocked with `guardrail_ref="G4"` and logged to `AuditLog`. Claims Officer authority is capped at `₹1,00,000`; `> ₹1,00,000` requires `senior_claims_manager`.
  - **G6**: Immutable `AuditLog` table.
  - **G8**: Global/per-agent Kill Switch (`/api/agents/toggle`).

## 3. 5-Minute Live Demo Script
1. **Home & Quick Quote**: Enter Self (35), Spouse (33), Child (6), Pune `411013`, ₹10 Lakh -> Compare 4 plans (`₹14,883`, `₹19,239`, `₹21,417`, `₹27,951`).
2. **Breakdown & Rounding**: Select Family Shield -> toggle ₹20 Lakh (`₹29,948`), return to ₹10 Lakh + Critical Illness + Personal Accident (`₹23,296`).
3. **KYC & Proposal**: Sign in as Neha (`neha.kulkarni@example.com` / `Demo@1234`), submit proposal with Aditya's Hypertension -> `Accepted`.
4. **Idempotent Sandbox Payment**: Pay with `neha.kulkarni@okbank` -> `POL-HF-26-004581` issued (`2026-11-26` to `2027-11-25`, free-look ends `2026-12-25`).
5. **AI Chatbot & Ask Ek AI**: Test AI-A (25k budget query, no-guarantee query, bare query) and AI-B (Neha `2026.1` 24 months vs Priya `2025.2` 36 months, Singapore not-found, Staff-only matrix blocked).
6. **Staff Console (AI-C)**: Sign in as `rahul.verma@ekinsurance.example`, test Guardrail G4 block on `CL-26-0390`, and approve `CL-26-0388` (`₹1,12,500`).
