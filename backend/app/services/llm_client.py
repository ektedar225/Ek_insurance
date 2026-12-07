import json
import re
from typing import Optional
import httpx

from app.config import get_settings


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
    gen_cfg = {"temperature": 0.1}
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
        return data["candidates"][0]["content"]["parts"][0]["text"]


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


async def _dispatch_llm(system_prompt: str, user_prompt: str, json_mode: bool, simulate_offline: Optional[bool]) -> Optional[str]:
    settings = get_settings()
    if simulate_offline is True or settings.ai_simulate_offline:
        raise TimeoutError("AI service simulated offline / timeout")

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
    raw = await _dispatch_llm(system_prompt, user_prompt, json_mode=True, simulate_offline=simulate_offline)
    if not raw:
        return None
    return _extract_json_block(raw)


async def call_llm_text(system_prompt: str, user_prompt: str, simulate_offline: Optional[bool] = None) -> Optional[str]:
    return await _dispatch_llm(system_prompt, user_prompt, json_mode=False, simulate_offline=simulate_offline)
