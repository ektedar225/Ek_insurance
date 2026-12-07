"""
Audit and observability API for admin and claims staff.

Covers the brief's observability requirement (section 3.10): an audit log of
proposals, payments, policy issue and claim decisions; every AI request logged
with module, masked input, sources, output, confidence and latency; and the
full AI-C agent trail.

Visibility is scoped by role. Claims staff see claim, agent and AI activity.
Only an admin sees account, rating-table and knowledge-base administration.
The log is append-only: this router exposes no write or delete route.
"""

import json
from datetime import datetime, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AgentAction, AiInteraction, AuditLog, Claim, User
from app.security import require_roles

router = APIRouter(prefix="/api/audit", tags=["audit"])

STAFF_ROLES = ("admin", "claims_officer", "senior_claims_manager", "underwriter")

# Actions a claims-side user is entitled to see. An admin sees everything.
CLAIMS_VISIBLE_PREFIXES = (
    "CLAIM_",
    "AGENT_",
    "KB_",
    "POLICY_",
    "PAYMENT_",
)


def _scope_for(user: User):
    """Return the action prefixes this user may read, or None for everything."""
    if user.role == "admin":
        return None
    return CLAIMS_VISIBLE_PREFIXES


@router.get("/logs")
def list_audit_logs(
    user: User = Depends(require_roles(*STAFF_ROLES)),
    db: Session = Depends(get_db),
    action: Optional[str] = None,
    entity: Optional[str] = None,
    actor: Optional[str] = None,
    q: Optional[str] = None,
    days: int = Query(default=365, ge=1, le=3650),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    """Paginated, filterable audit trail."""
    query = db.query(AuditLog)

    prefixes = _scope_for(user)
    if prefixes is not None:
        query = query.filter(or_(*[AuditLog.action.like(f"{p}%") for p in prefixes]))

    if action:
        query = query.filter(AuditLog.action == action)
    if entity:
        query = query.filter(AuditLog.entity == entity)
    if actor:
        query = query.filter(AuditLog.actor_label.ilike(f"%{actor}%"))
    if q:
        like = f"%{q}%"
        query = query.filter(
            or_(
                AuditLog.details.ilike(like),
                AuditLog.entity_id.ilike(like),
                AuditLog.action.ilike(like),
            )
        )
    query = query.filter(AuditLog.at >= datetime.utcnow() - timedelta(days=days))

    total = query.count()
    rows = query.order_by(AuditLog.at.desc()).offset(offset).limit(limit).all()

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "scope": "all" if prefixes is None else "claims",
        "logs": [
            {
                "id": r.id,
                "actor": r.actor_label,
                "action": r.action,
                "entity": r.entity,
                "entity_id": r.entity_id,
                "details": r.details,
                "at": r.at.isoformat(),
            }
            for r in rows
        ],
    }


@router.get("/ai-interactions")
def list_ai_interactions(
    user: User = Depends(require_roles(*STAFF_ROLES)),
    db: Session = Depends(get_db),
    module: Optional[str] = Query(default=None, pattern="^(AI-A|AI-B|AI-C)$"),
    only_blocked: bool = False,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    """Every AI request, with the masked input and what privacy stripped from it."""
    query = db.query(AiInteraction)
    if module:
        query = query.filter(AiInteraction.module == module)
    if only_blocked:
        query = query.filter(AiInteraction.blocked_reason.isnot(None))

    total = query.count()
    rows = query.order_by(AiInteraction.created_at.desc()).offset(offset).limit(limit).all()

    def _loads(raw: Optional[str], default):
        try:
            return json.loads(raw) if raw else default
        except (json.JSONDecodeError, TypeError):
            return default

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "interactions": [
            {
                "id": r.id,
                "module": r.module,
                # Already redacted at the privacy boundary before storage.
                "question_masked": r.question_masked,
                "response": _loads(r.response_json, {}),
                "sources": _loads(r.sources_json, []),
                "confidence": r.confidence,
                "latency_ms": r.latency_ms,
                "redactions": _loads(r.redactions_json, []),
                "blocked_reason": r.blocked_reason,
                "at": r.created_at.isoformat(),
            }
            for r in rows
        ],
    }


@router.get("/agent-actions")
def list_agent_actions(
    user: User = Depends(require_roles(*STAFF_ROLES)),
    db: Session = Depends(get_db),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    """The AI-C agent trail: every step with reason, confidence and approver."""
    query = db.query(AgentAction)
    if status_filter:
        query = query.filter(AgentAction.status == status_filter)

    total = query.count()
    rows = query.order_by(AgentAction.id.desc()).offset(offset).limit(limit).all()

    claim_nos = {
        c.id: c.claim_no
        for c in db.query(Claim).filter(Claim.id.in_([r.claim_id for r in rows if r.claim_id])).all()
    } if rows else {}
    approvers = {
        u.id: u.email
        for u in db.query(User).filter(User.id.in_([r.approver_id for r in rows if r.approver_id])).all()
    } if rows else {}

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "actions": [
            {
                "id": r.id,
                "agent": r.agent,
                "tool": r.tool,
                "claim_no": claim_nos.get(r.claim_id),
                "reason": r.reason,
                "confidence": float(r.confidence) if r.confidence is not None else None,
                "proposed_amount": float(r.proposed_amount) if r.proposed_amount is not None else None,
                "required_authority": r.required_authority,
                "status": r.status,
                "guardrail_ref": r.guardrail_ref,
                "approver": approvers.get(r.approver_id),
            }
            for r in rows
        ],
    }


@router.get("/summary")
def audit_summary(
    user: User = Depends(require_roles(*STAFF_ROLES)),
    db: Session = Depends(get_db),
):
    """Counters for the audit dashboards, including the privacy boundary."""
    interactions = db.query(AiInteraction).all()

    redaction_counts: dict = {}
    blocked = 0
    latencies: List[int] = []
    for row in interactions:
        if row.blocked_reason:
            blocked += 1
        if row.latency_ms:
            latencies.append(row.latency_ms)
        try:
            for kind in json.loads(row.redactions_json or "[]"):
                redaction_counts[kind] = redaction_counts.get(kind, 0) + 1
        except (json.JSONDecodeError, TypeError):
            continue

    actions = db.query(AgentAction).all()
    by_status: dict = {}
    for a in actions:
        by_status[a.status] = by_status.get(a.status, 0) + 1

    return {
        "audit_events": db.query(AuditLog).count(),
        "ai_requests": len(interactions),
        "ai_by_module": {
            m: db.query(AiInteraction).filter(AiInteraction.module == m).count()
            for m in ("AI-A", "AI-B")
        },
        "ai_blocked": blocked,
        "redactions_by_kind": redaction_counts,
        "redacted_requests": sum(1 for r in interactions if (r.redactions_json or "[]") != "[]"),
        "avg_latency_ms": int(sum(latencies) / len(latencies)) if latencies else 0,
        "agent_actions": len(actions),
        "agent_by_status": by_status,
    }
