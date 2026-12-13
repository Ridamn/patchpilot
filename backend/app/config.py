from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    app_env: str = "development"
    github_webhook_secret: str
    workspace_base_dir: Path = ROOT_DIR / "tmp" / "workspaces"
    github_token: str | None = None
    database_url: str
    redis_url: str
    gemini_api_key: str
    llm_model: str = "gemini-3.5-flash-lite"

    model_config = SettingsConfigDict(
        env_file=ROOT_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()