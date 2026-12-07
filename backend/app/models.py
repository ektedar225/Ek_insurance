from datetime import date, datetime
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    role = Column(String(40), nullable=False, default="customer")  # customer, claims_officer, senior_claims_manager, underwriter, admin
    email = Column(String(255), unique=True, nullable=False, index=True)
    mobile = Column(String(20), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    status = Column(String(30), nullable=False, default="active")
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    profile = relationship("CustomerProfile", back_populates="user", uselist=False)


class CustomerProfile(Base):
    __tablename__ = "customer_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    full_name = Column(String(200), nullable=False)
    dob = Column(Date, nullable=False)
    pan_encrypted = Column(Text, nullable=False)
    pan_masked = Column(String(20), nullable=False)
    pin_code = Column(String(10), nullable=False)
    city = Column(String(100), nullable=False, default="Pune")
    kyc_status = Column(String(30), nullable=False, default="Verified")
    otp_verified = Column(Boolean, nullable=False, default=True)
    renewal_reminders_opt_in = Column(Boolean, nullable=False, default=True)
    consent_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="profile")


class Insurer(Base):
    __tablename__ = "insurers"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(20), unique=True, nullable=False)
    name = Column(String(120), nullable=False)

    plans = relationship("Plan", back_populates="insurer")


class Plan(Base):
    __tablename__ = "plans"

    id = Column(String(20), primary_key=True)  # e.g. OR-CB, OR-CP, BG-FS, HL-PH
    insurer_id = Column(Integer, ForeignKey("insurers.id"), nullable=False)
    product_line = Column(String(30), nullable=False, default="health")
    name = Column(String(120), nullable=False)
    room_rent_rule = Column(String(120), nullable=False)
    copay_pct = Column(Integer, nullable=False, default=0)
    ped_waiting_months = Column(Integer, nullable=False, default=36)
    initial_waiting_days = Column(Integer, nullable=False, default=30)
    restoration = Column(String(80), nullable=False)
    maternity_cover = Column(String(120), nullable=False)
    maternity_included = Column(Boolean, nullable=False, default=False)
    cashless_hospitals = Column(Integer, nullable=False)
    claim_settlement_ratio = Column(Integer, nullable=False)
    is_popular = Column(Boolean, nullable=False, default=False)
    highlights = Column(Text, nullable=False, default="")
    status = Column(String(30), nullable=False, default="active")

    insurer = relationship("Insurer", back_populates="plans")
    rating_bases = relationship("RatingBase", back_populates="plan")


class RatingBase(Base):
    __tablename__ = "rating_bases"
    __table_args__ = (UniqueConstraint("plan_id", "sum_insured", name="uq_plan_cover"),)

    id = Column(Integer, primary_key=True, index=True)
    plan_id = Column(String(20), ForeignKey("plans.id"), nullable=False)
    sum_insured = Column(Integer, nullable=False)  # 500000, 1000000, 2000000
    base_premium = Column(Numeric(12, 2), nullable=False)

    plan = relationship("Plan", back_populates="rating_bases")


class RatingFactor(Base):
    __tablename__ = "rating_factors"

    id = Column(Integer, primary_key=True, index=True)
    factor_type = Column(String(30), nullable=False)  # family, age_band, addon, tax, discount
    key = Column(String(60), nullable=False)
    label = Column(String(120), nullable=False)
    value = Column(Numeric(12, 4), nullable=False)
    version = Column(String(20), nullable=False, default="2026.1")


