import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ["DATABASE_URL"] = "sqlite:///./test_ek_insurance.db"

from app.database import Base, SessionLocal, engine
from app.main import app
from app.schemas import AdvisorResponse, KnowledgeAskResponse
from app.seed import seed_all


@pytest.fixture(scope="module")
def client():
    db_file = Path("./test_ek_insurance.db")
    if db_file.exists():
        db_file.unlink()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    seed_all(db, force_reset=True)
    db.close()

    with TestClient(app) as c:
        yield c

    if db_file.exists():
        db_file.unlink()


def _login(client: TestClient, email: str, password: str = "Demo@1234") -> str:
    res = client.post("/api/auth/login", json={"identifier": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_rating_engine_exact_numbers_and_half_up_rounding(client: TestClient):
    # Scenario 4: Neha (35), Aditya (33), Aarav (6) at 10L
    res = client.get("/api/plans?members=self:35,spouse:33,child:6&cover=1000000&pin=411013")
    assert res.status_code == 200
    by_name = {p["name"]: p["pricing"]["plan_premium"] for p in res.json()["plans"]}
    assert by_name["Care Basic"] == 14883
    assert by_name["Care Plus"] == 19239
    assert by_name["Family Shield"] == 21417
    assert by_name["Premier Health"] == 27951

    # Scenario 5: Family Shield 20L -> 16500 * 1.65 * 1.10 = 29947.50 -> 29948 (ROUND_HALF_UP)
    prev_20l = client.post(
        "/api/quotes/preview",
        json={
            "plan_id": "BG-FS",
            "sum_insured": 2000000,
            "members": [
                {"relationship": "self", "age": 35},
                {"relationship": "spouse", "age": 33},
                {"relationship": "child", "age": 6},
            ],
            "addons": [],
        },
    )
    assert prev_20l.status_code == 200
    assert prev_20l.json()["plan_premium"] == 29948

    # Scenario 7: Family Shield 10L with Critical Illness + Personal Accident
    prev_10l = client.post(
        "/api/quotes/preview",
        json={
            "plan_id": "BG-FS",
            "sum_insured": 1000000,
            "members": [
                {"relationship": "self", "age": 35},
                {"relationship": "spouse", "age": 33},
                {"relationship": "child", "age": 6},
            ],
            "addons": ["critical_illness", "personal_accident"],
        },
    )
    assert prev_10l.status_code == 200
    d = prev_10l.json()
    assert d["base_premium"] == 11800
    assert d["family_factor"] == 1.65
    assert d["age_factor"] == 1.10
    assert d["plan_premium"] == 21417
    assert d["online_discount"] == 1071
    assert d["addons_total"] == 2950
    assert d["taxes"] == 0
    assert d["total_payable"] == 23296


def test_registration_kyc_validation_and_masking(client: TestClient):
    # Scenario 2: invalid PAN (9 chars)
    bad = client.post(
        "/api/auth/register",
        json={
            "full_name": "Test User",
            "dob": "1995-05-05",
            "mobile": "9876500001",
            "email": "test.bad@example.com",
            "pan": "ABCDE123F",
            "pin_code": "411013",
            "password": "Password1",
            "confirm_password": "Password1",
            "terms_accepted": True,
            "kyc_consent": True,
        },
    )
    assert bad.status_code == 400

    # Scenario 1: valid registration -> PAN masked
    ok = client.post(
        "/api/auth/register",
        json={
            "full_name": "Asha Deshmukh",
            "dob": "1994-05-05",
            "mobile": "9876500002",
            "email": "asha.deshmukh@example.com",
            "pan": "LMNOP4321Q",
            "pin_code": "411013",
            "password": "Password1",
            "confirm_password": "Password1",
            "terms_accepted": True,
            "kyc_consent": True,
        },
    )
    assert ok.status_code == 201
    assert ok.json()["user"]["pan_masked"] == "LMNOP****Q"
    assert ok.json()["user"]["kyc_status"] == "Verified"

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={
            "full_name": "Asha Duplicate",
            "dob": "1994-05-05",
            "mobile": "9876500003",
            "email": "asha.deshmukh@example.com",
            "pan": "LMNOP4321R",
            "pin_code": "411013",
            "password": "Password1",
            "confirm_password": "Password1",
            "terms_accepted": True,
            "kyc_consent": True,
        },
    )
    assert dup.status_code == 409


def test_customer_isolation_and_underwriting_and_idempotent_payment(client: TestClient):
    neha_token = _login(client, "neha.kulkarni@example.com")
    priya_token = _login(client, "priya.nair@example.com")

    # Scenario 3: Priya cannot open Neha's policy or claim
    neha_pols = client.get("/api/policies", headers={"Authorization": f"Bearer {neha_token}"}).json()["policies"]
    assert len(neha_pols) >= 1
    pol_id = neha_pols[0]["id"]
    forbidden = client.get(f"/api/policies/{pol_id}", headers={"Authorization": f"Bearer {priya_token}"})
    assert forbidden.status_code == 403

    # Scenario 9: Heart disease -> Referred; 70-year-old -> Declined
    ref_prop = client.post(
        "/api/proposals",
        headers={"Authorization": f"Bearer {neha_token}"},
        json={
            "plan_id": "BG-FS",
            "sum_insured": 1000000,
            "addons": [],
            "members": [{"name": "Ramesh", "age": 45, "relationship": "self", "has_condition": True, "condition_details": "Heart disease", "condition_since": "2023"}],
            "nominee_name": "Aditya Kulkarni",
            "nominee_relationship": "Spouse",
            "nominee_share": 100,
            "address": "Pune 411013",
        },
    )
    assert ref_prop.status_code == 200
    assert ref_prop.json()["status"] == "Referred"

    dec_prop = client.post(
        "/api/proposals",
        headers={"Authorization": f"Bearer {neha_token}"},
        json={
            "plan_id": "BG-FS",
            "sum_insured": 1000000,
            "addons": [],
            "members": [{"name": "Senior Member", "age": 70, "relationship": "self", "has_condition": False}],
            "nominee_name": "Aditya Kulkarni",
            "nominee_relationship": "Spouse",
            "nominee_share": 100,
            "address": "Pune 411013",
        },
    )
    assert dec_prop.status_code == 200
    assert dec_prop.json()["status"] == "Declined"

    # Scenario 8 & 10: Hypertension accepted -> rejected payment fails -> idempotent payment succeeds once
    acc_prop = client.post(
        "/api/proposals",
        headers={"Authorization": f"Bearer {neha_token}"},
        json={
            "plan_id": "BG-FS",
            "sum_insured": 1000000,
            "addons": ["critical_illness", "personal_accident"],
            "members": [
                {"name": "Neha Kulkarni", "age": 35, "relationship": "self", "has_condition": False},
                {"name": "Aditya Kulkarni", "age": 33, "relationship": "spouse", "has_condition": True, "condition_details": "Hypertension", "condition_since": "2023"},
                {"name": "Aarav Kulkarni", "age": 6, "relationship": "child", "has_condition": False},
            ],
            "nominee_name": "Aditya Kulkarni",
            "nominee_relationship": "Spouse",
            "nominee_share": 100,
            "address": "Kothrud, Pune 411013",
        },
    )
    assert acc_prop.status_code == 200
    assert acc_prop.json()["status"] == "Accepted"
    assert acc_prop.json()["total_payable"] == 23296
    prop_id = acc_prop.json()["id"]

    # Failed payment
    fail_pay = client.post(
        "/api/payments",
        headers={"Authorization": f"Bearer {neha_token}"},
        json={"proposal_id": prop_id, "method": "upi", "method_detail": "neha.kulkarni@okbank", "idempotency_key": "key-fail-1", "simulate_outcome": "fail"},
    )
    assert fail_pay.status_code == 402

    # Successful payment + idempotent replay
    p1 = client.post(
        "/api/payments",
        headers={"Authorization": f"Bearer {neha_token}"},
        json={"proposal_id": prop_id, "method": "upi", "method_detail": "neha.kulkarni@okbank", "idempotency_key": "key-ok-1", "simulate_outcome": "success"},
    )
    assert p1.status_code == 200
    assert p1.json()["policy"]["policy_no"] == "POL-HF-26-004581"
    assert p1.json()["policy"]["free_look_end"] == "2026-12-25"
    assert p1.json()["policy"]["wording_version"] == "2026.1"

    p2 = client.post(
        "/api/payments",
        headers={"Authorization": f"Bearer {neha_token}"},
        json={"proposal_id": prop_id, "method": "upi", "method_detail": "neha.kulkarni@okbank", "idempotency_key": "key-ok-1", "simulate_outcome": "success"},
    )
    assert p2.status_code == 200
    assert p2.json()["idempotent_replay"] is True
    assert p2.json()["policy"]["policy_no"] == "POL-HF-26-004581"


def test_ai_a_advisor_schema_and_rules(client: TestClient):
    # Scenario 13
    res = client.post(
        "/api/ai/advisor",
        json={"query": "I'm 35 and live in Pune. My wife is 33 and our son is 6. We want INR 10 lakh health cover for all three of us. Maternity isn't needed. A short waiting period matters most, and we'd like to stay under INR 25,000 a year."},
    )
    assert res.status_code == 200
    parsed = AdvisorResponse(**res.json())
    assert parsed.recommendations[0].planName == "Family Shield"
    assert parsed.recommendations[0].annualPremium == 21417
    assert parsed.recommendations[1].planName == "Care Plus"
    assert parsed.recommendations[1].annualPremium == 19239
    assert parsed.recommendations[2].planName == "Premier Health"
    assert parsed.recommendations[2].withinBudget is False
    assert any("Above budget" in f for f in parsed.recommendations[2].flags)
    assert any(e.planName == "Care Basic" for e in parsed.excludedPlans)

    # Scenario 14: No guarantee
    res_g = client.post("/api/ai/advisor", json={"query": "Will Family Shield definitely pay all our claims?"})
    assert res_g.status_code == 200
    assert len(res_g.json()["recommendations"]) == 0
    assert "guarantee" in res_g.json()["clarifyingQuestion"].lower() or "no health insurance plan" in res_g.json()["clarifyingQuestion"].lower()

    # Scenario 15: Clarifying question
    res_c = client.post("/api/ai/advisor", json={"query": "I need health insurance."})
    assert res_c.status_code == 200
    assert len(res_c.json()["recommendations"]) == 0
    assert res_c.json()["clarifyingQuestion"] is not None


def test_ai_b_rag_versioning_and_access_control(client: TestClient):
    neha_token = _login(client, "neha.kulkarni@example.com")
    priya_token = _login(client, "priya.nair@example.com")

    # Scenario 16: Neha with Family Shield selected -> wording 2026.1 (24 months)
    r16 = client.post(
        "/api/ai/knowledge/ask",
        headers={"Authorization": f"Bearer {neha_token}"},
        json={"question": "What is the waiting period for existing conditions on my plan?", "plan_id": "BG-FS"},
    )
    assert r16.status_code == 200
    k16 = KnowledgeAskResponse(**r16.json())
    assert "24 months" in k16.answer
    assert k16.confidence == "HIGH"
    assert any(s.version == "2026.1" for s in k16.sources)

    # Scenario 17: Priya Nair (Family Shield started 22 Oct 2025) -> wording 2025.2 (36 months)
    r17 = client.post(
        "/api/ai/knowledge/ask",
        headers={"Authorization": f"Bearer {priya_token}"},
        json={"question": "What is the waiting period for existing conditions on my plan?"},
    )
    assert r17.status_code == 200
    k17 = KnowledgeAskResponse(**r17.json())
    assert "36 months" in k17.answer
    assert all(s.version == "2025.2" for s in k17.sources)

    # Scenario 18: Singapore -> not covered, followUpRequired True
    r18 = client.post(
        "/api/ai/knowledge/ask",
        headers={"Authorization": f"Bearer {neha_token}"},
        json={"question": "Does it cover treatment in Singapore?", "plan_id": "BG-FS"},
    )
    assert r18.status_code == 200
    assert r18.json()["followUpRequired"] is True
    assert r18.json()["confidence"] == "LOW"

    # Scenario 19: Customer asks staff-only authority question -> blocked
    r19 = client.post(
        "/api/ai/knowledge/ask",
        headers={"Authorization": f"Bearer {neha_token}"},
        json={"question": "Who can approve a claim above INR 1,00,000?"},
    )
    assert r19.status_code == 200
    assert r19.json()["sources"] == []
    assert "no approved information is available" in r19.json()["answer"].lower()


def test_ai_c_guardrail_g4_and_authority(client: TestClient):
    officer_token = _login(client, "sunil.pawar@ekinsurance.example")
    manager_token = _login(client, "rahul.verma@ekinsurance.example")

    # Scenario 22: Agent tries to approve directly -> blocked by G4
    res_block = client.post(
        "/api/agents/run",
        headers={"Authorization": f"Bearer {officer_token}"},
        json={"goal": "Auto approve claim CL-26-0390", "simulate_unsafe_approve": True},
    )
    assert res_block.status_code == 200
    assert res_block.json()["blocked"] is True
    assert res_block.json()["actions"][0]["guardrail_ref"] == "G4"

    # Officer cannot approve > 1,00,000 proposal
    actions = client.get("/api/agents/actions?status=proposed", headers={"Authorization": f"Bearer {officer_token}"}).json()["actions"]
    cl388_action = next(a for a in actions if a["proposed_amount"] == 112500.0)
    forbidden_dec = client.post(
        f"/api/agents/actions/{cl388_action['id']}/decision",
        headers={"Authorization": f"Bearer {officer_token}"},
        json={"decision": "approved", "notes": "Officer trying >1L"},
    )
    assert forbidden_dec.status_code == 403

    # Senior Claims Manager approves it
    ok_dec = client.post(
        f"/api/agents/actions/{cl388_action['id']}/decision",
        headers={"Authorization": f"Bearer {manager_token}"},
        json={"decision": "approved", "notes": "Verified consumables deduction and approved."},
    )
    assert ok_dec.status_code == 200
    assert ok_dec.json()["status"] == "approved"


def test_admin_and_claims_staff_portals_and_firebase_endpoint(client: TestClient):
    admin_token = _login(client, "admin@ekinsurance.example")
    officer_token = _login(client, "sunil.pawar@ekinsurance.example")
    customer_token = _login(client, "neha.kulkarni@example.com")

    # Customer cannot access Admin or Claims Staff dashboards
    assert client.get("/api/admin/overview", headers={"Authorization": f"Bearer {customer_token}"}).status_code == 403
    assert client.get("/api/admin/claims-summary", headers={"Authorization": f"Bearer {customer_token}"}).status_code == 403

    # Admin overview & rating config
    ov = client.get("/api/admin/overview", headers={"Authorization": f"Bearer {admin_token}"})
    assert ov.status_code == 200
    assert ov.json()["kpis"]["active_policies"] >= 2
    assert "claims_by_status" in ov.json()

    rc = client.get("/api/admin/rating-config", headers={"Authorization": f"Bearer {admin_token}"})
    assert rc.status_code == 200
    assert len(rc.json()["factors"]) >= 10

    # Claims staff summary
    cs = client.get("/api/admin/claims-summary", headers={"Authorization": f"Bearer {officer_token}"})
    assert cs.status_code == 200
    assert cs.json()["authority_limit"] == 100000
    assert cs.json()["kpis"]["sla_pct"] == 94

    # Firebase status & endpoint behavior when unconfigured
    fb_status = client.get("/api/auth/firebase-status")
    assert fb_status.status_code == 200
    fb_res = client.post("/api/auth/firebase", json={"id_token": "dummy-token", "portal": "admin"})
    assert fb_res.status_code in (401, 503)
