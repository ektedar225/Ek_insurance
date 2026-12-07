import json
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Plan, Proposal, ProposalMember, User
from app.schemas import CreateProposalRequest, UnderwriterDecisionRequest
from app.security import get_current_user, require_roles
from app.services.agent_service import log_audit
from app.services.rating_engine import calculate_plan_premium
from app.services.underwriting import evaluate_underwriting

router = APIRouter(prefix="/api/proposals", tags=["proposals"])


def _serialize_proposal(prop: Proposal, plan: Plan) -> dict:
    return {
        "id": prop.id,
        "proposal_no": prop.proposal_no,
        "plan_id": prop.plan_id,
        "plan_name": plan.name if plan else prop.plan_id,
        "insurer": plan.insurer.name if plan and plan.insurer else "",
        "sum_insured": prop.sum_insured,
        "addons": json.loads(prop.addons_json or "[]"),
        "total_payable": float(prop.total_payable),
        "status": prop.status,
        "underwriting_reason": prop.underwriting_reason,
        "underwriting_checks": json.loads(prop.underwriting_checks_json or "[]"),
        "nominee_name": prop.nominee_name,
        "nominee_relationship": prop.nominee_relationship,
        "nominee_share": prop.nominee_share,
        "address": prop.address,
        "members": [
            {
                "id": m.id,
                "name": m.name,
                "age": m.age,
                "relationship": m.relationship_type,
                "has_condition": m.has_condition,
                "condition_details": m.condition_details,
                "condition_since": m.condition_since,
                "underwriting_status": m.underwriting_status,
            }
            for m in prop.members
        ],
        "created_at": prop.created_at.isoformat(),
    }


@router.post("")
def create_proposal(
    payload: CreateProposalRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not payload.truth_declared or not payload.wording_acknowledged:
        raise HTTPException(status_code=400, detail="Both truth and policy wording declarations must be ticked.")
    plan = db.query(Plan).filter(Plan.id == payload.plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Selected plan not found.")

    member_dicts = [m.model_dump() for m in payload.members]
    uw_status, uw_reason, uw_checks = evaluate_underwriting(member_dicts, payload.sum_insured)

    # Calculate premium if within rated tiers, else compute at 20L base for reference
    rated_cover = payload.sum_insured if payload.sum_insured in (500000, 1000000, 2000000) else 2000000
    calc = calculate_plan_premium(db, plan, rated_cover, member_dicts, payload.addons)
    total_payable = calc["total_payable"] if calc else 0

    prop_no = f"PROP-2026-{db.query(Proposal).count() + 101:04d}"
    prop = Proposal(
        proposal_no=prop_no,
        quote_id=payload.quote_id,
        customer_id=user.id,
        plan_id=plan.id,
        sum_insured=payload.sum_insured,
        addons_json=json.dumps(payload.addons),
        total_payable=total_payable,
        status=uw_status,
        underwriting_reason=uw_reason,
        underwriting_checks_json=json.dumps(uw_checks),
        nominee_name=payload.nominee_name,
        nominee_relationship=payload.nominee_relationship,
        nominee_share=payload.nominee_share,
        address=payload.address,
        truth_declared=payload.truth_declared,
        wording_acknowledged=payload.wording_acknowledged,
    )
    db.add(prop)
    db.flush()

    for md in member_dicts:
        db.add(
            ProposalMember(
                proposal_id=prop.id,
                name=md["name"],
                age=md["age"],
                dob=md.get("dob"),
                relationship_type=md["relationship"],
                has_condition=md["has_condition"],
                condition_details=md.get("condition_details"),
                condition_since=md.get("condition_since"),
                underwriting_status=md.get("underwriting_status", "Accepted"),
            )
        )
    db.commit()
    db.refresh(prop)

    log_audit(db, user.id, user.email, f"PROPOSAL_{uw_status.upper()}", "Proposal", prop.proposal_no, uw_reason)
    return _serialize_proposal(prop, plan)


@router.get("")
def list_proposals(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role in ("underwriter", "admin"):
        props = db.query(Proposal).order_by(Proposal.created_at.desc()).all()
    else:
        props = db.query(Proposal).filter(Proposal.customer_id == user.id).order_by(Proposal.created_at.desc()).all()

    plans = {p.id: p for p in db.query(Plan).all()}
    return {"proposals": [_serialize_proposal(p, plans.get(p.plan_id)) for p in props]}


@router.get("/{proposal_id}")
def get_proposal(proposal_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    prop = db.query(Proposal).filter(Proposal.id == proposal_id).first()
    if not prop:
        raise HTTPException(status_code=404, detail="Proposal not found.")
    if prop.customer_id != user.id and user.role not in ("underwriter", "admin"):
        raise HTTPException(status_code=403, detail="Access denied.")
    plan = db.query(Plan).filter(Plan.id == prop.plan_id).first()
    return _serialize_proposal(prop, plan)


@router.post("/{proposal_id}/decision")
def decide_referred_proposal(
    proposal_id: int,
    payload: UnderwriterDecisionRequest,
    user: User = Depends(require_roles("underwriter", "admin")),
    db: Session = Depends(get_db),
):
    prop = db.query(Proposal).filter(Proposal.id == proposal_id).first()
    if not prop:
        raise HTTPException(status_code=404, detail="Proposal not found.")
    if payload.decision not in ("Accepted", "Declined"):
        raise HTTPException(status_code=400, detail="Decision must be Accepted or Declined.")
    prop.status = payload.decision
    prop.decided_by_id = user.id
    prop.decision_notes = payload.notes
    prop.underwriting_reason = f"{prop.underwriting_reason} | Underwriter decision ({payload.decision}): {payload.notes}"
    db.commit()
    log_audit(db, user.id, user.email, f"UNDERWRITER_{payload.decision.upper()}", "Proposal", prop.proposal_no, payload.notes)
    plan = db.query(Plan).filter(Plan.id == prop.plan_id).first()
    return _serialize_proposal(prop, plan)
