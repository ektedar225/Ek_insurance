import json
from datetime import date, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Plan, Quote, User
from app.schemas import QuotePreviewRequest, SaveQuoteRequest
from app.security import get_current_user, get_optional_user
from app.services.rating_engine import ADDON_CATALOG, calculate_plan_premium

router = APIRouter(prefix="/api", tags=["plans-and-quotes"])


def _parse_members_query(members_str: Optional[str]) -> List[dict]:
    if not members_str:
        return [
            {"relationship": "self", "age": 35},
            {"relationship": "spouse", "age": 33},
            {"relationship": "child", "age": 6},
        ]
    # Accepts e.g. "35,33,6" or "self:35,spouse:33,child:6"
    parts = [p.strip() for p in members_str.split(",") if p.strip()]
    parsed = []
    for idx, p in enumerate(parts):
        if ":" in p:
            rel, age_s = p.split(":", 1)
            parsed.append({"relationship": rel.strip().lower(), "age": int(age_s)})
        else:
            age = int(p)
            rel = "self" if idx == 0 else ("spouse" if idx == 1 and age >= 18 else "child")
            parsed.append({"relationship": rel, "age": age})
    return parsed


def _serialize_plan(plan: Plan, pricing: Optional[dict] = None) -> dict:
    return {
        "id": plan.id,
        "name": plan.name,
        "insurer": plan.insurer.name if plan.insurer else "",
        "product_line": plan.product_line,
        "room_rent_rule": plan.room_rent_rule,
        "copay_pct": plan.copay_pct,
        "ped_waiting_months": plan.ped_waiting_months,
        "initial_waiting_days": plan.initial_waiting_days,
        "restoration": plan.restoration,
        "maternity_cover": plan.maternity_cover,
        "maternity_included": plan.maternity_included,
        "cashless_hospitals": plan.cashless_hospitals,
        "claim_settlement_ratio": plan.claim_settlement_ratio,
        "is_popular": plan.is_popular,
        "highlights": plan.highlights,
        "pricing": pricing,
    }


@router.get("/plans")
def list_plans(
    members: Optional[str] = Query(default=None),
    cover: int = Query(default=1000000),
    pin: str = Query(default="411013"),
    no_copay: bool = Query(default=False),
    maternity: bool = Query(default=False),
    max_wait_years: Optional[int] = Query(default=None),
    sort_by: str = Query(default="recommended"),  # recommended, premium_asc, wait_asc
    db: Session = Depends(get_db),
):
    member_list = _parse_members_query(members)
    plans = db.query(Plan).filter(Plan.product_line == "health", Plan.status == "active").all()

    results = []
    for plan in plans:
        if no_copay and plan.copay_pct > 0:
            continue
        if maternity and not plan.maternity_included:
            continue
        if max_wait_years is not None and (plan.ped_waiting_months / 12) > max_wait_years:
            continue

        pricing = calculate_plan_premium(db, plan, cover, member_list, addons=[])
        if pricing is None:
            continue
        results.append(_serialize_plan(plan, pricing))

    if sort_by == "premium_asc":
        results.sort(key=lambda x: x["pricing"]["plan_premium"])
    elif sort_by == "wait_asc":
        results.sort(key=lambda x: (x["ped_waiting_months"], x["pricing"]["plan_premium"]))
    else:
        results.sort(key=lambda x: x["pricing"]["plan_premium"])

    return {
        "cover": cover,
        "pin_code": pin,
        "members": member_list,
        "addons_catalog": [
            {"code": k, "label": v["label"], "price": int(v["price"])}
            for k, v in ADDON_CATALOG.items()
        ],
        "plans": results,
    }


@router.get("/plans/compare")
def compare_plans(
    ids: str = Query(..., description="Comma-separated plan IDs, up to 3"),
    members: Optional[str] = Query(default=None),
    cover: int = Query(default=1000000),
    db: Session = Depends(get_db),
):
    plan_ids = [i.strip() for i in ids.split(",") if i.strip()][:3]
    member_list = _parse_members_query(members)
    plans = db.query(Plan).filter(Plan.id.in_(plan_ids)).all()
    by_id = {p.id: p for p in plans}
    out = []
    for pid in plan_ids:
        p = by_id.get(pid)
        if p:
            pricing = calculate_plan_premium(db, p, cover, member_list, addons=[])
            out.append(_serialize_plan(p, pricing))
    return {"cover": cover, "members": member_list, "plans": out}


@router.post("/quotes/preview")
def preview_quote(payload: QuotePreviewRequest, db: Session = Depends(get_db)):
    plan = db.query(Plan).filter(Plan.id == payload.plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found.")
    member_dicts = [m.model_dump() for m in payload.members]
    calc = calculate_plan_premium(db, plan, payload.sum_insured, member_dicts, payload.addons)
    if not calc:
        raise HTTPException(status_code=400, detail=f"{plan.name} is not offered at cover amount ₹{payload.sum_insured:,}.")
    return calc


@router.post("/quotes")
def save_quote(
    payload: SaveQuoteRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    plan = db.query(Plan).filter(Plan.id == payload.plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found.")
    member_dicts = [m.model_dump(mode="json") for m in payload.members]
    calc = calculate_plan_premium(db, plan, payload.sum_insured, member_dicts, payload.addons)
    if not calc:
        raise HTTPException(status_code=400, detail=f"{plan.name} is not offered at ₹{payload.sum_insured:,}.")

    count = db.query(Quote).count() + 1125
    cover_l = payload.sum_insured // 100000
    prefix = "".join(w[0] for w in plan.name.split()).upper()
    quote_ref = f"{prefix}-{cover_l}L-2026-{count}"
    valid_till = date.today() + timedelta(days=7)

    q = Quote(
        quote_ref=quote_ref,
        customer_id=user.id,
        plan_id=plan.id,
        sum_insured=payload.sum_insured,
        members_json=json.dumps(member_dicts),
        addons_json=json.dumps(payload.addons),
        pin_code=payload.pin_code,
        base_premium=calc["base_premium"],
        family_factor=calc["family_factor"],
        age_factor=calc["age_factor"],
        plan_premium=calc["plan_premium"],
        online_discount=calc["online_discount"],
        addons_total=calc["addons_total"],
        taxes=calc["taxes"],
        total_payable=calc["total_payable"],
        valid_till=valid_till,
    )
    db.add(q)
    db.commit()
    db.refresh(q)
    return {**calc, "quote_id": q.id, "quote_ref": q.quote_ref, "valid_till": q.valid_till.isoformat()}
