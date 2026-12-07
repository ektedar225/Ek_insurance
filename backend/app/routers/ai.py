import json
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AiInteraction, User
from app.schemas import AdvisorRequest, AdvisorResponse, KnowledgeAskRequest, KnowledgeAskResponse
from app.security import get_optional_user, require_roles
from app.services.advisor_service import run_plan_advisor
from app.services.rag_service import ask_knowledge

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.post("/advisor", response_model=AdvisorResponse)
async def ai_plan_advisor(
    payload: AdvisorRequest,
    user: User = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    return await run_plan_advisor(
        db=db,
        query=payload.query,
        user=user,
        simulate_offline=payload.simulate_offline,
    )


@router.post("/knowledge/ask", response_model=KnowledgeAskResponse)
async def ai_knowledge_ask(
    payload: KnowledgeAskRequest,
    user: User = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    return await ask_knowledge(
        db=db,
        question=payload.question,
        user=user,
        plan_id=payload.plan_id,
        policy_id=payload.policy_id,
        doc_type=payload.doc_type,
        conversation_history=payload.conversation_history,
        simulate_offline=payload.simulate_offline,
    )


@router.get("/interactions")
def list_ai_interactions(
    user: User = Depends(require_roles("admin", "senior_claims_manager", "claims_officer")),
    db: Session = Depends(get_db),
):
    rows = db.query(AiInteraction).order_by(AiInteraction.created_at.desc()).limit(50).all()
    return {
        "interactions": [
            {
                "id": r.id,
                "module": r.module,
                "question_masked": r.question_masked,
                "sources": json.loads(r.sources_json or "[]"),
                "confidence": r.confidence,
                "latency_ms": r.latency_ms,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }
