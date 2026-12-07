import json
from datetime import date, datetime, timedelta
from decimal import Decimal, ROUND_HALF_UP
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Claim, Plan, Policy, User
from app.schemas import CancelPolicyRequest, EndorsePolicyRequest
from app.security import get_current_user
from app.services.agent_service import log_audit

router = APIRouter(prefix="/api/policies", tags=["policies"])

DEMO_TODAY = date(2026, 11, 25)


def _serialize_policy(pol: Policy, plan: Plan) -> dict:
    days_until_renewal = (pol.end_date - DEMO_TODAY).days
    return {
        "id": pol.id,
        "policy_no": pol.policy_no,
        "plan_id": pol.plan_id,
        "plan_name": plan.name if plan else pol.plan_id,
        "insurer": plan.insurer.name if plan and plan.insurer else "",
        "sum_insured": pol.sum_insured,
        "start_date": pol.start_date.isoformat(),
        "end_date": pol.end_date.isoformat(),
        "customer_since": pol.customer_since.isoformat(),
        "premium_paid": float(pol.premium_paid),
        "addons": json.loads(pol.addons_json or "[]"),
        "status": pol.status,
        "free_look_end": pol.free_look_end.isoformat(),
        "wording_version": pol.wording_version,
        "nominee_name": pol.nominee_name,
        "nominee_relationship": pol.nominee_relationship,
        "nominee_share": pol.nominee_share,
        "address": pol.address,
        "days_until_renewal": days_until_renewal,
        "grace_period_end": (pol.end_date + timedelta(days=30)).isoformat(),
        "refund_amount": float(pol.refund_amount) if pol.refund_amount is not None else None,
        "members": [
            {
                "id": m.id,
                "name": m.name,
                "age": m.age,
                "relationship": m.relationship_type,
                "declared_conditions": m.declared_conditions or "",
            }
            for m in pol.members
        ],
    }


@router.get("")
def list_my_policies(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    policies = db.query(Policy).filter(Policy.customer_id == user.id).order_by(Policy.created_at.desc()).all()
    plans = {p.id: p for p in db.query(Plan).all()}
    return {"policies": [_serialize_policy(pol, plans.get(pol.plan_id)) for pol in policies]}


@router.get("/{policy_id}")
def get_policy(policy_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pol = db.query(Policy).filter(Policy.id == policy_id).first()
    if not pol:
        raise HTTPException(status_code=404, detail="Policy not found.")
    if pol.customer_id != user.id and user.role not in ("claims_officer", "senior_claims_manager", "admin"):
        raise HTTPException(status_code=403, detail="Access denied. You can only view your own policies.")
    plan = db.query(Plan).filter(Plan.id == pol.plan_id).first()
    return _serialize_policy(pol, plan)


@router.post("/{policy_id}/cancel")
def cancel_within_free_look(
    policy_id: int,
    payload: CancelPolicyRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pol = db.query(Policy).filter(Policy.id == policy_id).first()
    if not pol:
        raise HTTPException(status_code=404, detail="Policy not found.")
    if pol.customer_id != user.id:
        raise HTTPException(status_code=403, detail="Access denied.")
    if pol.status == "Cancelled":
        raise HTTPException(status_code=400, detail="Policy is already cancelled.")

    ref_date = max(DEMO_TODAY, pol.start_date)
    if ref_date > pol.free_look_end:
        raise HTTPException(
            status_code=400,
            detail=f"Free-look period ended on {pol.free_look_end.isoformat()}. Standard cancellation rules apply.",
        )

    has_claim = db.query(Claim).filter(Claim.policy_id == pol.id).count() > 0
    premium = Decimal(str(pol.premium_paid))
    if has_claim:
        refund = Decimal("0")
        rule_note = "A claim has been made under this policy; no free-look refund is payable."
    else:
        days_in_force = max(1, (ref_date - pol.start_date).days + 1)
        proportionate_risk = (premium * Decimal(days_in_force) / Decimal("365")).quantize(
            Decimal("1"), rounding=ROUND_HALF_UP
        )
        refund = max(Decimal("0"), premium - proportionate_risk)
        rule_note = (
            f"Cancelled within 30-day free-look period ({days_in_force} day(s) in force). "
            f"Proportionate risk premium ₹{int(proportionate_risk):,} deducted from ₹{int(premium):,}."
        )

    pol.status = "Cancelled"
    pol.refund_amount = refund
    pol.cancelled_at = datetime.utcnow()
    db.commit()
    log_audit(db, user.id, user.email, "POLICY_CANCELLED_FREELOOK", "Policy", pol.policy_no, f"Refund ₹{int(refund):,}. {rule_note}")

    plan = db.query(Plan).filter(Plan.id == pol.plan_id).first()
    return {
        "message": rule_note,
        "refund_amount": float(refund),
        "policy": _serialize_policy(pol, plan),
    }


@router.post("/{policy_id}/endorse")
def endorse_policy(
    policy_id: int,
    payload: EndorsePolicyRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pol = db.query(Policy).filter(Policy.id == policy_id).first()
    if not pol:
        raise HTTPException(status_code=404, detail="Policy not found.")
    if pol.customer_id != user.id:
        raise HTTPException(status_code=403, detail="Access denied.")
    if payload.address:
        pol.address = payload.address.strip()
    if payload.nominee_name:
        pol.nominee_name = payload.nominee_name.strip()
    if payload.nominee_relationship:
        pol.nominee_relationship = payload.nominee_relationship.strip()
    if payload.nominee_share is not None:
        pol.nominee_share = payload.nominee_share
    db.commit()
    log_audit(db, user.id, user.email, "POLICY_ENDORSED", "Policy", pol.policy_no, "Updated nominee/address details")
    plan = db.query(Plan).filter(Plan.id == pol.plan_id).first()
    return _serialize_policy(pol, plan)


@router.post("/{policy_id}/renew")
def renew_policy(policy_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pol = db.query(Policy).filter(Policy.id == policy_id).first()
    if not pol:
        raise HTTPException(status_code=404, detail="Policy not found.")
    if pol.customer_id != user.id:
        raise HTTPException(status_code=403, detail="Access denied.")
    if pol.status == "Cancelled":
        raise HTTPException(status_code=400, detail="Cancelled policy cannot be renewed.")

    pol.start_date = pol.end_date + timedelta(days=1)
    pol.end_date = pol.start_date + timedelta(days=364)
    pol.status = "Active"
    db.commit()
    log_audit(db, user.id, user.email, "POLICY_RENEWED", "Policy", pol.policy_no, f"Renewed through {pol.end_date.isoformat()} retaining waiting period continuity.")
    plan = db.query(Plan).filter(Plan.id == pol.plan_id).first()
    return _serialize_policy(pol, plan)
