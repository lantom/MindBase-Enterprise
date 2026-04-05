from pydantic_settings import BaseSettings, SettingsConfigDict
from functools import lru_cache


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql://mindbase:mindbase@localhost:5432/mindbase"
    api_key: str = "dev-mindbase-key"
    hermes_api_url: str = "http://127.0.0.1:8642"
    hermes_mcp_url: str = "http://127.0.0.1:3000/mcp"
    llm_provider: str = "anthropic"
    llm_model: str = "claude-opus-4-6"
    llm_api_key: str = ""
    llm_endpoint: str = ""
    embedding_provider: str = "ollama"
    embedding_model: str = "nomic-embed-text"
    embedding_url: str = "http://localhost:11434"
    telegram_token: str = ""
    teams_app_id: str = ""
    teams_app_password: str = ""
    entra_tenant_id: str = ""
    observer_interval_seconds: int = 300
    log_level: str = "INFO"


@lru_cache
def get_settings() -> Settings:
    return Settings()
