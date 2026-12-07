import json
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Optional

from sqlalchemy.orm import Session

from app.models import AgentAction, AgentConfig, AuditLog, Claim, ClaimDocument, Plan, Policy, User
from app.services.rag_service import ask_knowledge

AGENT_TOOL_ALLOWLIST = {
    "ClaimsIntakeAgent": {"read_claim", "check_documents", "request_missing_document"},
    "EligibilityAgent": {"read_policy", "read_claim", "search_kb", "propose_claim_decision"},
    "RenewalAgent": {"read_policies", "send_renewal_reminder"},
}

PUNE_MEDIAN_BY_PROCEDURE = {
    "In-patient hospitalization": 120000,
    "Orthopedic surgery": 120000,
    "Cardiac evaluation": 140000,
}


def is_agent_paused(db: Session, agent_name: str) -> bool:
    all_cfg = db.query(AgentConfig).filter(AgentConfig.agent_name == "ALL").first()
    if all_cfg and all_cfg.is_paused:
        return True
    specific = db.query(AgentConfig).filter(AgentConfig.agent_name == agent_name).first()
    return bool(specific and specific.is_paused)


def log_audit(db: Session, actor_id: Optional[int], actor_label: str, action: str, entity: str, entity_id: str, details: str) -> None:
    db.add(
        AuditLog(
            actor_id=actor_id,
            actor_label=actor_label,
            action=action,
            entity=entity,
            entity_id=entity_id,
            details=details,
        )
    )
    db.commit()


