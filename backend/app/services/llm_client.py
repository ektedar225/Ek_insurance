import json
import logging
import re
from typing import List, Optional, Tuple
import httpx

from app.config import get_settings
from app.services.ai_guard import (
    PrivacyViolation,
    assert_safe_for_llm,
    redact_for_llm,
)

logger = logging.getLogger("ekinsurance.ai")

# Records what the privacy boundary stripped from the most recent outbound
# call, so the caller can store it on the AiInteraction audit row.
_LAST_REDACTIONS: List[str] = []


def last_redactions() -> List[str]:
    """Identifier kinds removed from the most recent outbound model call."""
    return list(_LAST_REDACTIONS)


def _extract_json_block(raw_text: str) -> dict:
    cleaned = raw_text.strip()
    # Strip <think>...</think> reasoning tags if emitted by Nemotron reasoning model
    cleaned = re.sub(r"<think>.*?</think>", "", cleaned, flags=re.DOTALL).strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return json.loads(cleaned)


async def _call_gemini(system_prompt: str, user_prompt: str, json_mode: bool) -> str:
    settings = get_settings()
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.gemini_model}:generateContent?key={settings.gemini_api_key}"
    )
    gen_cfg = {
        "temperature": 0.1,
        # Without an explicit ceiling the 2.5 "thinking" models spend the output
        # budget on internal reasoning and return a sentence cut off mid-word.
        # These tasks are extraction and grounded citation, so thinking is off
        # and the budget is stated outright.
        "maxOutputTokens": 1024,
        "thinkingConfig": {"thinkingBudget": 0},
    }
    if json_mode:
        gen_cfg["responseMimeType"] = "application/json"
    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": gen_cfg,
    }
    async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()
        data = resp.json()
        candidate = data["candidates"][0]
        finish = candidate.get("finishReason")
        if finish not in (None, "STOP"):
            # MAX_TOKENS, SAFETY and friends leave a partial answer. Treat it as
            # no answer so the caller falls back deterministically rather than
            # showing a truncated fragment.
            raise RuntimeError(f"Gemini returned an incomplete response (finishReason={finish}).")
        parts = candidate.get("content", {}).get("parts", [])
        text = "".join(part.get("text", "") for part in parts)
        if not text.strip():
            raise RuntimeError("Gemini returned an empty response.")
        return text


async def _call_nemotron(system_prompt: str, user_prompt: str, json_mode: bool) -> str:
    settings = get_settings()
    headers = {
        "Authorization": f"Bearer {settings.nemotron_api_key}",
        "Content-Type": "application/json",
    }
    sys_msg = system_prompt + (" Return strictly valid JSON only." if json_mode else "")
    payload = {
        "model": settings.nemotron_model,
        "temperature": 0.1,
        "max_tokens": 1024,
        "messages": [
            {"role": "system", "content": sys_msg},
            {"role": "user", "content": user_prompt},
        ],
    }
    async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
        resp = await client.post(settings.nemotron_base_url, headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()
        content = data["choices"][0]["message"]["content"]
        return re.sub(r"<think>.*?</think>", "", content, flags=re.DOTALL).strip()


async def _call_openai(system_prompt: str, user_prompt: str, json_mode: bool) -> str:
    settings = get_settings()
    headers = {"Authorization": f"Bearer {settings.openai_api_key}"}
    payload = {
        "model": settings.openai_model,
        "temperature": 0.1,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
        resp = await client.post("https://api.openai.com/v1/chat/completions", headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"]


def _apply_privacy_boundary(system_prompt: str, user_prompt: str) -> Tuple[str, str]:
    """Redact identifiers, then refuse the call if any high-risk one survives.

    Every outbound model call passes through here, so a new caller cannot
    leak personal data by forgetting to mask it first.
    """
    global _LAST_REDACTIONS

    sys_res = redact_for_llm(system_prompt)
    usr_res = redact_for_llm(user_prompt)

    kinds = sorted(set(sys_res.redacted_kinds) | set(usr_res.redacted_kinds))
    _LAST_REDACTIONS = kinds
    if kinds:
        logger.info("AI privacy boundary redacted: %s", ", ".join(kinds))

    # Raises PrivacyViolation, which callers treat as "model unavailable"
    # and answer from the deterministic path instead.
    assert_safe_for_llm(sys_res.text, usr_res.text)
    return sys_res.text, usr_res.text


async def _dispatch_llm(system_prompt: str, user_prompt: str, json_mode: bool, simulate_offline: Optional[bool]) -> Optional[str]:
    settings = get_settings()
    if simulate_offline is True or settings.ai_simulate_offline:
        raise TimeoutError("AI service simulated offline / timeout")

    system_prompt, user_prompt = _apply_privacy_boundary(system_prompt, user_prompt)

    order = []
    primary = (settings.llm_provider or "gemini").lower()
    if primary == "nemotron":
        order = ["nemotron", "gemini", "openai"]
    elif primary == "openai":
        order = ["openai", "gemini", "nemotron"]
    else:
        order = ["gemini", "nemotron", "openai"]

    last_err = None
    for provider in order:
        try:
            if provider == "gemini" and settings.gemini_api_key:
                return await _call_gemini(system_prompt, user_prompt, json_mode)
            if provider == "nemotron" and settings.nemotron_api_key:
                return await _call_nemotron(system_prompt, user_prompt, json_mode)
            if provider == "openai" and settings.openai_api_key:
                return await _call_openai(system_prompt, user_prompt, json_mode)
        except Exception as exc:
            last_err = exc
            continue

    if last_err:
        raise last_err
    return None


async def call_llm_json(system_prompt: str, user_prompt: str, simulate_offline: Optional[bool] = None) -> Optional[dict]:
    """Ask for JSON, and retry once with a stricter instruction if it is malformed.

    A second malformed reply raises, so the caller falls back deterministically.
    """
    raw = await _dispatch_llm(system_prompt, user_prompt, json_mode=True, simulate_offline=simulate_offline)
    if not raw:
        return None
    try:
        return _extract_json_block(raw)
    except (json.JSONDecodeError, ValueError):
        logger.warning("Malformed JSON from model; retrying once.")

    retry_system = (
        system_prompt
        + "\n\nYour previous reply was not valid JSON. Reply with a single valid "
        "JSON object and nothing else: no prose, no code fences, no comments."
    )
    raw_retry = await _dispatch_llm(retry_system, user_prompt, json_mode=True, simulate_offline=simulate_offline)
    if not raw_retry:
        return None
    return _extract_json_block(raw_retry)


async def call_llm_text(system_prompt: str, user_prompt: str, simulate_offline: Optional[bool] = None) -> Optional[str]:
    return await _dispatch_llm(system_prompt, user_prompt, json_mode=False, simulate_offline=simulate_offline)
