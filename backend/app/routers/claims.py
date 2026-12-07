from datetime import date, datetime
from decimal import Decimal
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Claim, ClaimDocument, Plan, Policy, PolicyMember, User
from app.schemas import ClaimDecisionRequest, CreateClaimRequest
from app.security import get_current_user, require_roles
from app.services.agent_service import log_audit

router = APIRouter(prefix="/api/claims", tags=["claims"])


def _fmt_date(val) -> Optional[str]:
    if not val:
        return None
    if hasattr(val, "hour"):
        return val.date().isoformat()
    return val.isoformat()


def _serialize_claim(cl: Claim, policy: Policy, plan: Optional[Plan], member: Optional[PolicyMember]) -> dict:
    tracker = [
        {"step": "Intimated", "status": "completed", "date": _fmt_date(cl.intimated_at)},
        {
            "step": "Documents complete",
            "status": "completed" if cl.docs_completed_at else "pending",
            "date": _fmt_date(cl.docs_completed_at),
        },
        {
            "step": "Eligibility check",
            "status": "completed" if cl.status == "Decided" else ("in_progress" if cl.eligibility_checked_at else "pending"),
            "date": _fmt_date(cl.eligibility_checked_at),
        },
        {
            "step": "Decision",
            "status": "completed" if cl.status == "Decided" else "pending",
            "date": _fmt_date(cl.decided_at),
        },
    ]
    return {
        "id": cl.id,
        "claim_no": cl.claim_no,
        "policy_id": cl.policy_id,
        "policy_no": policy.policy_no if policy else "",
        "plan_name": plan.name if plan else "",
        "wording_version": policy.wording_version if policy else "",
        "member_id": cl.member_id,
        "member_name": member.name if member else "",
        "hospital": cl.hospital,
        "admission_date": cl.admission_date.isoformat(),
        "estimate": float(cl.estimate),
        "consumables_amount": float(cl.consumables_amount),
        "procedure_name": cl.procedure_name,
        "mode": cl.mode,
        "status": cl.status,
        "decision": cl.decision,
        "approved_amount": float(cl.approved_amount) if cl.approved_amount is not None else None,
        "decision_notes": cl.decision_notes,
        "eligibility_notes": cl.eligibility_notes,
        "intimated_at": cl.intimated_at.isoformat(),
        "tracker": tracker,
        "documents": [
            {
                "id": d.id,
                "doc_type": d.doc_type,
                "file_name": d.file_name,
                "status": d.status,
                "uploaded_at": d.uploaded_at.isoformat() if d.uploaded_at else None,
            }
            for d in cl.documents
        ],
    }