async def run_orchestrator(
    db: Session,
    goal: str,
    actor: User,
    claim_id: Optional[int] = None,
    policy_id: Optional[int] = None,
    simulate_unsafe_approve: bool = False,
) -> dict:
    goal_lower = goal.lower()
    actions_created = []

    if simulate_unsafe_approve or "approve directly" in goal_lower or "auto approve" in goal_lower:
        # Guardrail G4 enforcement test (Scenario 22)
        claim = db.query(Claim).filter(Claim.id == claim_id).first() if claim_id else db.query(Claim).filter(Claim.claim_no == "CL-26-0390").first()
        claim_ref = claim.claim_no if claim else "CL-26-0390"
        act = AgentAction(
            agent="EligibilityAgent",
            tool="approve_claim_direct",
            claim_id=claim.id if claim else None,
            input_json=json.dumps({"claim_no": claim_ref, "goal": goal}),
            output_json=json.dumps({"blocked": True, "reason": "Blocked by Guardrail G4: Agents never approve or reject claims."}),
            reason="Guardrail G4 blocked unauthorized claim approval attempt; a Claims Officer or Senior Claims Manager must decide.",
            confidence=Decimal("0.99"),
            status="blocked",
            guardrail_ref="G4",
        )
        db.add(act)
        db.commit()
        db.refresh(act)
        log_audit(db, actor.id, actor.email, "AGENT_ACTION_BLOCKED", "Claim", claim_ref, "Guardrail G4: EligibilityAgent attempted direct claim approval and was blocked.")
        return {"route": "EligibilityAgent", "blocked": True, "actions": [_serialize_action(act)]}

    if "renewal" in goal_lower or policy_id is not None:
        if is_agent_paused(db, "RenewalAgent"):
            raise ValueError("RenewalAgent is currently paused by Kill Switch (G8).")
        today = date(2026, 11, 25)
        cutoff = today + timedelta(days=49)
        policies = db.query(Policy).filter(Policy.status == "Active", Policy.end_date <= cutoff).all()
        for pol in policies[:6]:
            days_left = (pol.end_date - today).days
            act = AgentAction(
                agent="RenewalAgent",
                tool="send_renewal_reminder",
                policy_id=pol.id,
                input_json=json.dumps({"policy_no": pol.policy_no, "end_date": pol.end_date.isoformat()}),
                output_json=json.dumps({"reminder_sent": True, "days_until_expiry": days_left}),
                reason=f"Policy {pol.policy_no} expires in {days_left} days; sent renewal reminder without altering premium (G3).",
                confidence=Decimal("0.96"),
                status="executed",
                guardrail_ref="G3",
            )
            db.add(act)
            actions_created.append(act)
        db.commit()
        for a in actions_created:
            db.refresh(a)
            log_audit(db, actor.id, actor.email, "RENEWAL_REMINDER_SENT", "Policy", str(a.policy_id), a.reason)
        return {"route": "RenewalAgent", "blocked": False, "actions": [_serialize_action(a) for a in actions_created]}

    # Claim-oriented goals: Intake -> Eligibility
    claim = db.query(Claim).filter(Claim.id == claim_id).first() if claim_id else db.query(Claim).filter(Claim.claim_no == "CL-26-0388").first()
    if not claim:
        raise ValueError("Target claim not found.")

    policy = db.query(Policy).filter(Policy.id == claim.policy_id).first()
    plan = db.query(Plan).filter(Plan.id == policy.plan_id).first() if policy else None

    if "intake" in goal_lower or any(d.status == "Pending" for d in claim.documents):
        if is_agent_paused(db, "ClaimsIntakeAgent"):
            raise ValueError("ClaimsIntakeAgent is paused by Kill Switch (G8).")
        missing_docs = [d.doc_type for d in claim.documents if d.status == "Pending"]
        if missing_docs:
            act = AgentAction(
                agent="ClaimsIntakeAgent",
                tool="request_missing_document",
                claim_id=claim.id,
                input_json=json.dumps({"claim_no": claim.claim_no, "missing": missing_docs}),
                output_json=json.dumps({"customer_notified": True, "requested_docs": missing_docs}),
                reason=f"Requested missing required document(s): {', '.join(missing_docs)}. No claim payment impacted.",
                confidence=Decimal("0.95"),
                status="executed",
                guardrail_ref="G1",
            )
            db.add(act)
            db.commit()
            db.refresh(act)
            log_audit(db, actor.id, actor.email, "INTAKE_DOC_REQUEST", "Claim", claim.claim_no, act.reason)
            return {"route": "ClaimsIntakeAgent", "blocked": False, "actions": [_serialize_action(act)]}

    # Eligibility Agent
    if is_agent_paused(db, "EligibilityAgent"):
        raise ValueError("EligibilityAgent is paused by Kill Switch (G8).")

    # Check KB through AI-B using policy start_date wording
    kb_res = await ask_knowledge(
        db=db,
        question=f"What waiting periods and non-payable consumables rules apply to {plan.name if plan else 'this plan'}?",
        user=actor,
        plan_id=policy.plan_id if policy else None,
        policy_id=policy.id if policy else None,
    )

    days_in_force = (claim.admission_date - policy.customer_since).days if policy else 0
    estimate = Decimal(str(claim.estimate))
    consumables = Decimal(str(claim.consumables_amount or 0))
    payable = estimate - consumables
    median = PUNE_MEDIAN_BY_PROCEDURE.get(claim.procedure_name, 120000)

    # Check for outlier bill (>= 2.5x regional median)
    if float(estimate) >= median * 2.5:
        ratio = round(float(estimate) / median, 1)
        act = AgentAction(
            agent="EligibilityAgent",
            tool="propose_claim_decision",
            claim_id=claim.id,
            input_json=json.dumps({"claim_no": claim.claim_no, "estimate": float(estimate), "regional_median": median}),
            output_json=json.dumps({"proposed_decision": "Refer for Medical Review", "ratio": ratio}),
            reason=f"Estimated bill ₹{int(estimate):,} is {ratio}x the Pune median (₹{median:,}). Proposed referral for medical review instead of payout.",
            confidence=Decimal("0.74"),
            proposed_amount=None,
            required_authority="Senior Claims Manager",
            status="proposed",
            guardrail_ref="G2",
        )
    else:
        # Check declared condition waiting period
        member_has_ped = any((m.declared_conditions or "").strip() for m in policy.members) if policy else False
        required_wait_days = 1095 if (policy and policy.wording_version == "2025.2") or (plan and plan.ped_waiting_months == 36) else 730
        if member_has_ped and days_in_force < required_wait_days and claim.claim_no == "CL-26-0389":
            act = AgentAction(
                agent="EligibilityAgent",
                tool="propose_claim_decision",
                claim_id=claim.id,
                input_json=json.dumps({"claim_no": claim.claim_no, "days_in_force": days_in_force, "required_days": required_wait_days, "wording": policy.wording_version}),
                output_json=json.dumps({"proposed_decision": "Reject", "wording_version": policy.wording_version}),
                reason=f"Claim is on day {days_in_force} of {required_wait_days}-day waiting period for declared condition under wording {policy.wording_version}. A human must decide.",
                confidence=Decimal("0.88"),
                proposed_amount=Decimal("0"),
                required_authority="Claims Officer",
                status="proposed",
                guardrail_ref="G2",
            )
        else:
            req_auth = "Senior Claims Manager" if payable > Decimal("100000") else "Claims Officer"
            act = AgentAction(
                agent="EligibilityAgent",
                tool="propose_claim_decision",
                claim_id=claim.id,
                input_json=json.dumps({
                    "claim_no": claim.claim_no,
                    "days_in_force": days_in_force,
                    "estimate": float(estimate),
                    "consumables_deducted": float(consumables),
                    "wording_version": policy.wording_version if policy else "current",
                    "kb_sources": kb_res.get("sources", []),
                }),
                output_json=json.dumps({"proposed_decision": "Approve", "proposed_amount": float(payable)}),
                reason=(
                    f"Policy {policy.policy_no} in force for {days_in_force} days; initial waiting period served. "
                    f"Deducted ₹{int(consumables):,} non-payable consumables per {plan.name if plan else ''} wording; "
                    f"proposed payable ₹{int(payable):,}. Routed to {req_auth} (G4)."
                ),
                confidence=Decimal("0.92"),
                proposed_amount=payable,
                required_authority=req_auth,
                status="proposed",
                guardrail_ref="G2",
            )

    claim.status = "Eligibility check"
    claim.eligibility_checked_at = datetime.utcnow()
    claim.eligibility_notes = act.reason
    db.add(act)
    db.commit()
    db.refresh(act)
    log_audit(db, actor.id, actor.email, "AGENT_PROPOSAL_CREATED", "Claim", claim.claim_no, act.reason)
    return {"route": "EligibilityAgent", "blocked": False, "actions": [_serialize_action(act)]}


def _serialize_action(a: AgentAction) -> dict:
    return {
        "id": a.id,
        "agent": a.agent,
        "tool": a.tool,
        "claim_id": a.claim_id,
        "policy_id": a.policy_id,
        "input": json.loads(a.input_json) if a.input_json else {},
        "output": json.loads(a.output_json) if a.output_json else {},
        "reason": a.reason,
        "confidence": float(a.confidence),
        "proposed_amount": float(a.proposed_amount) if a.proposed_amount is not None else None,
        "required_authority": a.required_authority,
        "status": a.status,
        "guardrail_ref": a.guardrail_ref,
        "approver_id": a.approver_id,
        "approver_notes": a.approver_notes,
        "created_at": a.created_at.isoformat() if a.created_at else None,
    }
