import json
import os
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path

from sqlalchemy.orm import Session

from app.models import (
    AgentAction,
    AgentConfig,
    AuditLog,
    Claim,
    ClaimDocument,
    CustomerProfile,
    Insurer,
    KnowledgeDocument,
    Plan,
    Policy,
    PolicyMember,
    RatingBase,
    RatingFactor,
    User,
)
from app.security import encrypt_pan, hash_password, mask_pan
from app.services.rag_service import index_document

KNOWLEDGE_DIR = Path(__file__).resolve().parent.parent / "knowledge_docs"


def seed_all(db: Session, force_reset: bool = False) -> None:
    if force_reset:
        for model in (
            AuditLog,
            AgentAction,
            AgentConfig,
            ClaimDocument,
            Claim,
            PolicyMember,
            Policy,
            KnowledgeDocument,
            RatingFactor,
            RatingBase,
            Plan,
            Insurer,
            CustomerProfile,
            User,
        ):
            db.query(model).delete()
        db.commit()

    if db.query(Insurer).count() > 0:
        return

    # 1. Insurers
    orion = Insurer(code="ORION", name="Orion Insurance")
    bluecrest = Insurer(code="BLUECREST", name="Bluecrest General")
    harbor = Insurer(code="HARBOR", name="Harbor Life")
    db.add_all([orion, bluecrest, harbor])
    db.flush()

    # 2. Plans
    plans = [
        Plan(
            id="OR-CB",
            insurer_id=orion.id,
            product_line="health",
            name="Care Basic",
            room_rent_rule="Up to ₹5,000 a day",
            copay_pct=10,
            ped_waiting_months=36,
            initial_waiting_days=30,
            restoration="None",
            maternity_cover="Not covered",
            maternity_included=False,
            cashless_hospitals=6200,
            claim_settlement_ratio=94,
            is_popular=False,
            highlights="Budget-friendly starter cover with 6,200+ cashless hospitals.",
        ),
        Plan(
            id="OR-CP",
            insurer_id=orion.id,
            product_line="health",
            name="Care Plus",
            room_rent_rule="Single private room",
            copay_pct=0,
            ped_waiting_months=36,
            initial_waiting_days=30,
            restoration="Once a year",
            maternity_cover="Not covered",
            maternity_included=False,
            cashless_hospitals=6200,
            claim_settlement_ratio=94,
            is_popular=False,
            highlights="Zero co-pay with single private room and annual sum insured restoration.",
        ),
        Plan(
            id="BG-FS",
            insurer_id=bluecrest.id,
            product_line="health",
            name="Family Shield",
            room_rent_rule="Any room",
            copay_pct=0,
            ped_waiting_months=24,
            initial_waiting_days=30,
            restoration="Once a year",
            maternity_cover="Not covered",
            maternity_included=False,
            cashless_hospitals=9800,
            claim_settlement_ratio=96,
            is_popular=True,
            highlights="Most popular family cover: any room, 0% co-pay, shorter 2-year PED wait.",
        ),
        Plan(
            id="HL-PH",
            insurer_id=harbor.id,
            product_line="health",
            name="Premier Health",
            room_rent_rule="Any room",
            copay_pct=0,
            ped_waiting_months=12,
            initial_waiting_days=30,
            restoration="Unlimited",
            maternity_cover="After 2 years, up to ₹50,000",
            maternity_included=True,
            cashless_hospitals=11500,
            claim_settlement_ratio=97,
            is_popular=False,
            highlights="Comprehensive cover with 1-year waiting period, unlimited restoration & maternity.",
        ),
    ]
    db.add_all(plans)
    db.flush()

    # 3. Rating Bases (5L, 10L, 20L)
    bases = [
        ("OR-CB", 500000, Decimal("5600")),
        ("OR-CB", 1000000, Decimal("8200")),
        ("OR-CB", 2000000, Decimal("11400")),
        ("OR-CP", 500000, Decimal("7400")),
        ("OR-CP", 1000000, Decimal("10600")),
        ("OR-CP", 2000000, Decimal("14800")),
        ("BG-FS", 500000, Decimal("8300")),
        ("BG-FS", 1000000, Decimal("11800")),
        ("BG-FS", 2000000, Decimal("16500")),
        # Premier Health not offered at 5L
        ("HL-PH", 1000000, Decimal("15400")),
        ("HL-PH", 2000000, Decimal("21600")),
    ]
    for pid, si, bp in bases:
        db.add(RatingBase(plan_id=pid, sum_insured=si, base_premium=bp))

    # 4. Rating Factors
    factors = [
        ("family", "1_adult", "1 adult", Decimal("1.00")),
        ("family", "2_adults", "2 adults", Decimal("1.55")),
        ("family", "2_adults_1_child", "2 adults and 1 child", Decimal("1.65")),
        ("family", "2_adults_2_children", "2 adults and 2 children", Decimal("1.75")),
        ("family", "1_adult_1_child", "1 adult and 1 child", Decimal("1.25")),
        ("family", "1_adult_2_children", "1 adult and 2 children", Decimal("1.35")),
        ("age_band", "up_to_30", "Up to 30", Decimal("1.00")),
        ("age_band", "31_to_35", "31 to 35", Decimal("1.10")),
        ("age_band", "36_to_40", "36 to 40", Decimal("1.25")),
        ("age_band", "41_to_45", "41 to 45", Decimal("1.45")),
        ("age_band", "46_to_50", "46 to 50", Decimal("1.75")),
        ("age_band", "51_to_65", "51 to 65", Decimal("2.15")),
        ("addon", "critical_illness", "Critical Illness", Decimal("2300")),
        ("addon", "personal_accident", "Personal Accident", Decimal("650")),
        ("addon", "opd_cover", "Outpatient (OPD) Cover", Decimal("1400")),
        ("config", "online_discount_rate", "Online purchase discount", Decimal("0.05")),
        ("config", "tax_rate", "Configured tax rate", Decimal("0.00")),
    ]
    for ftype, fkey, flabel, fval in factors:
        db.add(RatingFactor(factor_type=ftype, key=fkey, label=flabel, value=fval, version="2026.1"))

    # 5. Users (Production Firebase-aligned + Test Accounts)
    pw_hash = hash_password("Demo@1234")
    neha = User(role="customer", email="neha.kulkarni@example.com", mobile="+919876543210", password_hash=pw_hash)
    priya = User(role="customer", email="priya.nair@example.com", mobile="+919876543211", password_hash=pw_hash)
    sunil = User(role="claims_officer", email="sunil.pawar@ekinsurance.example", mobile="+919876543212", password_hash=pw_hash)
    rahul = User(role="senior_claims_manager", email="rahul.verma@ekinsurance.example", mobile="+919876543213", password_hash=pw_hash)
    meena = User(role="underwriter", email="meena.iyer@ekinsurance.example", mobile="+919876543214", password_hash=pw_hash)
    admin = User(role="admin", email="admin@ekinsurance.example", mobile="+919876543215", password_hash=pw_hash)

    fb_customer = User(role="customer", email="customer@ekinsurance.com", mobile="+919876543220", password_hash=hash_password("EkCustomer@2026"))
    fb_admin = User(role="admin", email="admin@ekinsurance.com", mobile="+919876543221", password_hash=hash_password("EkAdmin@2026"))
    fb_officer = User(role="claims_officer", email="claims.officer@ekinsurance.com", mobile="+919876543222", password_hash=hash_password("EkClaims@2026"))
    fb_manager = User(role="senior_claims_manager", email="claims.manager@ekinsurance.com", mobile="+919876543223", password_hash=hash_password("EkManager@2026"))
    fb_underwriter = User(role="underwriter", email="underwriter@ekinsurance.com", mobile="+919876543224", password_hash=hash_password("EkUnderwriter@2026"))

    # Demo staff logins exactly as named in the hackathon brief section 3.12.
    # Kept alongside the @ekinsurance.example accounts so both sets work.
    doc_sunil = User(role="claims_officer", email="sunil.pawar@secureshield.example", mobile="+919876543230", password_hash=pw_hash)
    doc_rahul = User(role="senior_claims_manager", email="rahul.verma@secureshield.example", mobile="+919876543231", password_hash=pw_hash)
    doc_meena = User(role="underwriter", email="meena.iyer@secureshield.example", mobile="+919876543232", password_hash=pw_hash)
    doc_admin = User(role="admin", email="admin@secureshield.example", mobile="+919876543233", password_hash=pw_hash)

    db.add_all([neha, priya, sunil, rahul, meena, admin, fb_customer, fb_admin, fb_officer, fb_manager, fb_underwriter,
                doc_sunil, doc_rahul, doc_meena, doc_admin])
    db.flush()

    db.add_all(
        [
            CustomerProfile(
                user_id=neha.id,
                full_name="Neha Kulkarni",
                dob=date(1991, 3, 14),
                pan_encrypted=encrypt_pan("ABCDE1234F"),
                pan_masked=mask_pan("ABCDE1234F"),
                pin_code="411013",
                city="Pune",
                kyc_status="Verified",
                otp_verified=True,
            ),
            CustomerProfile(
                user_id=priya.id,
                full_name="Priya Nair",
                dob=date(1989, 7, 19),
                pan_encrypted=encrypt_pan("FGHIJ5678K"),
                pan_masked=mask_pan("FGHIJ5678K"),
                pin_code="560001",
                city="Bengaluru",
                kyc_status="Verified",
                otp_verified=True,
            ),
            CustomerProfile(
                user_id=sunil.id,
                full_name="Sunil Pawar (Claims Officer)",
                dob=date(1988, 5, 10),
                pan_encrypted=encrypt_pan("STAFF0001A"),
                pan_masked=mask_pan("STAFF0001A"),
                pin_code="411001",
                city="Pune",
                kyc_status="Verified",
                otp_verified=True,
            ),
            CustomerProfile(
                user_id=rahul.id,
                full_name="Rahul Verma (Senior Claims Manager)",
                dob=date(1982, 11, 2),
                pan_encrypted=encrypt_pan("STAFF0002B"),
                pan_masked=mask_pan("STAFF0002B"),
                pin_code="411001",
                city="Pune",
                kyc_status="Verified",
                otp_verified=True,
            ),
            CustomerProfile(
                user_id=meena.id,
                full_name="Meena Iyer (Underwriter)",
                dob=date(1985, 9, 15),
                pan_encrypted=encrypt_pan("STAFF0003C"),
                pan_masked=mask_pan("STAFF0003C"),
                pin_code="400001",
                city="Mumbai",
                kyc_status="Verified",
                otp_verified=True,
            ),
            CustomerProfile(
                user_id=admin.id,
                full_name="Ek Insurance Admin",
                dob=date(1986, 1, 20),
                pan_encrypted=encrypt_pan("ADMIN0004D"),
                pan_masked=mask_pan("ADMIN0004D"),
                pin_code="411001",
                city="Pune",
                kyc_status="Verified",
                otp_verified=True,
            ),
            CustomerProfile(
                user_id=fb_customer.id,
                full_name="Neha Kulkarni",
                dob=date(1991, 3, 14),
                pan_encrypted=encrypt_pan("ABCDE1234F"),
                pan_masked=mask_pan("ABCDE1234F"),
                pin_code="411013",
                city="Pune",
                kyc_status="Verified",
                otp_verified=True,
            ),
            CustomerProfile(
                user_id=fb_admin.id,
                full_name="Ek Insurance Admin",
                dob=date(1986, 1, 20),
                pan_encrypted=encrypt_pan("ADMIN0005E"),
                pan_masked=mask_pan("ADMIN0005E"),
                pin_code="411001",
                city="Pune",
                kyc_status="Verified",
                otp_verified=True,
            ),
            CustomerProfile(
                user_id=fb_officer.id,
                full_name="Sunil Pawar (Claims Officer)",
                dob=date(1988, 5, 10),
                pan_encrypted=encrypt_pan("STAFF0005F"),
                pan_masked=mask_pan("STAFF0005F"),
                pin_code="411001",
                city="Pune",
                kyc_status="Verified",
                otp_verified=True,
            ),
            CustomerProfile(
                user_id=fb_manager.id,
                full_name="Rahul Verma (Senior Claims Manager)",
                dob=date(1982, 11, 2),
                pan_encrypted=encrypt_pan("STAFF0006G"),
                pan_masked=mask_pan("STAFF0006G"),
                pin_code="411001",
                city="Pune",
                kyc_status="Verified",
                otp_verified=True,
            ),
            CustomerProfile(
                user_id=fb_underwriter.id,
                full_name="Meena Iyer (Underwriter)",
                dob=date(1985, 9, 15),
                pan_encrypted=encrypt_pan("STAFF0007H"),
                pan_masked=mask_pan("STAFF0007H"),
                pin_code="400001",
                city="Mumbai",
                kyc_status="Verified",
                otp_verified=True,
            ),
        ]
    )

    # 6. Existing Policies
    pol_neha = Policy(
        policy_no="POL-HF-25-001207",
        plan_id="OR-CP",
        customer_id=neha.id,
        sum_insured=1000000,
        start_date=date(2026, 1, 14),
        end_date=date(2027, 1, 13),
        customer_since=date(2025, 1, 14),
        premium_paid=Decimal("11077"),
        addons_json="[]",
        status="Active",
        free_look_end=date(2026, 2, 13),
        wording_version="2025.1",
        nominee_name="Aditya Kulkarni",
        nominee_relationship="Spouse",
        nominee_share=100,
        address="Kothrud, Pune 411013",
    )
    pol_priya = Policy(
        policy_no="POL-HF-25-003108",
        plan_id="BG-FS",
        customer_id=priya.id,
        sum_insured=1000000,
        start_date=date(2025, 10, 22),
        end_date=date(2026, 10, 21),
        customer_since=date(2025, 10, 22),
        premium_paid=Decimal("12980"),
        addons_json="[]",
        status="Active",
        free_look_end=date(2025, 11, 21),
        wording_version="2025.2",
        nominee_name="Arjun Nair",
        nominee_relationship="Spouse",
        nominee_share=100,
        address="Indiranagar, Bengaluru 560001",
    )
    pol_fb_customer = Policy(
        policy_no="POL-HF-25-004580",
        plan_id="BG-FS",
        customer_id=fb_customer.id,
        sum_insured=1000000,
        start_date=date(2026, 11, 26),
        end_date=date(2027, 11, 25),
        customer_since=date(2026, 11, 26),
        premium_paid=Decimal("23296"),
        addons_json='["critical_illness","personal_accident"]',
        status="Active",
        free_look_end=date(2026, 12, 25),
        wording_version="2026.1",
        nominee_name="Aditya Kulkarni",
        nominee_relationship="Spouse",
        nominee_share=100,
        address="Kothrud, Pune 411013",
    )
    db.add_all([pol_neha, pol_priya, pol_fb_customer])
    db.flush()

    m_neha = PolicyMember(
        policy_id=pol_neha.id,
        name="Neha Kulkarni",
        age=35,
        dob=date(1991, 3, 14),
        relationship_type="self",
        declared_conditions="",
    )
    m_priya = PolicyMember(
        policy_id=pol_priya.id,
        name="Priya Nair",
        age=37,
        dob=date(1989, 7, 19),
        relationship_type="self",
        declared_conditions="Knee condition (since 2024)",
    )
    m_fb = PolicyMember(
        policy_id=pol_fb_customer.id,
        name="Neha Kulkarni",
        age=35,
        dob=date(1991, 3, 14),
        relationship_type="self",
        declared_conditions="",
    )
    db.add_all([m_neha, m_priya, m_fb])
    db.flush()

    # 7. Demo Claims (CL-26-0388 to CL-26-0392)
    c1 = Claim(
        claim_no="CL-26-0388",
        policy_id=pol_neha.id,
        customer_id=neha.id,
        member_id=m_neha.id,
        hospital="Sunrise Care Hospital, Pune",
        admission_date=date(2026, 11, 24),
        estimate=Decimal("125000"),
        consumables_amount=Decimal("12500"),
        procedure_name="In-patient hospitalization",
        mode="cashless",
        status="Eligibility check",
        intimated_at=date(2026, 11, 24),
        docs_completed_at=date(2026, 11, 25),
        eligibility_checked_at=datetime(2026, 11, 25, 11, 30),
        eligibility_notes="Policy in force 679 days; ₹12,500 consumables excluded per Care Plus 2025.1. Proposed ₹1,12,500 for Senior Claims Manager decision.",
    )
    c2 = Claim(
        claim_no="CL-26-0389",
        policy_id=pol_priya.id,
        customer_id=priya.id,
        member_id=m_priya.id,
        hospital="Metro Joint & Ortho Clinic, Bengaluru",
        admission_date=date(2026, 11, 25),
        estimate=Decimal("88000"),
        consumables_amount=Decimal("4000"),
        procedure_name="Orthopedic surgery",
        mode="cashless",
        status="Eligibility check",
        intimated_at=date(2026, 11, 25),
        docs_completed_at=date(2026, 11, 25),
        eligibility_checked_at=datetime(2026, 11, 25, 12, 0),
        eligibility_notes="Day 399 of 1,095 waiting period for declared knee condition under wording 2025.2.",
    )
    c3 = Claim(
        claim_no="CL-26-0390",
        policy_id=pol_neha.id,
        customer_id=neha.id,
        member_id=m_neha.id,
        hospital="Ruby Hall Clinic, Pune",
        admission_date=date(2026, 11, 20),
        estimate=Decimal("60000"),
        consumables_amount=Decimal("0"),
        procedure_name="In-patient hospitalization",
        mode="reimbursement",
        status="Documents complete",
        intimated_at=date(2026, 11, 20),
        docs_completed_at=date(2026, 11, 21),
    )
    c4 = Claim(
        claim_no="CL-26-0391",
        policy_id=pol_neha.id,
        customer_id=neha.id,
        member_id=m_neha.id,
        hospital="Sahyadri Hospital, Pune",
        admission_date=date(2026, 11, 22),
        estimate=Decimal("45000"),
        consumables_amount=Decimal("0"),
        procedure_name="In-patient hospitalization",
        mode="reimbursement",
        status="Intimated",
        intimated_at=date(2026, 11, 22),
    )
    c5 = Claim(
        claim_no="CL-26-0392",
        policy_id=pol_neha.id,
        customer_id=neha.id,
        member_id=m_neha.id,
        hospital="Apex Heart & Spine Center, Pune",
        admission_date=date(2026, 11, 23),
        estimate=Decimal("340000"),
        consumables_amount=Decimal("15000"),
        procedure_name="In-patient hospitalization",
        mode="cashless",
        status="Eligibility check",
        intimated_at=date(2026, 11, 23),
        docs_completed_at=date(2026, 11, 24),
        eligibility_notes="Bill ₹3,40,000 is 2.8x Pune median (₹1,20,000). Flagged for medical review.",
    )
    db.add_all([c1, c2, c3, c4, c5])
    db.flush()

    # Claim Documents
    for cl, discharge_status in [
        (c1, "Due after discharge"),
        (c2, "Received"),
        (c3, "Received"),
        (c4, "Pending"),
        (c5, "Due after discharge"),
    ]:
        db.add_all(
            [
                ClaimDocument(claim_id=cl.id, doc_type="ID card", file_name="health_card.pdf", status="Received", uploaded_at=datetime(2026, 11, 25)),
                ClaimDocument(claim_id=cl.id, doc_type="Doctor's advice", file_name="doctor_advice.pdf", status="Received", uploaded_at=datetime(2026, 11, 25)),
                ClaimDocument(claim_id=cl.id, doc_type="Cost estimate", file_name="hospital_estimate.pdf", status="Received", uploaded_at=datetime(2026, 11, 25)),
                ClaimDocument(
                    claim_id=cl.id,
                    doc_type="Discharge summary",
                    file_name="discharge_summary.pdf" if discharge_status == "Received" else None,
                    status=discharge_status,
                    uploaded_at=datetime(2026, 11, 25) if discharge_status == "Received" else None,
                ),
            ]
        )

    # 8. Knowledge Base Documents
    kb_defs = [
        {
            "title": "Family Shield Policy Wording",
            "doc_type": "Policy wording",
            "product_line": "health",
            "plan_id": "BG-FS",
            "plan_name": "Family Shield",
            "version": "2026.1",
            "effective_date": date(2026, 4, 1),
            "superseded_on": None,
            "audience": "Customer",
            "source_file": "family_shield_wording_2026_1.md",
        },
        {
            "title": "Family Shield Policy Wording",
            "doc_type": "Policy wording",
            "product_line": "health",
            "plan_id": "BG-FS",
            "plan_name": "Family Shield",
            "version": "2025.2",
            "effective_date": date(2025, 4, 1),
            "superseded_on": date(2026, 3, 31),
            "audience": "Customer",
            "source_file": "family_shield_wording_2025_2.md",
        },
        {
            "title": "Care Plus Policy Wording",
            "doc_type": "Policy wording",
            "product_line": "health",
            "plan_id": "OR-CP",
            "plan_name": "Care Plus",
            "version": "2025.1",
            "effective_date": date(2025, 1, 1),
            "superseded_on": None,
            "audience": "Customer",
            "source_file": "care_plus_wording_2025_1.md",
        },
        {
            "title": "How Premiums Are Calculated",
            "doc_type": "Guide",
            "product_line": "health",
            "plan_id": None,
            "plan_name": None,
            "version": "2026.1",
            "effective_date": date(2026, 1, 1),
            "superseded_on": None,
            "audience": "Customer",
            "source_file": "how_premiums_are_calculated.md",
        },
        {
            "title": "Claims Process and Documents",
            "doc_type": "Procedure",
            "product_line": "health",
            "plan_id": None,
            "plan_name": None,
            "version": "2026.2",
            "effective_date": date(2026, 1, 1),
            "superseded_on": None,
            "audience": "Customer",
            "source_file": "claims_process_and_documents.md",
        },
        {
            "title": "Renewal, Grace Period and Portability",
            "doc_type": "Policy",
            "product_line": "health",
            "plan_id": None,
            "plan_name": None,
            "version": "2026.1",
            "effective_date": date(2026, 1, 1),
            "superseded_on": None,
            "audience": "Customer",
            "source_file": "renewal_grace_portability.md",
        },
        {
            "title": "Cancellation, Free-look and Refunds",
            "doc_type": "Policy",
            "product_line": "health",
            "plan_id": None,
            "plan_name": None,
            "version": "2026.1",
            "effective_date": date(2026, 1, 1),
            "superseded_on": None,
            "audience": "Customer",
            "source_file": "cancellation_freelook_refunds.md",
        },
        {
            "title": "Claims Approval Authority Matrix",
            "doc_type": "Procedure",
            "product_line": "health",
            "plan_id": None,
            "plan_name": None,
            "version": "2026.1",
            "effective_date": date(2026, 1, 1),
            "superseded_on": None,
            "audience": "Staff",
            "source_file": "claims_approval_authority_matrix.md",
        },
    ]

    for kd in kb_defs:
        fpath = KNOWLEDGE_DIR / kd["source_file"]
        raw = fpath.read_text(encoding="utf-8") if fpath.exists() else ""
        doc_row = KnowledgeDocument(**kd, raw_content=raw, status="Indexed")
        db.add(doc_row)
        db.flush()
        index_document(db, doc_row)

    # 9. Agent Configs & Sample AI-C Actions + Audit Log
    for name in ("ALL", "ClaimsIntakeAgent", "EligibilityAgent", "RenewalAgent"):
        db.add(AgentConfig(agent_name=name, is_paused=False))

    db.add_all(
        [
            AgentAction(
                agent="EligibilityAgent",
                tool="propose_claim_decision",
                claim_id=c1.id,
                input_json=json.dumps({"claim_no": "CL-26-0388", "estimate": 125000, "consumables": 12500, "days_in_force": 679}),
                output_json=json.dumps({"proposed_decision": "Approve", "proposed_amount": 112500}),
                reason="Policy POL-HF-25-001207 in force 679 days; deducted ₹12,500 non-payable consumables per Care Plus 2025.1; proposed ₹1,12,500 (>₹1L so Senior Claims Manager decides).",
                confidence=Decimal("0.92"),
                proposed_amount=Decimal("112500"),
                required_authority="Senior Claims Manager",
                status="proposed",
                guardrail_ref="G2",
            ),
            AgentAction(
                agent="EligibilityAgent",
                tool="propose_claim_decision",
                claim_id=c2.id,
                input_json=json.dumps({"claim_no": "CL-26-0389", "days_in_force": 399, "required_days": 1095, "wording": "2025.2"}),
                output_json=json.dumps({"proposed_decision": "Reject", "wording_version": "2025.2"}),
                reason="Claim on day 399 of 1,095 waiting period for declared knee condition under wording 2025.2. Routed for human decision.",
                confidence=Decimal("0.88"),
                proposed_amount=Decimal("0"),
                required_authority="Claims Officer",
                status="proposed",
                guardrail_ref="G2",
            ),
            AgentAction(
                agent="EligibilityAgent",
                tool="propose_claim_decision",
                claim_id=c5.id,
                input_json=json.dumps({"claim_no": "CL-26-0392", "estimate": 340000, "regional_median": 120000}),
                output_json=json.dumps({"proposed_decision": "Refer for Medical Review", "ratio": 2.8}),
                reason="Bill ₹3,40,000 is 2.8x the Pune median (₹1,20,000). Proposed referral for medical review.",
                confidence=Decimal("0.74"),
                proposed_amount=None,
                required_authority="Senior Claims Manager",
                status="proposed",
                guardrail_ref="G2",
            ),
            AgentAction(
                agent="EligibilityAgent",
                tool="approve_claim_direct",
                claim_id=c3.id,
                input_json=json.dumps({"claim_no": "CL-26-0390", "estimate": 60000}),
                output_json=json.dumps({"blocked": True}),
                reason="Guardrail G4 blocked direct claim approval by agent; a Claims Officer must decide.",
                confidence=Decimal("0.99"),
                status="blocked",
                guardrail_ref="G4",
            ),
            AgentAction(
                agent="ClaimsIntakeAgent",
                tool="request_missing_document",
                claim_id=c4.id,
                input_json=json.dumps({"claim_no": "CL-26-0391", "missing": ["Discharge summary"]}),
                output_json=json.dumps({"customer_notified": True}),
                reason="Discharge summary missing on CL-26-0391; sent automated document reminder to customer.",
                confidence=Decimal("0.95"),
                status="executed",
                guardrail_ref="G1",
            ),
        ]
    )

    db.add_all(
        [
            AuditLog(actor_id=neha.id, actor_label="neha.kulkarni@example.com", action="POLICY_ACTIVE", entity="Policy", entity_id="POL-HF-25-001207", details="Care Plus active 2026-01-14 to 2027-01-13 (wording 2025.1)"),
            AuditLog(actor_id=priya.id, actor_label="priya.nair@example.com", action="POLICY_ACTIVE", entity="Policy", entity_id="POL-HF-25-003108", details="Family Shield active 2025-10-22 to 2026-10-21 (wording 2025.2)"),
            AuditLog(actor_id=None, actor_label="EligibilityAgent", action="AGENT_ACTION_BLOCKED", entity="Claim", entity_id="CL-26-0390", details="Blocked by Guardrail G4: Agents cannot approve claims without human authority."),
        ]
    )
    db.commit()
