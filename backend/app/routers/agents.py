from datetime import datetime
from decimal import Decimal
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AgentAction, AgentConfig, AuditLog, Claim, User
from app.schemas import AgentActionDecisionRequest, AgentRunRequest, AgentToggleRequest
from app.security import require_roles
from app.services.agent_service import _serialize_action, log_audit, run_orchestrator

router = APIRouter(prefix="/api/agents", tags=["agents-ai-c"])


@router.get("/actions")
def list_agent_actions(
    status: Optional[str] = Query(default=None),
    user: User = Depends(require_roles("claims_officer", "senior_claims_manager", "underwriter", "admin")),
    db: Session = Depends(get_db),
):
    q = db.query(AgentAction)
    if status:
        q = q.filter(AgentAction.status == status)
    actions = q.order_by(AgentAction.created_at.desc()).all()
    configs = db.query(AgentConfig).all()

    return {
        "actions": [_serialize_action(a) for a in actions],
        "configs": [{"agent_name": c.agent_name, "is_paused": c.is_paused} for c in configs],
        "counters": {
            "total": db.query(AgentAction).count(),
            "automatic": db.query(AgentAction).filter(AgentAction.status == "executed").count(),
            "pending_decision": db.query(AgentAction).filter(AgentAction.status == "proposed").count(),
            "blocked_by_guardrails": db.query(AgentAction).filter(AgentAction.status == "blocked").count(),
        },
    }


@router.post("/run")
async def trigger_agent_run(
    payload: AgentRunRequest,
    user: User = Depends(require_roles("claims_officer", "senior_claims_manager", "admin")),
    db: Session = Depends(get_db),
):
    try:
        return await run_orchestrator(
            db=db,
            goal=payload.goal,
            actor=user,
            claim_id=payload.claim_id,
            policy_id=payload.policy_id,
            simulate_unsafe_approve=payload.simulate_unsafe_approve,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/actions/{action_id}/decision")
def decide_agent_action(
    action_id: int,
    payload: AgentActionDecisionRequest,
    user: User = Depends(require_roles("claims_officer", "senior_claims_manager", "admin")),
    db: Session = Depends(get_db),
):
    act = db.query(AgentAction).filter(AgentAction.id == action_id).first()
    if not act:
        raise HTTPException(status_code=404, detail="Agent action not found.")
    if act.status != "proposed":
        raise HTTPException(status_code=400, detail=f"Action is already '{act.status}'.")
    if payload.decision not in ("approved", "rejected"):
        raise HTTPException(status_code=400, detail="Decision must be 'approved' or 'rejected'.")

    # Authority check (G4)
    if (
        payload.decision == "approved"
        and act.proposed_amount is not None
        and Decimal(str(act.proposed_amount)) > Decimal("100000")
        and user.role == "claims_officer"
    ):
        raise HTTPException(
            status_code=403,
            detail="Authority boundary (G4): Amount exceeds ₹1,00,000; Senior Claims Manager approval required.",
        )

    act.status = payload.decision
    act.approver_id = user.id
    act.approver_notes = payload.notes

    if act.claim_id:
        cl = db.query(Claim).filter(Claim.id == act.claim_id).first()
        if cl:
            cl.status = "Decided"
            if payload.decision == "approved":
                import json
                out = json.loads(act.output_json or "{}")
                prop_dec = out.get("proposed_decision", "Approve")
                if prop_dec == "Reject":
                    cl.decision = "Rejected"
                    cl.approved_amount = Decimal("0")
                elif prop_dec == "Refer for Medical Review":
                    cl.decision = "Referred for Medical Review"
                    cl.approved_amount = Decimal("0")
                else:
                    cl.decision = "Approved"
                    cl.approved_amount = act.proposed_amount
            else:
                cl.decision = "Rejected"
                cl.approved_amount = Decimal("0")
            cl.decision_notes = payload.notes or act.reason
            cl.decided_by_id = user.id
            cl.decided_at = datetime.utcnow()

    db.commit()
    log_audit(db, user.id, user.email, f"AGENT_PROPOSAL_{payload.decision.upper()}", "AgentAction", str(act.id), payload.notes or act.reason)
    return _serialize_action(act)


@router.post("/toggle")
def toggle_agent_kill_switch(
    payload: AgentToggleRequest,
    user: User = Depends(require_roles("admin", "senior_claims_manager")),
    db: Session = Depends(get_db),
):
    cfg = db.query(AgentConfig).filter(AgentConfig.agent_name == payload.agent_name).first()
    if not cfg:
        cfg = AgentConfig(agent_name=payload.agent_name, is_paused=payload.is_paused)
        db.add(cfg)
    else:
        cfg.is_paused = payload.is_paused
        cfg.updated_at = datetime.utcnow()
    db.commit()
    log_audit(db, user.id, user.email, "AGENT_KILL_SWITCH", "AgentConfig", payload.agent_name, f"Paused={payload.is_paused}")
    return {"agent_name": cfg.agent_name, "is_paused": cfg.is_paused}


@router.get("/audit-logs")
def list_audit_logs(
    user: User = Depends(require_roles("claims_officer", "senior_claims_manager", "underwriter", "admin")),
    db: Session = Depends(get_db),
):
    logs = db.query(AuditLog).order_by(AuditLog.at.desc()).limit(100).all()
    return {
        "logs": [
            {
                "id": l.id,
                "actor": l.actor_label,
                "action": l.action,
                "entity": l.entity,
                "entity_id": l.entity_id,
                "details": l.details,
                "at": l.at.isoformat(),
            }
            for l in logs
        ]
    }
