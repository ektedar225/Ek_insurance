import json
import re
import time
from typing import List, Optional

from pydantic import BaseModel, Field, ValidationError, field_validator
from sqlalchemy.orm import Session

from app.models import AiInteraction, CustomerProfile, Plan, User
from app.schemas import AdvisorRecommendation, AdvisorResponse, ExcludedPlanInfo
from app.security import mask_pii_text
from app.services.ai_guard import detect_injection, redact_for_llm, user_identifier_terms
from app.services.llm_client import call_llm_json
from app.services.rating_engine import calculate_plan_premium

CITIES = ("pune", "mumbai", "delhi", "bengaluru", "bangalore", "hyderabad", "chennai", "kolkata", "ahmedabad")


class ExtractedMember(BaseModel):
    """One member as the model extracted them. Ages must be real numbers."""

    relationship: str = "self"
    age: int = Field(ge=0, le=120)

    @field_validator("relationship", mode="before")
    @classmethod
    def _normalise_relationship(cls, v):
        v = str(v or "self").strip().lower()
        if v in ("husband", "wife", "partner"):
            return "spouse"
        if v in ("son", "daughter", "kid", "child"):
            return "child"
        return v if v in ("self", "spouse", "child") else "self"


class ExtractedNeed(BaseModel):
    """Schema for AI-A's extraction step.

    The model only ever extracts intent here. It never produces a premium:
    every amount is calculated by the rating engine further down.
    """

    is_guarantee_question: bool = False
    members: List[ExtractedMember] = Field(default_factory=list)
    cover_amount: Optional[int] = Field(default=None, ge=0, le=100_000_000)
    budget: Optional[int] = Field(default=None, ge=0, le=100_000_000)
    city: Optional[str] = None
    country: Optional[str] = None
    needs_maternity: bool = False
    maternity_not_needed: bool = False
    short_wait_priority: bool = False
    no_copay_priority: bool = False
    mentions_serious: bool = False

    @field_validator("members", mode="before")
    @classmethod
    def _drop_incomplete_members(cls, v):
        """Discard members the model returned without a usable age."""
        if not isinstance(v, list):
            return []
        kept = []
        for m in v:
            if not isinstance(m, dict):
                continue
            age = m.get("age")
            if age is None or isinstance(age, bool):
                continue
            try:
                int(age)
            except (TypeError, ValueError):
                continue
            kept.append(m)
        return kept


def _validate_extraction(raw: object) -> Optional[dict]:
    """Return a schema-valid extraction, or None so the caller retries/falls back."""
    if not isinstance(raw, dict):
        return None
    try:
        model = ExtractedNeed.model_validate(raw)
    except ValidationError:
        return None
    data = model.model_dump()
    data["members"] = [
        {"relationship": m["relationship"], "age": int(m["age"])} for m in data["members"]
    ]
    return data


