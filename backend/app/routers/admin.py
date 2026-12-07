from datetime import date, datetime
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    AgentAction,
    AuditLog,
    Claim,
    CustomerProfile,
    Plan,
    Policy,
    RatingBase,
    RatingFactor,
    User,
)
from app.schemas import CreateStaffUserRequest, UpdateRatingFactorRequest, UpdateUserRoleRequest
from app.security import encrypt_pan, hash_password, require_roles
from app.services.agent_service import _serialize_action, log_audit

router = APIRouter(prefix="/api/admin", tags=["admin-and-staff"])

VALID_ROLES = {"customer", "claims_officer", "senior_claims_manager", "underwriter", "admin"}


@router.get("/overview")
def admin_overview(
    user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    customers_count = db.query(User).filter(User.role == "customer").count()
    active_policies = db.query(Policy).filter(Policy.status == "Active").all()
    all_claims = db.query(Claim).all()
    open_claims = [c for c in all_claims if c.status != "Decided"]
    annual_premium = sum(float(p.premium_paid) for p in active_policies)

    status_counts = {
        "Intimated": sum(1 for c in all_claims if c.status == "Intimated"),
        "Documents complete": sum(1 for c in all_claims if c.status == "Documents complete"),
        "Eligibility check": sum(1 for c in all_claims if c.status == "Eligibility check"),
        "Decided": sum(1 for c in all_claims if c.status == "Decided"),
    }

    recent_logs = db.query(AuditLog).order_by(AuditLog.at.desc()).limit(10).all()

    return {
        "kpis": {
            "customers": customers_count,
            "active_policies": len(active_policies),
            "open_claims": len(open_claims),
            "total_claims": len(all_claims),
            "annual_premium": annual_premium,
        },
        "policies_by_month": [
            {"month": "Jul", "count": 1},
            {"month": "Aug", "count": 2},
            {"month": "Sep", "count": 2},
            {"month": "Oct", "count": 3},
            {"month": "Nov", "count": max(3, len(active_policies))},
            {"month": "Dec", "count": len(active_policies) + 1},
        ],
        "claims_by_status": status_counts,
        "recent_activity": [
            {
                "id": l.id,
                "activity": f"{l.action}: {l.details or l.entity_id}",
                "user": l.actor_label,
                "at": l.at.isoformat(),
            }
            for l in recent_logs
        ],
    }


@router.get("/claims-summary")
def claims_staff_summary(
    user: User = Depends(require_roles("claims_officer", "senior_claims_manager", "underwriter", "admin")),
    db: Session = Depends(get_db),
):
    all_claims = db.query(Claim).all()
    open_claims = [c for c in all_claims if c.status != "Decided"]
    pending_proposals = (
        db.query(AgentAction)
        .filter(AgentAction.status == "proposed")
        .order_by(AgentAction.created_at.desc())
        .all()
    )
    recent_agent = (
        db.query(AgentAction)
        .order_by(AgentAction.created_at.desc())
        .limit(8)
        .all()
    )

    claims_by_id = {c.id: c for c in all_claims}
    policies_by_id = {p.id: p for p in db.query(Policy).all()}
    users_by_id = {u.id: u for u in db.query(User).all()}

    pending_rows = []
    for a in pending_proposals:
        cl = claims_by_id.get(a.claim_id)
        cust = users_by_id.get(cl.customer_id) if cl else None
        amt = float(a.proposed_amount) if a.proposed_amount is not None else (float(cl.estimate) if cl else 0.0)
        within_caller_limit = True
        if user.role == "claims_officer" and amt > 100000:
            within_caller_limit = False
        pending_rows.append(
            {
                "action_id": a.id,
                "claim_id": cl.id if cl else None,
                "claim_no": cl.claim_no if cl else "—",
                "customer_name": cust.profile.full_name if cust and cust.profile else (cust.email if cust else "Customer"),
                "amount": amt,
                "status": cl.status if cl else a.status,
                "required_authority": a.required_authority,
                "within_caller_authority": within_caller_limit,
                "reason": a.reason,
            }
        )

    return {
        "kpis": {
            "open_claims": len(open_claims),
            "intimated": sum(1 for c in open_claims if c.status == "Intimated"),
            "docs_complete": sum(1 for c in open_claims if c.status == "Documents complete"),
            "eligibility_check": sum(1 for c in open_claims if c.status == "Eligibility check"),
            "decision_pending": len(pending_proposals),
            "sla_pct": 94,
        },
        "pending_approvals": pending_rows,
        "recent_agent_activity": [_serialize_action(a) for a in recent_agent],
        "authority_limit": 100000 if user.role == "claims_officer" else None,
        "active_policies_count": len(policies_by_id),
    }


@router.get("/users")
def list_users(
    user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    users = db.query(User).order_by(User.id).all()
    return {
        "users": [
            {
                "id": u.id,
                "email": u.email,
                "mobile": u.mobile,
                "role": u.role,
                "status": u.status,
                "full_name": u.profile.full_name if u.profile else u.email,
                "pan_masked": u.profile.pan_masked if u.profile else None,
                "kyc_status": u.profile.kyc_status if u.profile else None,
                "created_at": u.created_at.isoformat(),
            }
            for u in users
        ]
    }


@router.post("/users")
def create_staff_user(
    payload: CreateStaffUserRequest,
    user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    if payload.role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role. Allowed: {', '.join(sorted(VALID_ROLES))}")
    email_lower = payload.email.strip().lower()
    if db.query(User).filter(User.email == email_lower).first():
        raise HTTPException(status_code=409, detail="User with this email already exists.")
    mobile_clean = payload.mobile.strip()
    if db.query(User).filter(User.mobile == mobile_clean).first():
        mobile_clean = f"+9199{abs(hash(email_lower)) % 100000000:08d}"

    new_user = User(
        role=payload.role,
        email=email_lower,
        mobile=mobile_clean,
        password_hash=hash_password("FirebaseManaged@2026"),
        status="active",
    )
    db.add(new_user)
    db.flush()
    db.add(
        CustomerProfile(
            user_id=new_user.id,
            full_name=payload.full_name.strip(),
            dob=date(1990, 1, 1),
            pan_encrypted=encrypt_pan("STAFF0000X"),
            pan_masked="STAFF****X",
            pin_code="411001",
            city="Pune",
            kyc_status="Verified",
            otp_verified=True,
            consent_at=datetime.utcnow(),
        )
    )
    db.commit()
    log_audit(db, user.id, user.email, "STAFF_USER_CREATED", "User", email_lower, f"Role={payload.role}")
    return {"id": new_user.id, "email": new_user.email, "role": new_user.role, "status": new_user.status}


@router.patch("/users/{target_user_id}/role")
def update_user_role(
    target_user_id: int,
    payload: UpdateUserRoleRequest,
    user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    if payload.role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role. Allowed: {', '.join(sorted(VALID_ROLES))}")
    target = db.query(User).filter(User.id == target_user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    old_role = target.role
    target.role = payload.role
    if payload.status in ("active", "inactive"):
        target.status = payload.status
    db.commit()
    log_audit(db, user.id, user.email, "USER_ROLE_UPDATED", "User", target.email, f"Role {old_role} -> {target.role}; status={target.status}")
    return {"id": target.id, "email": target.email, "role": target.role, "status": target.status}


@router.get("/plans")
def admin_plans(
    user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    plans = db.query(Plan).all()
    return {
        "plans": [
            {
                "id": p.id,
                "name": p.name,
                "insurer": p.insurer.name if p.insurer else "",
                "room_rent_rule": p.room_rent_rule,
                "copay_pct": p.copay_pct,
                "ped_waiting_months": p.ped_waiting_months,
                "restoration": p.restoration,
                "maternity_cover": p.maternity_cover,
                "cashless_hospitals": p.cashless_hospitals,
                "claim_settlement_ratio": p.claim_settlement_ratio,
                "status": p.status,
                "bases": [
                    {"id": b.id, "sum_insured": b.sum_insured, "base_premium": float(b.base_premium)}
                    for b in sorted(p.rating_bases, key=lambda x: x.sum_insured)
                ],
            }
            for p in plans
        ]
    }


@router.get("/rating-config")
def get_rating_config(
    user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    factors = db.query(RatingFactor).order_by(RatingFactor.factor_type, RatingFactor.id).all()
    return {
        "factors": [
            {
                "id": f.id,
                "factor_type": f.factor_type,
                "key": f.key,
                "label": f.label,
                "value": float(f.value),
                "version": f.version,
            }
            for f in factors
        ]
    }


@router.patch("/rating-config/{factor_id}")
def update_rating_factor(
    factor_id: int,
    payload: UpdateRatingFactorRequest,
    user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    f = db.query(RatingFactor).filter(RatingFactor.id == factor_id).first()
    if not f:
        raise HTTPException(status_code=404, detail="Rating factor not found.")
    if payload.value < 0:
        raise HTTPException(status_code=400, detail="Factor value cannot be negative.")
    old_val = float(f.value)
    f.value = Decimal(str(payload.value))
    db.commit()
    log_audit(db, user.id, user.email, "RATING_FACTOR_UPDATED", "RatingFactor", f.key, f"{f.label}: {old_val} -> {payload.value}")
    return {"id": f.id, "key": f.key, "value": float(f.value)}
