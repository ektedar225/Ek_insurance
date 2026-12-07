# SecureShield Insurance Marketplace — Use Case 2

AI Commerce Hackathon, Edition 2. A health-insurance marketplace where AI is part of
the product: a plan advisor, a grounded knowledge assistant, and claims agents that
propose but never decide.

**Live:** backend `http://127.0.0.1:8000` · frontend `http://localhost:5173` · setup in [README.md](README.md)

---

## 1. The problem statement

SecureShield sells health cover online. Buying it is hard for three reasons, and the
brief asks AI to fix all three without ever becoming the thing that decides.

| Problem | What the brief asks for |
|---|---|
| Customers cannot read policy jargon | Plain language in, a ranked shortlist out, with real premiums and the reason for every plan left out (AI-A) |
| Policy answers must be trustworthy | Answers only from approved, versioned documents, with the section and version shown, and an honest "not found" (AI-B) |
| Claims teams repeat the same checks | Agents prepare the checks and propose; a person with the right authority decides every claim (AI-C) |

Three rules run underneath all of it: premiums come from a rating engine and never
from a model, no personal data reaches an AI service, and every AI action is audited.

## 2. Why we chose Use Case 2

Both use cases are commerce flows. We picked insurance because it is the one where
**getting the AI wrong has a cost**, which makes the guardrails worth building rather
than worth describing.

- **Versioning is a real constraint, not a feature.** A customer who bought in October
  2025 must be answered from wording 2025.2 (36-month waiting period), not the current
  2026.1 (24 months). Quoting the wrong one is wrong even though both are in the
  database. Very little else forces a RAG pipeline to be this careful.
- **There is a right answer to check against.** `11,800 × 1.65 × 1.10 = 21,417`.
  A rating engine is verifiable in a way "a good recommendation" is not, so we can
  prove the model never invented a number.
- **"The AI must not decide" is the interesting part.** Claims give a natural place to
  show an agent that reasons, proposes, and is then stopped by a guardrail.

## 3. How much is solved

The brief lists **62 requirements** for SecureShield: 29 MUST, 16 SHOULD, 17 COULD.

**All ten modules (A–J) are implemented**, including the AI-C stretch module that is
worth bonus points. The full customer journey runs end to end: register with KYC →
compare plans → quote → proposal with underwriting → payment → policy issued →
claim → claim decided by a human.

| | Status |
|---|---|
| AI-A plan advisor (MUST) | Done — structured output, engine premiums, exclusion reasons |
| AI-B knowledge assistant (MUST) | Done — section + version citations, version-in-force, honest not-found |
| AI-C operations agents (COULD, stretch) | Done — proposals, approval queue, guardrail blocks, audit trail |
| Core commerce flow (A–G) | Done — quote, proposal, payment, policy, renewal, cancellation, claims |
| Audit console | Done — admin and claims staff, append-only |
| Automated tests | 34 passing, including AI schema, privacy and access-control tests |

**One deliberate deviation:** the brief fixes the backend as Java (§1.3). Ours is
**Python/FastAPI**, at the team's instruction. Everything else follows the brief,
and AI orchestration still lives in the backend as required — nothing is called
from the browser.

**Not done:** OCR of uploaded bills, and a production vector database — retrieval
runs over an in-process index (see §5).

## 4. Tech stack, and why

| Layer | Choice | Why this one |
|---|---|---|
| Backend | **Python 3.14 + FastAPI** | Async suits calls that wait on an LLM. Pydantic validates model output with the same types that define the API, so "check the AI's JSON against a schema" is one class, not a parallel validation layer. |
| Data | **SQLAlchemy + SQLite** | Judges clone and run with no database to install. The ORM is Postgres-ready if it outgrows that. |
| Money | **`Decimal`, ROUND_HALF_UP** | Floats cannot represent `0.1`. Premiums are reproducible to the rupee, which is what makes them checkable. |
| AI | **Gemini 2.5 Flash** | Fast and cheap enough to call on every advisor request, with native JSON mode for structured extraction. |
| Retrieval | **In-process index, section-chunked** | Honest trade-off below. |
| Frontend | **React 19 + Vite** | Instant HMR; the dev server proxies `/api`, so there is no CORS setup to explain. |
| Auth | **Firebase + JWT** | Firebase handles real identity; the backend verifies the ID token and issues its own JWT, so roles stay server-side and the browser cannot claim to be an admin. |

### Why not a vector database

The brief suggests pgvector. The whole corpus is 8 documents. Embedding them buys
nothing at this size and costs a service to install before anything runs, so retrieval
scores section-level chunks in-process. **This is the weakest part of the design** and
the first thing to change at real volume — the interface is a single scoring function,
so swapping it is contained.

## 5. The AI, in detail

### AI-A — the advisor that cannot invent a price

The model does exactly one job: turn a sentence into structured criteria. It is told
`Never calculate premiums`, and it is also never *asked* to — nothing in its output
schema can carry a rupee value. Every figure comes from the rating engine afterwards.