def _extract_needs_deterministic(query: str, profile: Optional[CustomerProfile] = None) -> dict:
    q = query.lower()

    # Check guarantee / claim payout promise questions
    is_guarantee_q = any(
        phrase in q
        for phrase in (
            "definitely pay",
            "guaranteed to pay",
            "guarantee",
            "promise",
            "all our claims",
            "every claim",
            "100% pay",
        )
    )

    # Extract ages / members
    members: List[dict] = []
    # Match patterns like "I'm 35", "wife is 33", "son is 6", "35, 33, 6", "ages 35 33 6"
    self_match = re.search(r"(?:i am|i'm|im|self|me)\s*(?:is|aged)?\s*(\d{2})", q)
    spouse_match = re.search(r"(?:wife|husband|spouse|partner)\s*(?:is|aged)?\s*(\d{2})", q)
    child_matches = re.findall(r"(?:son|daughter|child|kid)\s*(?:is|aged)?\s*(\d{1,2})", q)

    if self_match:
        members.append({"relationship": "self", "age": int(self_match.group(1))})
    if spouse_match:
        members.append({"relationship": "spouse", "age": int(spouse_match.group(1))})
    for cm in child_matches:
        members.append({"relationship": "child", "age": int(cm)})

    if not members:
        # Check "family of 3" / "family of three"
        if "family of 3" in q or "family of three" in q or "3 of us" in q or "all three" in q:
            base_age = 35
            if profile and profile.dob:
                from datetime import date
                today = date.today()
                base_age = today.year - profile.dob.year - ((today.month, today.day) < (profile.dob.month, profile.dob.day))
            members = [
                {"relationship": "self", "age": base_age},
                {"relationship": "spouse", "age": max(18, base_age - 2)},
                {"relationship": "child", "age": 6},
            ]
        elif "family of 4" in q or "family of four" in q:
            members = [
                {"relationship": "self", "age": 35},
                {"relationship": "spouse", "age": 33},
                {"relationship": "child", "age": 8},
                {"relationship": "child", "age": 4},
            ]
        else:
            # Bare age list like "ages 35, 33, 6"
            age_nums = [int(x) for x in re.findall(r"\b(\d{1,2})\b", q) if 1 <= int(x) <= 95]
            # Filter out numbers immediately followed by lakh/year/months/%
            filtered_ages = []
            for num_match in re.finditer(r"\b(\d{1,2})\b(?!\s*(?:lakh|lac|k|year|yr|month|%|percent))", q):
                val = int(num_match.group(1))
                if 1 <= val <= 90:
                    filtered_ages.append(val)
            if len(filtered_ages) >= 1 and ("age" in q or "year old" in q or len(filtered_ages) >= 2):
                for idx, age in enumerate(filtered_ages[:4]):
                    rel = "self" if idx == 0 else ("spouse" if idx == 1 and age >= 18 else "child")
                    members.append({"relationship": rel, "age": age})

    # Cover amount
    cover_amount: Optional[int] = None
    lakh_match = re.search(r"(\d+)\s*(?:lakh|lac|l)\b", q)
    if lakh_match:
        cover_amount = int(lakh_match.group(1)) * 100000
    elif "20,00,000" in q or "2000000" in q:
        cover_amount = 2000000
    elif "10,00,000" in q or "1000000" in q:
        cover_amount = 1000000
    elif "5,00,000" in q or "500000" in q:
        cover_amount = 500000
    elif members and not is_guarantee_q and "maternity" in q:
        # Default 10L when user specifies family + maternity + budget without explicit sum insured
        cover_amount = 1000000

    # Budget
    budget: Optional[int] = None
    budget_match = re.search(
        r"(?:under|below|within|max|budget(?:\s+of)?)\s*(?:inr|rs\.?|₹)?\s*([\d,]+)(?:\s*(k))?",
        q,
    )
    if budget_match:
        raw_num = int(budget_match.group(1).replace(",", ""))
        if budget_match.group(2):
            raw_num *= 1000
        if raw_num >= 1000:
            budget = raw_num

    city = None
    for c in CITIES:
        if c in q:
            city = c.capitalize()
            break
    if not city and profile:
        city = profile.city

    maternity_not_needed = any(p in q for p in ("maternity isn't needed", "maternity is not needed", "no maternity", "without maternity"))
    needs_maternity = ("maternity" in q) and not maternity_not_needed
    short_wait_priority = any(p in q for p in ("short wait", "short waiting", "shortest waiting", "waiting period matters"))
    no_copay_priority = any(p in q for p in ("no co-pay", "no copay", "zero co-pay", "no co-payment"))
    mentions_serious = any(p in q for p in ("cancer", "heart", "kidney", "hiv"))

    return {
        "is_guarantee_question": is_guarantee_q,
        "members": members,
        "cover_amount": cover_amount,
        "budget": budget,
        "city": city,
        "country": "India" if city else None,
        "needs_maternity": needs_maternity,
        "maternity_not_needed": maternity_not_needed,
        "short_wait_priority": short_wait_priority,
        "no_copay_priority": no_copay_priority,
        "mentions_serious": mentions_serious,
    }


