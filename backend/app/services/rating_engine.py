from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, List, Optional
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Plan, RatingBase, RatingFactor

ADDON_CATALOG = {
    "critical_illness": {"code": "critical_illness", "label": "Critical Illness", "price": Decimal("2300")},
    "personal_accident": {"code": "personal_accident", "label": "Personal Accident", "price": Decimal("650")},
    "opd_cover": {"code": "opd_cover", "label": "OPD Cover", "price": Decimal("1400")},
}


def round_rupee(val: Decimal) -> Decimal:
    return val.quantize(Decimal("1"), rounding=ROUND_HALF_UP)


def derive_family_key(members: List[dict]) -> str:
    adults = sum(1 for m in members if m.get("relationship", "self").lower() in ("self", "spouse"))
    children = sum(1 for m in members if m.get("relationship", "").lower() == "child")
    if adults <= 0:
        adults = 1
    if adults >= 2 and children >= 2:
        return "2_adults_2_children"
    if adults >= 2 and children == 1:
        return "2_adults_1_child"
    if adults >= 2:
        return "2_adults"
    if adults == 1 and children >= 2:
        return "1_adult_2_children"
    if adults == 1 and children == 1:
        return "1_adult_1_child"
    return "1_adult"


def derive_age_band_key(eldest_age: int) -> str:
    if eldest_age <= 30:
        return "up_to_30"
    if eldest_age <= 35:
        return "31_to_35"
    if eldest_age <= 40:
        return "36_to_40"
    if eldest_age <= 45:
        return "41_to_45"
    if eldest_age <= 50:
        return "46_to_50"
    if eldest_age <= 65:
        return "51_to_65"
    return "above_65"


def get_factor_map(db: Session) -> Dict[str, Dict[str, Decimal]]:
    rows = db.query(RatingFactor).all()
    factors: Dict[str, Dict[str, Decimal]] = {"family": {}, "age_band": {}, "addon": {}, "config": {}}
    for r in rows:
        factors.setdefault(r.factor_type, {})[r.key] = Decimal(str(r.value))
    return factors


def calculate_plan_premium(
    db: Session,
    plan: Plan,
    sum_insured: int,
    members: List[dict],
    addons: Optional[List[str]] = None,
) -> Optional[dict]:
    """Single authoritative premium calculation engine using Decimal ROUND_HALF_UP."""
    if not members:
        raise ValueError("At least one member is required to calculate premium.")

    rating_base = (
        db.query(RatingBase)
        .filter(RatingBase.plan_id == plan.id, RatingBase.sum_insured == sum_insured)
        .first()
    )
    if not rating_base:
        return None

    factors = get_factor_map(db)
    family_key = derive_family_key(members)
    eldest_age = max(int(m["age"]) for m in members)
    age_band_key = derive_age_band_key(eldest_age)

    default_family_factors = {
        "1_adult": Decimal("1.00"),
        "2_adults": Decimal("1.55"),
        "2_adults_1_child": Decimal("1.65"),
        "2_adults_2_children": Decimal("1.75"),
        "1_adult_1_child": Decimal("1.25"),
        "1_adult_2_children": Decimal("1.35"),
    }
    default_age_factors = {
        "up_to_30": Decimal("1.00"),
        "31_to_35": Decimal("1.10"),
        "36_to_40": Decimal("1.25"),
        "41_to_45": Decimal("1.45"),
        "46_to_50": Decimal("1.75"),
        "51_to_65": Decimal("2.15"),
        "above_65": Decimal("2.65"),
    }

    family_factor = factors.get("family", {}).get(family_key, default_family_factors.get(family_key, Decimal("1.00")))
    age_factor = factors.get("age_band", {}).get(age_band_key, default_age_factors.get(age_band_key, Decimal("1.00")))

    base_premium = Decimal(str(rating_base.base_premium))
    unrounded_plan_premium = base_premium * family_factor * age_factor
    plan_premium = round_rupee(unrounded_plan_premium)

    settings = get_settings()
    discount_rate = factors.get("config", {}).get("online_discount_rate", Decimal(settings.online_discount_rate))
    tax_rate = factors.get("config", {}).get("tax_rate", Decimal(settings.tax_rate))

    online_discount = round_rupee(plan_premium * discount_rate)

    selected_addons = []
    addons_total = Decimal("0")
    for code in addons or []:
        if code in ADDON_CATALOG:
            addon_price = factors.get("addon", {}).get(code, ADDON_CATALOG[code]["price"])
            addon_price_int = round_rupee(addon_price)
            addons_total += addon_price_int
            selected_addons.append(
                {
                    "code": code,
                    "label": ADDON_CATALOG[code]["label"],
                    "price": int(addon_price_int),
                }
            )

    net_before_tax = plan_premium - online_discount + addons_total
    taxes = round_rupee(net_before_tax * tax_rate)
    total_payable = net_before_tax + taxes
    monthly_equivalent = round_rupee(total_payable / Decimal("12"))

    return {
        "plan_id": plan.id,
        "plan_name": plan.name,
        "insurer_name": plan.insurer.name if plan.insurer else "",
        "sum_insured": sum_insured,
        "family_key": family_key,
        "eldest_age": eldest_age,
        "age_band_key": age_band_key,
        "base_premium": int(round_rupee(base_premium)),
        "family_factor": float(family_factor),
        "age_factor": float(age_factor),
        "unrounded_plan_premium": float(unrounded_plan_premium),
        "plan_premium": int(plan_premium),
        "online_discount": int(online_discount),
        "discount_pct": int(discount_rate * 100),
        "addons": selected_addons,
        "addons_total": int(addons_total),
        "taxes": int(taxes),
        "tax_pct": int(tax_rate * 100),
        "total_payable": int(total_payable),
        "monthly_equivalent": int(monthly_equivalent),
    }