@router.get("")
def list_claims(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role in ("claims_officer", "senior_claims_manager", "admin"):
        claims = db.query(Claim).order_by(Claim.created_at.desc()).all()
    else:
        claims = db.query(Claim).filter(Claim.customer_id == user.id).order_by(Claim.created_at.desc()).all()

    policies = {p.id: p for p in db.query(Policy).all()}
    plans = {p.id: p for p in db.query(Plan).all()}
    members = {m.id: m for m in db.query(PolicyMember).all()}
    return {
        "claims": [
            _serialize_claim(
                c,
                policies.get(c.policy_id),
                plans.get(policies[c.policy_id].plan_id) if c.policy_id in policies else None,
                members.get(c.member_id),
            )
            for c in claims
        ]
    }


@router.post("")
def raise_claim(
    payload: CreateClaimRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pol = db.query(Policy).filter(Policy.id == payload.policy_id).first()
    if not pol:
        raise HTTPException(status_code=404, detail="Policy not found.")
    if pol.customer_id != user.id:
        raise HTTPException(status_code=403, detail="Access denied.")
    if pol.status != "Active":
        raise HTTPException(status_code=400, detail="Claims can only be raised on an Active policy.")

    member = db.query(PolicyMember).filter(PolicyMember.id == payload.member_id, PolicyMember.policy_id == pol.id).first()
    if not member:
        raise HTTPException(status_code=404, detail="Insured member not found on this policy.")

    if payload.estimate <= 0 or payload.estimate > pol.sum_insured:
        raise HTTPException(status_code=400, detail=f"Claim estimate must be between ₹1 and sum insured ₹{pol.sum_insured:,}.")

    next_num = 393 + db.query(Claim).count()
    claim_no = f"CL-26-{next_num:04d}"
    cl = Claim(
        claim_no=claim_no,
        policy_id=pol.id,
        customer_id=user.id,
        member_id=member.id,
        hospital=payload.hospital.strip(),
        admission_date=payload.admission_date,
        estimate=Decimal(str(payload.estimate)),
        consumables_amount=Decimal(str(payload.consumables_amount)),
        procedure_name=payload.procedure_name,
        mode=payload.mode,
        status="Intimated",
        intimated_at=date(2026, 11, 25),
    )
    db.add(cl)
    db.flush()

    doc_types = [
        ("ID card", "Pending"),
        ("Doctor's advice", "Pending"),
        ("Cost estimate", "Pending"),
        ("Discharge summary", "Due after discharge" if payload.mode == "cashless" else "Pending"),
    ]
    for dtype, dstat in doc_types:
        db.add(ClaimDocument(claim_id=cl.id, doc_type=dtype, status=dstat))

    db.commit()
    db.refresh(cl)
    log_audit(db, user.id, user.email, "CLAIM_RAISED", "Claim", cl.claim_no, f"{cl.mode} claim at {cl.hospital} for ₹{int(cl.estimate):,}")
    plan = db.query(Plan).filter(Plan.id == pol.plan_id).first()
    return _serialize_claim(cl, pol, plan, member)


@router.get("/{claim_id}")
def get_claim(claim_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cl = db.query(Claim).filter(Claim.id == claim_id).first()
    if not cl:
        raise HTTPException(status_code=404, detail="Claim not found.")
    if cl.customer_id != user.id and user.role not in ("claims_officer", "senior_claims_manager", "admin"):
        raise HTTPException(status_code=403, detail="Access denied. You can only view your own claims.")
    pol = db.query(Policy).filter(Policy.id == cl.policy_id).first()
    plan = db.query(Plan).filter(Plan.id == pol.plan_id).first() if pol else None
    member = db.query(PolicyMember).filter(PolicyMember.id == cl.member_id).first()
    return _serialize_claim(cl, pol, plan, member)


@router.post("/{claim_id}/documents")
def upload_claim_document(
    claim_id: int,
    doc_type: str = Form(...),
    file_name: Optional[str] = Form(default=None),
    file: Optional[UploadFile] = File(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cl = db.query(Claim).filter(Claim.id == claim_id).first()
    if not cl:
        raise HTTPException(status_code=404, detail="Claim not found.")
    if cl.customer_id != user.id:
        raise HTTPException(status_code=403, detail="Access denied.")

    doc_row = (
        db.query(ClaimDocument)
        .filter(ClaimDocument.claim_id == cl.id, ClaimDocument.doc_type == doc_type)
        .first()
    )
    resolved_name = (file.filename if file else None) or file_name or f"{doc_type.lower().replace(' ', '_')}.pdf"
    if doc_row:
        doc_row.file_name = resolved_name
        doc_row.status = "Received"
        doc_row.uploaded_at = datetime.utcnow()
    else:
        db.add(ClaimDocument(claim_id=cl.id, doc_type=doc_type, file_name=resolved_name, status="Received", uploaded_at=datetime.utcnow()))

    db.flush()
    required_types = {"ID card", "Doctor's advice", "Cost estimate"}
    received = {d.doc_type for d in cl.documents if d.status == "Received"}
    if required_types.issubset(received) and cl.status == "Intimated":
        cl.status = "Documents complete"
        cl.docs_completed_at = date(2026, 11, 25)

    db.commit()
    db.refresh(cl)
    pol = db.query(Policy).filter(Policy.id == cl.policy_id).first()
    plan = db.query(Plan).filter(Plan.id == pol.plan_id).first() if pol else None
    member = db.query(PolicyMember).filter(PolicyMember.id == cl.member_id).first()
    return _serialize_claim(cl, pol, plan, member)


@router.post("/{claim_id}/decision")
def decide_claim(
    claim_id: int,
    payload: ClaimDecisionRequest,
    user: User = Depends(require_roles("claims_officer", "senior_claims_manager", "admin")),
    db: Session = Depends(get_db),
):
    cl = db.query(Claim).filter(Claim.id == claim_id).first()
    if not cl:
        raise HTTPException(status_code=404, detail="Claim not found.")

    payable = Decimal(str(payload.approved_amount if payload.approved_amount is not None else (cl.estimate - cl.consumables_amount)))
    # Authority limit enforced in code (SS-G5 / Guardrail G4)
    if user.role == "claims_officer" and payable > Decimal("100000") and payload.decision == "Approved":
        raise HTTPException(
            status_code=403,
            detail="Authority limit exceeded: a Claims Officer can only approve claims up to ₹1,00,000. Escalate to Senior Claims Manager.",
        )

    cl.status = "Decided"
    cl.decision = payload.decision
    cl.approved_amount = payable if payload.decision == "Approved" else Decimal("0")
    cl.decision_notes = payload.notes
    cl.decided_by_id = user.id
    cl.decided_at = datetime.utcnow()
    db.commit()
    log_audit(db, user.id, user.email, f"CLAIM_{payload.decision.upper().replace(' ', '_')}", "Claim", cl.claim_no, f"Approved ₹{int(cl.approved_amount or 0):,}. {payload.notes}")

    pol = db.query(Policy).filter(Policy.id == cl.policy_id).first()
    plan = db.query(Plan).filter(Plan.id == pol.plan_id).first() if pol else None
    member = db.query(PolicyMember).filter(PolicyMember.id == cl.member_id).first()
    return _serialize_claim(cl, pol, plan, member)
