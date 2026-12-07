from functools import lru_cache
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_name: str = "SecureShield"
    environment: str = "development"
    database_url: str = "sqlite:///./ek_insurance.db"
    secret_key: str = "ek-insurance-dev-jwt-secret-change-in-prod-2026"
    pan_encryption_key: str = "z_9p0wX3kV5R8mN2qT7yL4bH6cJ1dF9sA2eG5iK8oM0="
    access_token_expire_minutes: int = 720
    tax_rate: str = "0.00"
    online_discount_rate: str = "0.05"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    nemotron_api_key: str = ""
    nemotron_model: str = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning"
    nemotron_base_url: str = "https://integrate.api.nvidia.com/v1/chat/completions"
    llm_provider: str = "gemini"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    ai_timeout_seconds: float = 8.0
    ai_simulate_offline: bool = False
    firebase_project_id: str = ""
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:8000"

    model_config = {
        "env_file": ".env",
        "extra": "ignore",
    }


@lru_cache
def get_settings() -> Settings:
    return Settings()
