from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.routers import admin, agents, ai, audit, auth, claims, knowledge, payments, plans, policies, proposals
from app.seed import seed_all

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_all(db, force_reset=False)
    finally:
        db.close()
    yield


app = FastAPI(
    title="SecureShield API",
    description="Python FastAPI backend for SecureShield Marketplace",
    version="1.0.0",
    lifespan=lifespan,
)

origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(plans.router)
app.include_router(proposals.router)
app.include_router(payments.router)
app.include_router(policies.router)
app.include_router(claims.router)
app.include_router(ai.router)
app.include_router(knowledge.router)
app.include_router(agents.router)
app.include_router(admin.router)
app.include_router(audit.router)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "app": settings.app_name,
        "backend": "python-fastapi",
        "llm_provider": settings.llm_provider,
        "llm_configured": bool(settings.gemini_api_key or settings.nemotron_api_key or settings.openai_api_key),
    }