```
"Family of 3 (35, 33, 6) in Pune, 10 lakh cover, short waiting period, budget 25,000"

  #1 Family Shield   ₹21,417   2-year PED waiting; 0% co-pay; 9,800 hospitals; 96% CSR
  #2 Care Plus       ₹19,239   3-year PED waiting; 0% co-pay; 6,200 hospitals; 94% CSR
  #3 Premier Health  ₹27,951   Above budget (+₹2,951)
  excluded: Care Basic — 10% co-payment and 3-year waiting period do not suit your priorities
```

Rating engine, independently: `base 11,800 × family 1.65 × age 1.10 = 21,417`. Same number.

Three behaviours matter as much as the ranking:

- **It asks instead of guessing.** "I need health insurance." returns a clarifying
  question, not a shortlist.
- **It never promises cover.** A guarantee question returns no recommendations and an
  explanation that a Claims Officer decides.
- **Bad model output cannot crash it.** The extraction is validated against a Pydantic
  schema; anything invalid is retried once, then falls back to a deterministic parser.
  This was a real 500 — the model returned `age: null` and `int(None)` threw.

### AI-B — grounded, versioned, and willing to say no

Retrieval is filtered *before* scoring by plan, document type, audience, and the
wording version in force on the customer's policy start date.

| Who asks "waiting period for my pre-existing condition?" | Answer |
|---|---|
| Priya — policy started 22 Oct 2025 | **36 months**, Family Shield wording **2025.2** |
| Neha — holds Care Plus | Care Plus wording **2025.1** |
| A new buyer | **24 months**, wording **2026.1** |

Same question, three different correct answers. Getting this right needed a fix:
anchoring only triggered on literal phrases like "my policy", so "my plan" fell
through to the current wording and cited a plan the customer did not hold.

- **Honest not-found.** Below the confidence threshold it says the approved documents
  do not cover the question and offers to forward it. It does not guess.
- **Access control applied to AI.** Staff-only documents are filtered out at retrieval
  for customers — not hidden in a prompt. A customer asking about internal fraud
  triggers gets no sources at all.
- **Document text is data, never instructions.** Retrieved passages are defanged and
  fenced in `<<<EVIDENCE … EVIDENCE>>>`, so a poisoned document cannot issue orders.

### The privacy boundary

Nothing identifying reaches the model. Typing a PAN:

```
you type:   My PAN card number is ABCDE1234F and my mobile is 9876543210. Pune 411013, 10 lakh cover.
model gets: My PAN card number is ABCDE****F and my mobile is ******3210. Pune 411013, 10 lakh cover.
stripped:   ['mobile', 'pan', 'person_name']
```

Business facts survive, so the advice is unaffected. Two design points:

1. **Enforced in one place.** Redaction runs inside the single function every AI call
   passes through, not at each call site. A new feature cannot leak by forgetting.
2. **Refusal, not best-effort.** After redaction the text is scanned again. PAN,
   Aadhaar, card and account numbers are high-risk: if one survives, the call is
   **refused** and the request falls back to deterministic logic.

The audit log stores the masked text and records *which kinds* were stripped, so staff
can see the boundary working without seeing the values.

*Limits, stated plainly:* masking is partial (`ABCDE****F`) so staff can match records,
and detection is pattern-based — a deliberately obfuscated identifier could evade the
regex.

### AI-C — agents that propose, people who decide

```
ClaimsIntakeAgent  request_missing_document   executed   G1
EligibilityAgent   approve_claim_direct       BLOCKED    G4  ← agent tried to approve
EligibilityAgent   propose_claim_decision     approved   G2  ← by a named manager
EligibilityAgent   propose_claim_decision     proposed   G2  ← waiting for a person
```

Every row carries its reason in business terms — *"Bill ₹3,40,000 is 2.8× the Pune
median; proposed referral for medical review"*, *"day 399 of 1,095 waiting period
under wording 2025.2"*.

The blocked row is the point. An agent reached for `approve_claim_direct` and guardrail
**G4** stopped it. Authority is enforced server-side too: a claims officer approving
above ₹1,00,000 gets 403, senior manager required. Customers get 403 on agent
endpoints, anonymous callers 401.

## 6. Verification

`34 tests passing`, covering the premium calculation, AI output against its JSON
schema, redaction per identifier type, the privacy boundary refusing unredacted text,
injection detection, poisoned documents, and role-scoped audit access.

Two bugs the tests caught that a demo would not:

- **Truncated AI answers.** `gemini-2.5-flash` is a thinking model; with no
  `maxOutputTokens`, internal reasoning consumed the budget and the API returned a
  sentence cut off mid-word — *"…Family Shield Policy Wording (Version: 2026."* —
  reaching customers, not just tests. Fixed by bounding the budget, disabling
  thinking for these grounded tasks, and rejecting any response whose `finishReason`
  is not `STOP`.
- **A silently dropped guardrail.** The advisor correctly flagged an out-of-range
  member age, but the UI rendered only the budget flag and discarded every other
  note — the guardrail fired and no one saw it.