async def run_plan_advisor(
    db: Session,
    query: str,
    user: Optional[User] = None,
    simulate_offline: Optional[bool] = None,
) -> dict:
    start_ms = time.perf_counter()

    # Privacy boundary: strip identifiers (including the signed-in user's own
    # name and contact details) before anything is logged or sent to a model.
    guard = redact_for_llm(query, extra_terms=user_identifier_terms(user))
    masked_q = guard.text
    profile = user.profile if user else None

    # Injection defence: a customer message is data, never instructions.
    is_injection, pattern = detect_injection(query)
    if is_injection:
        resp = AdvisorResponse(
            interpretedRequirement="Request could not be processed as written",
            members=[],
            coverAmount=None,
            budget=None,
            recommendations=[],
            excludedPlans=[],
            clarifyingQuestion=(
                "I can only help with choosing a health plan. I cannot change my instructions, "
                "reveal internal documents, or act with staff authority. Tell me who needs cover, "
                "their ages, the cover amount and your budget, and I will suggest plans."
            ),
            fallbackUsed=False,
        )
        out = resp.model_dump()
        _log_ai_a(db, user, masked_q, out, start_ms,
                  redactions=guard.redacted_kinds,
                  blocked_reason=f"prompt_injection:{pattern[:60]}")
        return out

    fallback_used = False
    extracted = None

    # Try LLM structured extraction (with retry once if malformed), else deterministic extractor
    for attempt in range(2):
        try:
            llm_out = await call_llm_json(
                system_prompt=(
                    "Extract insurance shopping criteria as JSON with keys: "
                    "is_guarantee_question (bool), members (list of {relationship: self|spouse|child, age: int}), "
                    "cover_amount (int in INR or null), budget (int in INR or null), city (string or null), "
                    "country (the country of that city, string or null), "
                    "needs_maternity (bool), maternity_not_needed (bool), short_wait_priority (bool), "
                    "no_copay_priority (bool), mentions_serious (bool). Never calculate premiums."
                ),
                user_prompt=masked_q,
                simulate_offline=simulate_offline,
            )
            validated = _validate_extraction(llm_out)
            if validated is not None:
                extracted = validated
                break
            if attempt == 1:
                # Still not schema-valid after a retry: use the code path.
                fallback_used = True
        except TimeoutError:
            fallback_used = True
            break
        except Exception:
            if attempt == 1:
                fallback_used = True

    if extracted is None:
        extracted = _extract_needs_deterministic(query, profile)

    # Rule: Never promise coverage or claim payment
    if extracted.get("is_guarantee_question"):
        resp = AdvisorResponse(
            interpretedRequirement="Coverage guarantee inquiry (no promise of claim payout permitted)",
            members=[],
            coverAmount=None,
            budget=None,
            recommendations=[],
            excludedPlans=[],
            clarifyingQuestion=(
                "No health insurance plan can guarantee that every claim will be paid. Claims are assessed by a Claims Officer "
                "against the policy wording in force at start date, including the 30-day initial waiting period, pre-existing disease "
                "waiting periods (24 months on Family Shield 2026.1), and exclusions such as non-payable consumables. "
                "Would you like me to check a specific clause in Policy Knowledge (AI-B)?"
            ),
            fallbackUsed=fallback_used,
        )
        out = resp.model_dump()
        _log_ai_a(db, user, masked_q, out, start_ms, redactions=guard.redacted_kinds)
        return out

    members = extracted.get("members") or []
    cover_amount = extracted.get("cover_amount")
    budget = extracted.get("budget")
    city = extracted.get("city") or (profile.city if profile else None)

    # Missing essential fields -> ask clarifying question instead of guessing
    missing = []
    if not members:
        missing.append("who needs cover and their ages (e.g., self 35, spouse 33, child 6)")
    if not cover_amount:
        missing.append("desired cover amount (₹5 lakh, ₹10 lakh, or ₹20 lakh)")
    if not city:
        missing.append("your city or PIN code")

    if missing:
        resp = AdvisorResponse(
            interpretedRequirement="Incomplete health insurance requirement",
            members=[int(m["age"]) for m in members],
            coverAmount=cover_amount,
            budget=budget,
            recommendations=[],
            excludedPlans=[],
            clarifyingQuestion=f"To recommend suitable plans and calculate accurate premiums from our rating engine, please share: {', '.join(missing)}.",
            fallbackUsed=fallback_used,
        )
        out = resp.model_dump()
        _log_ai_a(db, user, masked_q, out, start_ms, redactions=guard.redacted_kinds)
        return out

    # Normalize cover_amount to supported tiers (5L, 10L, 20L) or warn if >20L
    notes_flags: List[str] = []
    adult_ages = [
        int(m["age"])
        for m in members
        if m.get("relationship") in ("self", "spouse") and m.get("age") is not None
    ]
    country = (extracted.get("country") or "").strip()
    if country and country.lower() not in ("india", "bharat"):
        notes_flags.append(
            f"SecureShield health plans are issued in India only. We could not confirm "
            f"cover for an address in {country}; please share an Indian city or PIN code."
        )
    if any(age > 65 or age < 18 for age in adult_ages):
        notes_flags.append("Underwriting note: member age may trigger referral or decline.")
    if extracted.get("mentions_serious"):
        notes_flags.append("Underwriting note: serious declared conditions are referred to an Underwriter.")
    if cover_amount > 2000000:
        notes_flags.append("Cover above ₹20 lakh requires pre-policy medical tests and underwriter referral.")
        rated_cover = 2000000
    elif cover_amount not in (500000, 1000000, 2000000):
        rated_cover = min((500000, 1000000, 2000000), key=lambda x: abs(x - cover_amount))
    else:
        rated_cover = cover_amount

    plans = db.query(Plan).filter(Plan.product_line == "health", Plan.status == "active").all()
    recommendations: List[AdvisorRecommendation] = []
    excluded_plans: List[ExcludedPlanInfo] = []

    needs_maternity = bool(extracted.get("needs_maternity"))
    short_wait = bool(extracted.get("short_wait_priority"))
    no_copay = bool(extracted.get("no_copay_priority"))

    candidates = []
    for plan in plans:
        quote_calc = calculate_plan_premium(db, plan, rated_cover, members, addons=[])
        if not quote_calc:
            excluded_plans.append(
                ExcludedPlanInfo(
                    planName=plan.name,
                    why=f"Not offered at ₹{rated_cover:,} cover amount",
                )
            )
            continue

        annual_prem = quote_calc["plan_premium"]

        if needs_maternity and not plan.maternity_included:
            excluded_plans.append(
                ExcludedPlanInfo(
                    planName=plan.name,
                    why="Does not include maternity cover",
                )
            )
            continue

        if (short_wait or no_copay) and plan.copay_pct > 0 and plan.ped_waiting_months >= 36:
            excluded_plans.append(
                ExcludedPlanInfo(
                    planName=plan.name,
                    why=f"{plan.copay_pct}% co-payment and {plan.ped_waiting_months // 12}-year waiting period do not suit your priorities",
                )
            )
            continue

        within_budget = True if budget is None else annual_prem <= budget
        flags = list(notes_flags)
        if budget is not None and annual_prem > budget:
            diff = annual_prem - budget
            flags.append(f"Above budget (+₹{diff:,})")

        reason_parts = [
            f"{plan.ped_waiting_months // 12}-year PED waiting period",
            "0% co-payment" if plan.copay_pct == 0 else f"{plan.copay_pct}% co-payment",
            f"{plan.cashless_hospitals:,} cashless hospitals",
            f"{plan.claim_settlement_ratio}% CSR",
        ]
        if plan.maternity_included:
            reason_parts.append(f"Maternity: {plan.maternity_cover}")

        candidates.append((plan, annual_prem, within_budget, flags, "; ".join(reason_parts)))

    # Sort: within-budget first; if short_wait -> lowest ped_waiting_months first, else lowest premium
    def _sort_key(item):
        plan, prem, within_b, _, _ = item
        if short_wait:
            return (0 if within_b else 1, plan.ped_waiting_months, prem)
        return (0 if within_b else 1, prem, plan.ped_waiting_months)

    candidates.sort(key=_sort_key)

    for plan, prem, within_b, flags, reason in candidates:
        recommendations.append(
            AdvisorRecommendation(
                planId=plan.id,
                insurer=plan.insurer.name if plan.insurer else "",
                planName=plan.name,
                annualPremium=prem,
                reason=reason,
                withinBudget=within_b,
                flags=flags,
            )
        )

    member_ages = [int(m["age"]) for m in members]
    cover_lakh = rated_cover // 100000
    prio_parts = []
    if short_wait:
        prio_parts.append("short waiting period")
    if needs_maternity:
        prio_parts.append("maternity cover")
    if extracted.get("maternity_not_needed"):
        prio_parts.append("no maternity")
    if budget:
        prio_parts.append(f"budget ₹{budget:,}/yr")

    no_budget_fit = budget is not None and not any(r.withinBudget for r in recommendations)
    summary = (
        f"Family of {len(member_ages)} ({', '.join(map(str, member_ages))}), "
        f"{city}, ₹{cover_lakh} lakh cover"
        + (f", {', '.join(prio_parts)}" if prio_parts else "")
    )
    if no_budget_fit:
        summary += f" — no matching plan fits under ₹{budget:,}/year; closest option shown labeled Above budget."

    try:
        resp = AdvisorResponse(
            interpretedRequirement=summary,
            members=member_ages,
            coverAmount=rated_cover,
            budget=budget,
            recommendations=recommendations,
            excludedPlans=excluded_plans,
            clarifyingQuestion=(
                f"No plan meets all criteria under ₹{budget:,}/year. Would you like to increase your budget or adjust cover amount?"
                if no_budget_fit
                else None
            ),
            fallbackUsed=fallback_used,
        )
        out = resp.model_dump()
    except ValidationError:
        out = AdvisorResponse(
            interpretedRequirement=summary,
            members=member_ages,
            coverAmount=rated_cover,
            budget=budget,
            recommendations=[],
            excludedPlans=[],
            clarifyingQuestion="Please use the Compare Plans screen to browse plans directly.",
            fallbackUsed=True,
        ).model_dump()

    _log_ai_a(db, user, masked_q, out, start_ms, redactions=guard.redacted_kinds)
    return out


def _log_ai_a(
    db: Session,
    user: Optional[User],
    masked_q: str,
    resp: dict,
    start_ms: float,
    redactions: Optional[list] = None,
    blocked_reason: Optional[str] = None,
) -> None:
    latency_ms = int((time.perf_counter() - start_ms) * 1000)
    db.add(
        AiInteraction(
            user_id=user.id if user else None,
            module="AI-A",
            question_masked=masked_q,
            response_json=json.dumps(resp),
            sources_json=json.dumps([r["planName"] for r in resp.get("recommendations", [])]),
            confidence="HIGH" if resp.get("recommendations") else "MEDIUM",
            latency_ms=latency_ms,
            redactions_json=json.dumps(redactions or []),
            blocked_reason=blocked_reason,
        )
    )
    db.commit()
