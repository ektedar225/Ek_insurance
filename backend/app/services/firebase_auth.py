import time
from typing import Dict, Tuple

import httpx
import jwt
from cryptography.x509 import load_pem_x509_certificate
from fastapi import HTTPException, status

from app.config import get_settings

GOOGLE_CERTS_URL = (
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"
)

_certs_cache: Tuple[float, Dict[str, str]] = (0.0, {})


async def _get_google_public_certs() -> Dict[str, str]:
    global _certs_cache
    expires_at, cached = _certs_cache
    now = time.time()
    if cached and now < expires_at:
        return cached

    async with httpx.AsyncClient(timeout=5.0) as client:
        resp = await client.get(GOOGLE_CERTS_URL)
        resp.raise_for_status()
        certs = resp.json()
        # Cache for 1 hour by default
        _certs_cache = (now + 3600, certs)
        return certs


async def verify_firebase_id_token(id_token: str) -> dict:
    """Verify a Firebase Auth ID token against Google's public securetoken X.509 certificates."""
    settings = get_settings()
    project_id = settings.firebase_project_id.strip()
    if not project_id:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="FIREBASE_PROJECT_ID is not configured on the backend.",
        )

    try:
        header = jwt.get_unverified_header(id_token)
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=401, detail=f"Malformed Firebase token: {exc}")

    kid = header.get("kid")
    if not kid:
        raise HTTPException(status_code=401, detail="Firebase token missing key id (kid).")

    certs = await _get_google_public_certs()
    pem = certs.get(kid)
    if not pem:
        raise HTTPException(status_code=401, detail="Unable to find matching Google public key for Firebase token.")

    cert_obj = load_pem_x509_certificate(pem.encode("utf-8"))
    public_key = cert_obj.public_key()

    try:
        decoded = jwt.decode(
            id_token,
            key=public_key,
            algorithms=["RS256"],
            audience=project_id,
            issuer=f"https://securetoken.google.com/{project_id}",
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Firebase session expired. Please sign in again.")
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=401, detail=f"Invalid Firebase token: {exc}")

    if not decoded.get("sub") or not decoded.get("email"):
        raise HTTPException(status_code=401, detail="Firebase token missing required subject or email claim.")

    return decoded