class Quote(Base):
    __tablename__ = "quotes"

    id = Column(Integer, primary_key=True, index=True)
    quote_ref = Column(String(40), unique=True, nullable=False, index=True)
    customer_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    plan_id = Column(String(20), ForeignKey("plans.id"), nullable=False)
    sum_insured = Column(Integer, nullable=False)
    members_json = Column(Text, nullable=False)
    addons_json = Column(Text, nullable=False, default="[]")
    pin_code = Column(String(10), nullable=False, default="411013")
    base_premium = Column(Numeric(12, 2), nullable=False)
    family_factor = Column(Numeric(6, 2), nullable=False)
    age_factor = Column(Numeric(6, 2), nullable=False)
    plan_premium = Column(Numeric(12, 2), nullable=False)
    online_discount = Column(Numeric(12, 2), nullable=False)
    addons_total = Column(Numeric(12, 2), nullable=False)
    taxes = Column(Numeric(12, 2), nullable=False)
    total_payable = Column(Numeric(12, 2), nullable=False)
    valid_till = Column(Date, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Proposal(Base):
    __tablename__ = "proposals"

    id = Column(Integer, primary_key=True, index=True)
    proposal_no = Column(String(40), unique=True, nullable=False)
    quote_id = Column(Integer, ForeignKey("quotes.id"), nullable=True)
    customer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    plan_id = Column(String(20), ForeignKey("plans.id"), nullable=False)
    sum_insured = Column(Integer, nullable=False)
    addons_json = Column(Text, nullable=False, default="[]")
    total_payable = Column(Numeric(12, 2), nullable=False)
    status = Column(String(30), nullable=False)  # Accepted, Referred, Declined, Issued
    underwriting_reason = Column(Text, nullable=False)
    underwriting_checks_json = Column(Text, nullable=False, default="[]")
    nominee_name = Column(String(150), nullable=False)
    nominee_relationship = Column(String(60), nullable=False)
    nominee_share = Column(Integer, nullable=False, default=100)
    address = Column(Text, nullable=False)
    truth_declared = Column(Boolean, nullable=False, default=True)
    wording_acknowledged = Column(Boolean, nullable=False, default=True)
    decided_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    decision_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    members = relationship("ProposalMember", back_populates="proposal", cascade="all, delete-orphan")


class ProposalMember(Base):
    __tablename__ = "proposal_members"

    id = Column(Integer, primary_key=True, index=True)
    proposal_id = Column(Integer, ForeignKey("proposals.id"), nullable=False)
    name = Column(String(150), nullable=False)
    age = Column(Integer, nullable=False)
    dob = Column(Date, nullable=True)
    relationship_type = Column(String(40), nullable=False)  # self, spouse, child
    has_condition = Column(Boolean, nullable=False, default=False)
    condition_details = Column(String(255), nullable=True)
    condition_since = Column(String(40), nullable=True)
    underwriting_status = Column(String(30), nullable=False, default="Accepted")

    proposal = relationship("Proposal", back_populates="members")


class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, index=True)
    payment_ref = Column(String(50), unique=True, nullable=False)
    proposal_id = Column(Integer, ForeignKey("proposals.id"), nullable=False)
    customer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    method = Column(String(40), nullable=False)  # upi, card, net_banking
    method_detail = Column(String(120), nullable=True)
    amount = Column(Numeric(12, 2), nullable=False)
    status = Column(String(30), nullable=False)  # Succeeded, Failed
    failure_reason = Column(String(255), nullable=True)
    idempotency_key = Column(String(120), unique=True, nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Policy(Base):
    __tablename__ = "policies"

    id = Column(Integer, primary_key=True, index=True)
    policy_no = Column(String(40), unique=True, nullable=False, index=True)
    plan_id = Column(String(20), ForeignKey("plans.id"), nullable=False)
    customer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    proposal_id = Column(Integer, ForeignKey("proposals.id"), nullable=True)
    sum_insured = Column(Integer, nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    customer_since = Column(Date, nullable=False)
    premium_paid = Column(Numeric(12, 2), nullable=False)
    addons_json = Column(Text, nullable=False, default="[]")
    status = Column(String(30), nullable=False, default="Active")  # Active, Cancelled, Expired
    free_look_end = Column(Date, nullable=False)
    wording_version = Column(String(20), nullable=False)
    nominee_name = Column(String(150), nullable=False)
    nominee_relationship = Column(String(60), nullable=False)
    nominee_share = Column(Integer, nullable=False, default=100)
    address = Column(Text, nullable=False, default="Pune, Maharashtra")
    refund_amount = Column(Numeric(12, 2), nullable=True)
    cancelled_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    members = relationship("PolicyMember", back_populates="policy", cascade="all, delete-orphan")


class PolicyMember(Base):
    __tablename__ = "policy_members"

    id = Column(Integer, primary_key=True, index=True)
    policy_id = Column(Integer, ForeignKey("policies.id"), nullable=False)
    name = Column(String(150), nullable=False)
    age = Column(Integer, nullable=False)
    dob = Column(Date, nullable=True)
    relationship_type = Column(String(40), nullable=False)
    declared_conditions = Column(String(255), nullable=True)

    policy = relationship("Policy", back_populates="members")


class Claim(Base):
    __tablename__ = "claims"

    id = Column(Integer, primary_key=True, index=True)
    claim_no = Column(String(40), unique=True, nullable=False, index=True)
    policy_id = Column(Integer, ForeignKey("policies.id"), nullable=False)
    customer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    member_id = Column(Integer, ForeignKey("policy_members.id"), nullable=False)
    hospital = Column(String(200), nullable=False)
    admission_date = Column(Date, nullable=False)
    estimate = Column(Numeric(12, 2), nullable=False)
    consumables_amount = Column(Numeric(12, 2), nullable=False, default=0)
    procedure_name = Column(String(150), nullable=False, default="In-patient hospitalization")
    mode = Column(String(30), nullable=False, default="cashless")  # cashless, reimbursement
    status = Column(String(40), nullable=False, default="Intimated")  # Intimated, Documents complete, Eligibility check, Decided
    decision = Column(String(40), nullable=True)  # Approved, Rejected, Referred for Medical Review
    approved_amount = Column(Numeric(12, 2), nullable=True)
    decision_notes = Column(Text, nullable=True)
    decided_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    decided_at = Column(DateTime, nullable=True)
    intimated_at = Column(Date, nullable=False)
    docs_completed_at = Column(Date, nullable=True)
    eligibility_checked_at = Column(Date, nullable=True)
    eligibility_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    documents = relationship("ClaimDocument", back_populates="claim", cascade="all, delete-orphan")


class ClaimDocument(Base):
    __tablename__ = "claim_documents"

    id = Column(Integer, primary_key=True, index=True)
    claim_id = Column(Integer, ForeignKey("claims.id"), nullable=False)
    doc_type = Column(String(60), nullable=False)  # ID card, Doctor's advice, Cost estimate, Discharge summary
    file_name = Column(String(255), nullable=True)
    status = Column(String(30), nullable=False, default="Pending")  # Received, Pending, Due after discharge
    uploaded_at = Column(DateTime, nullable=True)

    claim = relationship("Claim", back_populates="documents")


class KnowledgeDocument(Base):
    __tablename__ = "knowledge_documents"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    doc_type = Column(String(60), nullable=False)  # Policy wording, Guide, Procedure, Policy
    product_line = Column(String(40), nullable=False, default="health")
    plan_id = Column(String(20), ForeignKey("plans.id"), nullable=True)
    plan_name = Column(String(120), nullable=True)
    version = Column(String(30), nullable=False)
    effective_date = Column(Date, nullable=False)
    superseded_on = Column(Date, nullable=True)
    audience = Column(String(30), nullable=False, default="Customer")  # Customer, Staff
    status = Column(String(30), nullable=False, default="Indexed")
    source_file = Column(String(255), nullable=False)
    raw_content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    chunks = relationship("DocumentChunk", back_populates="document", cascade="all, delete-orphan")


class DocumentChunk(Base):
    __tablename__ = "document_chunks"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("knowledge_documents.id"), nullable=False)
    section = Column(String(200), nullable=False)
    chunk_text = Column(Text, nullable=False)
    embedding_json = Column(Text, nullable=False)
    token_count = Column(Integer, nullable=False)

    document = relationship("KnowledgeDocument", back_populates="chunks")


class AiInteraction(Base):
    __tablename__ = "ai_interactions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    module = Column(String(20), nullable=False)  # AI-A, AI-B
    question_masked = Column(Text, nullable=False)
    response_json = Column(Text, nullable=False)
    sources_json = Column(Text, nullable=False, default="[]")
    confidence = Column(String(20), nullable=True)
    latency_ms = Column(Integer, nullable=False, default=0)
    # Identifier kinds the privacy boundary stripped before the model saw the
    # text (e.g. ["pan","mobile"]), and whether the request was refused.
    redactions_json = Column(Text, nullable=False, default="[]")
    blocked_reason = Column(String(120), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class AgentAction(Base):
    __tablename__ = "agent_actions"

    id = Column(Integer, primary_key=True, index=True)
    agent = Column(String(60), nullable=False)
    tool = Column(String(80), nullable=False)
    claim_id = Column(Integer, ForeignKey("claims.id"), nullable=True)
    policy_id = Column(Integer, ForeignKey("policies.id"), nullable=True)
    input_json = Column(Text, nullable=False)
    output_json = Column(Text, nullable=False)
    reason = Column(Text, nullable=False)
    confidence = Column(Numeric(4, 2), nullable=False, default=0.90)
    proposed_amount = Column(Numeric(12, 2), nullable=True)
    required_authority = Column(String(60), nullable=True)
    status = Column(String(30), nullable=False)  # proposed, approved, rejected, executed, blocked
    guardrail_ref = Column(String(20), nullable=True)
    approver_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    approver_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class AgentConfig(Base):
    __tablename__ = "agent_configs"

    id = Column(Integer, primary_key=True, index=True)
    agent_name = Column(String(60), unique=True, nullable=False)  # ALL, intake, eligibility, renewal
    is_paused = Column(Boolean, nullable=False, default=False)
    updated_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    actor_label = Column(String(120), nullable=False)
    action = Column(String(80), nullable=False)
    entity = Column(String(60), nullable=False)
    entity_id = Column(String(80), nullable=False)
    details = Column(Text, nullable=False, default="")
    at = Column(DateTime, default=datetime.utcnow, nullable=False)
