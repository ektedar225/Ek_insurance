from datetime import date, datetime
from typing import Any, List, Optional
from pydantic import BaseModel, Field


class MemberInput(BaseModel):
    relationship: str = Field(..., description="self, spouse, or child")
    age: int = Field(..., ge=0, le=120)
    name: Optional[str] = None
    dob: Optional[date] = None
    age_days: Optional[int] = None


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=200)
    dob: date
    mobile: str
    email: str
    pan: str
    pin_code: str
    city: Optional[str] = "Pune"
    password: str
    confirm_password: str
    otp_code: Optional[str] = "123456"
    terms_accepted: bool
    kyc_consent: bool
    renewal_reminders_opt_in: bool = True


class LoginRequest(BaseModel):
    identifier: str  # email or mobile
    password: str


class UserSummary(BaseModel):
    id: int
    role: str
    email: str
    mobile: str
    full_name: str
    pan_masked: Optional[str] = None
    pin_code: Optional[str] = None
    city: Optional[str] = None
    dob: Optional[date] = None
    kyc_status: Optional[str] = None
    otp_verified: Optional[bool] = None


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserSummary


class FirebaseAuthRequest(BaseModel):
    id_token: str
    portal: str = "customer"  # customer, admin, claims_staff


class FirebaseRegisterRequest(BaseModel):
    id_token: str
    full_name: str = Field(..., min_length=2, max_length=200)
    dob: date
    mobile: str
    pan: str
    pin_code: str
    city: Optional[str] = "Pune"
    otp_verified: bool = True
    terms_accepted: bool
    kyc_consent: bool
    renewal_reminders_opt_in: bool = True


class CreateStaffUserRequest(BaseModel):
    email: str
    full_name: str
    mobile: str = "+919876543999"
    role: str = "claims_officer"


class UpdateUserRoleRequest(BaseModel):
    role: str
    status: Optional[str] = None


class UpdateRatingFactorRequest(BaseModel):
    value: float


class QuotePreviewRequest(BaseModel):
    plan_id: str
    sum_insured: int
    members: List[MemberInput]
    addons: List[str] = []
    pin_code: str = "411013"


class SaveQuoteRequest(QuotePreviewRequest):
    pass


class ProposalMemberInput(BaseModel):
    name: str
    age: int
    dob: Optional[date] = None
    relationship: str  # self, spouse, child
    has_condition: bool = False
    condition_details: Optional[str] = None
    condition_since: Optional[str] = None
    age_days: Optional[int] = None


class CreateProposalRequest(BaseModel):
    quote_id: Optional[int] = None
    plan_id: str
    sum_insured: int
    addons: List[str] = []
    members: List[ProposalMemberInput]
    nominee_name: str
    nominee_relationship: str
    nominee_share: int = 100
    address: str
    truth_declared: bool = True
    wording_acknowledged: bool = True


class UnderwriterDecisionRequest(BaseModel):
    decision: str  # Accepted or Declined
    notes: str = ""


class PaymentRequest(BaseModel):
    proposal_id: int
    method: str  # upi, card, net_banking
    method_detail: Optional[str] = None
    idempotency_key: str
    simulate_outcome: Optional[str] = "success"  # success or fail


class CancelPolicyRequest(BaseModel):
    reason: Optional[str] = "Free-look cancellation"


class EndorsePolicyRequest(BaseModel):
    address: Optional[str] = None
    nominee_name: Optional[str] = None
    nominee_relationship: Optional[str] = None
    nominee_share: Optional[int] = None


class CreateClaimRequest(BaseModel):
    policy_id: int
    member_id: int
    hospital: str
    admission_date: date
    mode: str = "cashless"
    estimate: float
    consumables_amount: float = 0.0
    procedure_name: str = "In-patient hospitalization"


class ClaimDecisionRequest(BaseModel):
    decision: str  # Approved, Rejected, Referred for Medical Review
    approved_amount: Optional[float] = None
    notes: str = ""


class AdvisorRequest(BaseModel):
    query: str
    simulate_offline: Optional[bool] = None


class AdvisorRecommendation(BaseModel):
    planId: str
    insurer: str
    planName: str
    annualPremium: int
    reason: str
    withinBudget: bool
    flags: List[str] = []


class ExcludedPlanInfo(BaseModel):
    planName: str
    why: str


class AdvisorResponse(BaseModel):
    interpretedRequirement: str
    members: List[int] = []
    coverAmount: Optional[int] = None
    budget: Optional[int] = None
    recommendations: List[AdvisorRecommendation] = []
    excludedPlans: List[ExcludedPlanInfo] = []
    clarifyingQuestion: Optional[str] = None
    disclaimer: str = (
        "Guidance only. Premiums are indicative until purchase, and no plan can promise that a claim will be paid."
    )
    fallbackUsed: bool = False


class KnowledgeAskRequest(BaseModel):
    question: str
    plan_id: Optional[str] = None
    policy_id: Optional[int] = None
    doc_type: Optional[str] = None
    conversation_history: List[dict] = []
    simulate_offline: Optional[bool] = None


class KnowledgeSource(BaseModel):
    document: str
    section: str
    version: str


class RetrievedChunkInfo(BaseModel):
    document: str
    section: str
    version: str
    score: float
    excerpt: str


class KnowledgeAskResponse(BaseModel):
    answer: str
    confidence: str  # HIGH, MEDIUM, LOW
    sources: List[KnowledgeSource] = []
    followUpRequired: bool = False
    retrievedChunks: List[RetrievedChunkInfo] = []
    appliedFilters: dict = {}


class AgentRunRequest(BaseModel):
    goal: str
    claim_id: Optional[int] = None
    policy_id: Optional[int] = None
    simulate_unsafe_approve: bool = False


class AgentActionDecisionRequest(BaseModel):
    decision: str  # approved or rejected
    notes: str = ""


class AgentToggleRequest(BaseModel):
    agent_name: str = "ALL"
    is_paused: bool
