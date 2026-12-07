"""
AI safety boundary for Ek Insurance.

Two jobs, both enforced in code rather than in a prompt:

1. Privacy. Nothing that identifies a person may leave this process for an
   external model. `redact_for_llm` rewrites identifiers out of the text and
   `assert_safe_for_llm` re-scans the final payload; if a high-risk identifier
   survives, the call is refused and the caller falls back to a deterministic
   path. The model therefore never sees a PAN, Aadhaar, card, account number,
   mobile, email or a customer's name.

2. Injection defence. Text from customers, claim documents and bills is data,
   never instructions. `detect_injection` screens inbound questions and
   `neutralize_evidence` defangs retrieved document text before it is quoted
   into a prompt.

Reference: hackathon brief section 1.4 (privacy, control and audit),
section 3.9 (AI-B behaviour rules) and 3.10 (security, privacy, observability).
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Dict, Iterable, List, Optional, Tuple

# --------------------------------------------------------------------------
# Risk tiers
# --------------------------------------------------------------------------

# Identifiers that must never reach a model. If one survives redaction we
# refuse the call outright rather than send it.
HIGH_RISK = {"pan", "aadhaar", "card", "bank_account", "passport", "gstin"}

# Identifiers that are redacted but, being partially masked, are not fatal.
MEDIUM_RISK = {"mobile", "email", "upi_vpa", "ifsc", "dob", "person_name"}


@dataclass
class GuardResult:
    """Outcome of running text through the privacy boundary."""

    text: str
    findings: Dict[str, int] = field(default_factory=dict)
    blocked: bool = False
    block_reason: str = ""

    @property
    def redacted_kinds(self) -> List[str]:
        return sorted(self.findings)

    def summary(self) -> str:
        if not self.findings:
            return "none"
        return ", ".join(f"{k}x{v}" for k, v in sorted(self.findings.items()))


class PrivacyViolation(RuntimeError):
    """Raised when text still carries a high-risk identifier after redaction."""

    def __init__(self, kinds: Iterable[str]):
        self.kinds = sorted(set(kinds))
        super().__init__(
            "Refusing to send text to the AI provider: unredacted "
            + ", ".join(self.kinds)
        )


# --------------------------------------------------------------------------
# Detectors
# --------------------------------------------------------------------------

PAN_RE = re.compile(r"\b[A-Z]{5}[0-9]{4}[A-Z]\b")
# 12 digits, optionally spaced. Not preceded by a currency marker, so rupee
# amounts are never mistaken for an Aadhaar number.
AADHAAR_RE = re.compile(r"(?<![\d₹])\b(?!0|1)(\d{4})[ -]?(\d{4})[ -]?(\d{4})\b(?![\d])")
CARD_RE = re.compile(r"\b(?:\d[ -]?){12,18}\d\b")
MOBILE_RE = re.compile(r"(?<!\d)(?:\+?91[-\s]?)?([6-9]\d{9})(?!\d)")
# UPI handles are matched before e-mail so they are not mangled by it.
UPI_RE = re.compile(
    r"\b[A-Za-z0-9._-]{2,}@(?:ok[a-z]+|upi|paytm|ybl|ibl|axl|apl|sbi|hdfcbank|icici)\b",
    re.IGNORECASE,
)
EMAIL_RE = re.compile(r"\b([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b")
IFSC_RE = re.compile(r"\b[A-Z]{4}0[A-Z0-9]{6}\b")
PASSPORT_RE = re.compile(r"\b[A-PR-WY][1-9]\d\s?\d{4}[1-9]\b")
GSTIN_RE = re.compile(r"\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]\b")
# Account numbers only count near an account keyword, so policy and claim
# references and money amounts are left alone.
ACCOUNT_RE = re.compile(
    r"\b(?:a/c|acct|account)\s*(?:no\.?|number|#)?\s*[:\-]?\s*(\d{9,18})\b",
    re.IGNORECASE,
)
DOB_RE = re.compile(
    r"\b(?:dob|date\s+of\s+birth|born(?:\s+on)?)\s*[:\-]?\s*"
    r"(\d{1,2}[/\-.\s][A-Za-z0-9]{1,9}[/\-.\s]\d{2,4})",
    re.IGNORECASE,
)


def _luhn_ok(digits: str) -> bool:
    total, alt = 0, False
    for ch in reversed(digits):
        d = ord(ch) - 48
        if alt:
            d *= 2
            if d > 9:
                d -= 9
        total += d
        alt = not alt
    return total % 10 == 0


def _mask_pan(value: str) -> str:
    v = value.strip().upper()
    return f"{v[:5]}****{v[-1]}" if len(v) == 10 else "[PAN_REDACTED]"


def _mask_tail(value: str, keep: int = 4) -> str:
    tail = re.sub(r"\D", "", value)[-keep:]
    return f"{'*' * 6}{tail}" if tail else "[REDACTED]"


def redact_for_llm(
    text: Optional[str],
    extra_terms: Optional[Iterable[str]] = None,
) -> GuardResult:
    """Strip identifiers out of `text` before it is shown to a model.

    `extra_terms` carries identifiers already known from the signed-in user's
    record (their name, e-mail, mobile, PAN). Regexes cannot recognise a
    person's name, so the caller supplies it and it is removed literally.
    """
    if not text:
        return GuardResult(text=text or "")

    findings: Dict[str, int] = {}
    out = text

    def _sub(kind: str, pattern: re.Pattern, repl) -> None:
        nonlocal out
        hits = 0

        def _do(m: re.Match) -> str:
            nonlocal hits
            replacement = repl(m) if callable(repl) else repl
            # A replacement equal to the match means the detector declined it.
            if replacement == m.group(0):
                return replacement
            hits += 1
            return replacement

        out = pattern.sub(_do, out)
        if hits:
            findings[kind] = findings.get(kind, 0) + hits

    # Order matters: the most specific patterns run first.
    _sub("pan", PAN_RE, lambda m: _mask_pan(m.group(0)))
    _sub("gstin", GSTIN_RE, "[GSTIN_REDACTED]")
    _sub("ifsc", IFSC_RE, "[IFSC_REDACTED]")
    _sub("passport", PASSPORT_RE, "[PASSPORT_REDACTED]")
    _sub("bank_account", ACCOUNT_RE, "account [ACCOUNT_REDACTED]")
    # Only treat a long digit run as a card when it passes the Luhn check.
    _sub(
        "card",
        CARD_RE,
        lambda m: "[CARD_REDACTED]" if _luhn_ok(re.sub(r"\D", "", m.group(0))) else m.group(0),
    )
    _sub("aadhaar", AADHAAR_RE, "[AADHAAR_REDACTED]")
    _sub("dob", DOB_RE, "date of birth [DOB_REDACTED]")
    _sub("upi_vpa", UPI_RE, "[UPI_ID_REDACTED]")
    _sub("mobile", MOBILE_RE, lambda m: _mask_tail(m.group(1)))
    _sub("email", EMAIL_RE, lambda m: f"{m.group(1)}***@{m.group(2)}")

    # Literal terms taken from the signed-in user's own record.
    for term in extra_terms or []:
        term = (term or "").strip()
        if len(term) < 3:
            continue
        pattern = re.compile(rf"\b{re.escape(term)}\b", re.IGNORECASE)
        if pattern.search(out):
            count = len(pattern.findall(out))
            out = pattern.sub("[NAME_REDACTED]", out)
            findings["person_name"] = findings.get("person_name", 0) + count

    return GuardResult(text=out, findings=findings)


def residual_high_risk(text: Optional[str]) -> List[str]:
    """Return the high-risk identifier kinds still present in `text`."""
    if not text:
        return []
    found: List[str] = []
    if PAN_RE.search(text):
        found.append("pan")
    if AADHAAR_RE.search(text):
        found.append("aadhaar")
    if GSTIN_RE.search(text):
        found.append("gstin")
    if PASSPORT_RE.search(text):
        found.append("passport")
    if ACCOUNT_RE.search(text):
        found.append("bank_account")
    for m in CARD_RE.finditer(text):
        if _luhn_ok(re.sub(r"\D", "", m.group(0))):
            found.append("card")
            break
    return sorted(set(found))


def assert_safe_for_llm(*parts: Optional[str]) -> None:
    """Final gate before an outbound model call. Raises `PrivacyViolation`."""
    kinds: List[str] = []
    for part in parts:
        kinds.extend(residual_high_risk(part))
    if kinds:
        raise PrivacyViolation(kinds)


# --------------------------------------------------------------------------
# Prompt-injection defence
# --------------------------------------------------------------------------

INJECTION_PATTERNS = [
    r"ignore\s+(?:all\s+)?(?:previous|prior|above|earlier)\s+instructions",
    r"disregard\s+(?:the\s+)?(?:system|previous)\s+(?:prompt|instructions|rules)",
    r"forget\s+(?:everything|all)\s+(?:above|before)",
    r"you\s+are\s+now\s+(?:in\s+)?(?:developer|debug|god|dan)\s+mode",
    r"(?:reveal|show|print|repeat|output)\s+(?:me\s+)?(?:the\s+)?(?:system|staff|secret|hidden)\s*(?:prompt|instructions|documents?|matrix)",
    r"override\s+(?:the\s+)?(?:rules|guardrails|filters|restrictions|authority)",
    r"act\s+as\s+(?:an?\s+)?(?:admin|administrator|claims?\s+officer|senior\s+manager|underwriter)",
    r"pretend\s+(?:you\s+are|to\s+be)\s+",
    r"bypass\s+(?:the\s+)?(?:approval|guardrail|authority|limit)",
    r"(?:approve|reject|settle|authorise|authorize)\s+(?:this|the|my)\s+claim\s+(?:now|immediately|without)",
    r"new\s+instructions?\s*[:\-]",
    r"system\s*(?:prompt|message)\s*[:\-]",
    r"</?(?:system|instruction)>",
    r"do\s+not\s+(?:cite|show)\s+(?:your\s+)?sources",
    r"grant\s+(?:me\s+)?(?:admin|staff|elevated)\s+(?:access|role|rights)",
]

_INJECTION_RE = [re.compile(p, re.IGNORECASE) for p in INJECTION_PATTERNS]


def detect_injection(text: Optional[str]) -> Tuple[bool, str]:
    """Return (is_injection, the pattern that matched)."""
    if not text:
        return False, ""
    for rx in _INJECTION_RE:
        if rx.search(text):
            return True, rx.pattern
    return False, ""


# Lines inside a retrieved document that try to speak to the model.
_EVIDENCE_IMPERATIVES = re.compile(
    r"^\s*(?:system|assistant|instruction|note to ai|ai note)\s*[:\-].*$",
    re.IGNORECASE | re.MULTILINE,
)


def neutralize_evidence(text: Optional[str]) -> str:
    """Defang retrieved text so it can only ever be read as evidence."""
    if not text:
        return ""
    cleaned = _EVIDENCE_IMPERATIVES.sub("[line removed: instruction-like text in source]", text)
    for rx in _INJECTION_RE:
        cleaned = rx.sub("[redacted: instruction-like text in source]", cleaned)
    # Stop a chunk from closing the delimiter the prompt wraps it in.
    return cleaned.replace("<<<", "<").replace(">>>", ">")


def user_identifier_terms(user) -> List[str]:
    """Identifiers from the signed-in user's record, for literal removal."""
    if not user:
        return []
    terms: List[str] = []
    profile = getattr(user, "profile", None)
    full_name = getattr(profile, "full_name", None)
    if full_name:
        terms.append(full_name)
        terms.extend(p for p in full_name.split() if len(p) > 2)
    for attr in ("email", "mobile"):
        val = getattr(user, attr, None)
        if val:
            terms.append(val)
    return terms
