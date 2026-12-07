from typing import List, Tuple

SERIOUS_CONDITIONS = ("cancer", "heart disease", "coronary", "cardiac", "kidney disease", "renal", "hiv")


def evaluate_underwriting(members: List[dict], sum_insured: int) -> Tuple[str, str, List[dict]]:
    """
    Deterministic underwriting rules (SS-D2):
    - Adult entry age: 18 to 65
    - Child entry age: 91 days to 25 years
    - Cover above INR 20,00,000 requires medical tests -> Referred
    - Declared cancer, heart disease, kidney disease, or HIV in last 5 years -> Referred
    - Other declared conditions (e.g. hypertension) -> Accepted with standard waiting period and no loading
    Returns: (overall_status, summary_reason, checks_list)
    """
    checks = []
    declined_reasons = []
    referred_reasons = []

    eldest_adult = 0
    for m in members:
        rel = m.get("relationship", "self").lower()
        age = int(m.get("age", 0))
        age_days = m.get("age_days")
        name = m.get("name") or rel.capitalize()

        if rel in ("self", "spouse"):
            eldest_adult = max(eldest_adult, age)
            if age < 18 or age > 65:
                msg = f"{name} (age {age}) is outside adult entry age limit (18 to 65 years)."
                declined_reasons.append(msg)
                m["underwriting_status"] = "Declined"
                checks.append({"label": f"Adult entry age ({name})", "status": "Declined", "detail": msg})
                continue
        elif rel == "child":
            if age_days is not None and age_days < 91:
                msg = f"{name} ({age_days} days) is below minimum child entry age of 91 days."
                declined_reasons.append(msg)
                m["underwriting_status"] = "Declined"
                checks.append({"label": f"Child entry age ({name})", "status": "Declined", "detail": msg})
                continue
            if age > 25:
                msg = f"{name} (age {age}) exceeds child entry age limit (25 years)."
                declined_reasons.append(msg)
                m["underwriting_status"] = "Declined"
                checks.append({"label": f"Child entry age ({name})", "status": "Declined", "detail": msg})
                continue

        has_cond = bool(m.get("has_condition"))
        cond_text = (m.get("condition_details") or "").strip()
        cond_since = (m.get("condition_since") or "").strip()
        cond_lower = cond_text.lower()

        if has_cond and any(sc in cond_lower for sc in SERIOUS_CONDITIONS):
            msg = f"{name} declared {cond_text} ({cond_since or 'last 5 years'}), which requires Underwriter review."
            referred_reasons.append(msg)
            m["underwriting_status"] = "Referred"
            checks.append({"label": f"Health declaration ({name})", "status": "Referred", "detail": msg})
        elif has_cond and cond_text:
            msg = f"{cond_text} ({cond_since or 'declared'}) accepted with standard waiting period and no extra loading."
            m["underwriting_status"] = "Accepted"
            checks.append({"label": f"Health declaration ({name})", "status": "Accepted", "detail": msg})
        else:
            m["underwriting_status"] = "Accepted"
            checks.append({"label": f"Member eligibility ({name})", "status": "Accepted", "detail": f"Age {age}, no declared pre-existing conditions."})

    if sum_insured > 2000000:
        msg = f"Sum insured ₹{sum_insured:,} exceeds ₹20,00,000 threshold and requires pre-policy medical tests."
        referred_reasons.append(msg)
        checks.append({"label": "Sum insured medical threshold", "status": "Referred", "detail": msg})
    else:
        checks.append({"label": "Sum insured medical threshold", "status": "Accepted", "detail": f"Cover ₹{sum_insured:,} is within ₹20,00,000 non-medical limit."})

    if declined_reasons:
        return "Declined", " ".join(declined_reasons), checks
    if referred_reasons:
        return "Referred", " ".join(referred_reasons), checks
    return "Accepted", "All members meet entry age criteria and health declarations are accepted with standard waiting period and no extra premium.", checks
