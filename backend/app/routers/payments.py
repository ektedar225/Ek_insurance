import json
from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import KnowledgeDocument, Payment, Plan, Policy, PolicyMember, Proposal, User
from app.schemas import PaymentRequest
from app.security import get_current_user
from app.services.agent_service import log_audit

router = APIRouter(prefix="/api/payments", tags=["payments"])


def _active_wording_version(db: Session, plan_id: str, start_date: date) -> str:
    docs = (
        db.query(KnowledgeDocument)
        .filter(
            KnowledgeDocument.plan_id == plan_id,
            KnowledgeDocument.doc_type == "Policy wording",
            KnowledgeDocument.effective_date <= start_date,
        )
        .order_by(KnowledgeDocument.effective_date.desc())
        .all()
    )
    for d in docs:
        if d.superseded_on is None or d.superseded_on >= start_date:
            return d.version
    return "2026.1"


@router.post("")
def make_payment(
    payload: PaymentRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Idempotency check FIRST (SS-E3)
    existing = db.query(Payment).filter(Payment.idempotency_key == payload.idempotency_key).first()
    if existing:
        if existing.customer_id != user.id:
            raise HTTPException(status_code=403, detail="Access denied.")
        existing_policy = db.query(Policy).filter(Policy.proposal_id == existing.proposal_id).first()
        return {
            "idempotent_replay": True,
            "payment": {
                "id": existing.id,
                "payment_ref": existing.payment_ref,
                "status": existing.status,
                "amount": float(existing.amount),
                "method": existing.method,
                "failure_reason": existing.failure_reason,
            },
            "policy": {
                "id": existing_policy.id,
                "policy_no": existing_policy.policy_no,
                "start_date": existing_policy.start_date.isoformat(),
                "end_date": existing_policy.end_date.isoformat(),
                "free_look_end": existing_policy.free_look_end.isoformat(),
                "premium_paid": float(existing_policy.premium_paid),
                "wording_version": existing_policy.wording_version,
                "status": existing_policy.status,
            }
            if existing_policy
            else None,
        }

    prop = db.query(Proposal).filter(Proposal.id == payload.proposal_id).first()
    if not prop:
        raise HTTPException(status_code=404, detail="Proposal not found.")
    if prop.customer_id != user.id:
        raise HTTPException(status_code=403, detail="Access denied.")
    if prop.status != "Accepted":
        raise HTTPException(
            status_code=400,
            detail=f"Cannot proceed to payment: proposal status is '{prop.status}'. Only Accepted proposals can be paid.",
        )

    existing_policy_for_prop = db.query(Policy).filter(Policy.proposal_id == prop.id).first()
    if existing_policy_for_prop:
        raise HTTPException(status_code=409, detail="Policy has already been issued for this proposal.")

    pay_ref = f"PAY-EK-26-{db.query(Payment).count() + 5001}"

    # Sandbox payment decline simulation
    if payload.simulate_outcome == "fail":
        failed_payment = Payment(
            payment_ref=pay_ref,
            proposal_id=prop.id,
            customer_id=user.id,
            method=payload.method,
            method_detail=payload.method_detail,
            amount=prop.total_payable,
            status="Failed",
            failure_reason="Sandbox gateway rejected transaction (simulated insufficient funds / bank decline). No policy issued.",
            idempotency_key=payload.idempotency_key,
        )
        db.add(failed_payment)
        db.commit()
        log_audit(db, user.id, user.email, "PAYMENT_FAILED", "Proposal", prop.proposal_no, failed_payment.failure_reason)
        raise HTTPException(
            status_code=402,
            detail=failed_payment.failure_reason,
        )

    # Single atomic transaction: Payment + Policy issuance
    payment = Payment(
        payment_ref=pay_ref,
        proposal_id=prop.id,
        customer_id=user.id,
        method=payload.method,
        method_detail=payload.method_detail,
        amount=prop.total_payable,
        status="Succeeded",
        idempotency_key=payload.idempotency_key,
    )
    db.add(payment)

    start_dt = date(2026, 11, 26)
    end_dt = date(2027, 11, 25)
    free_look_dt = start_dt + timedelta(days=29)  # 30-day inclusive window ending 25 Dec 2026
    wording_ver = _active_wording_version(db, prop.plan_id, start_dt)

    # Check if POL-HF-26-004581 exists, else assign deterministic/unique number
    base_num = 4581 + db.query(Policy).filter(Policy.policy_no.like("POL-HF-26-%")).count()
    policy_no = f"POL-HF-26-{base_num:06d}"

    policy = Policy(
        policy_no=policy_no,
        plan_id=prop.plan_id,
        customer_id=user.id,
        proposal_id=prop.id,
        sum_insured=prop.sum_insured,
        start_date=start_dt,
        end_date=end_dt,
        customer_since=start_dt,
        premium_paid=prop.total_payable,
        addons_json=prop.addons_json,
        status="Active",
        free_look_end=free_look_dt,
        wording_version=wording_ver,
        nominee_name=prop.nominee_name,
        nominee_relationship=prop.nominee_relationship,
        nominee_share=prop.nominee_share,
        address=prop.address,
    )
    db.add(policy)
    db.flush()

    for pm in prop.members:
        cond_str = f"{pm.condition_details} ({pm.condition_since})" if pm.has_condition and pm.condition_details else ""
        db.add(
            PolicyMember(
                policy_id=policy.id,
                name=pm.name,
                age=pm.age,
                dob=pm.dob,
                relationship_type=pm.relationship_type,
                declared_conditions=cond_str,
            )
        )

    prop.status = "Issued"
    db.commit()
    db.refresh(policy)
    db.refresh(payment)

    log_audit(db, user.id, user.email, "POLICY_ISSUED", "Policy", policy.policy_no, f"Issued via {pay_ref} for ₹{int(policy.premium_paid):,}; wording {wording_ver}")

    plan = db.query(Plan).filter(Plan.id == policy.plan_id).first()
    return {
        "idempotent_replay": False,
        "payment": {
            "id": payment.id,
            "payment_ref": payment.payment_ref,
            "status": payment.status,
            "amount": float(payment.amount),
            "method": payment.method,
        },
        "policy": {
            "id": policy.id,
            "policy_no": policy.policy_no,
            "plan_id": policy.plan_id,
            "plan_name": plan.name if plan else policy.plan_id,
            "insurer": plan.insurer.name if plan and plan.insurer else "",
            "sum_insured": policy.sum_insured,
            "start_date": policy.start_date.isoformat(),
            "end_date": policy.end_date.isoformat(),
            "free_look_end": policy.free_look_end.isoformat(),
            "premium_paid": float(policy.premium_paid),
            "wording_version": policy.wording_version,
            "status": policy.status,
        },
    }
