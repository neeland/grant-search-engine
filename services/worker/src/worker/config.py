from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql://grants:grants_dev_password@localhost:5432/grants"
    app_url: str = "http://localhost:3000"

    storage_backend: str = "local"
    local_storage_dir: str = "/tmp/grantatlas-storage"
    gcs_bucket: str = ""

    mail_provider: str = "smtp"
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    resend_api_key: str = ""
    email_from: str = "GrantAtlas <noreply@example.org>"

    llm_api_key: str = ""
    llm_base_url: str = "https://api.openai.com/v1"
    llm_extract_model: str = "gpt-4o-mini"
    embedding_model: str = "text-embedding-3-small"
    embedding_dim: int = 1536
    ingest_max_tokens_per_run: int = 250_000

    worker_user_agent: str = "GrantAtlasBot/1.0 (+https://example.org/bot)"
    worker_per_domain_delay_seconds: float = 1.5
    worker_request_timeout_seconds: float = 25.0
    worker_max_response_bytes: int = 8 * 1024 * 1024
    worker_enable_playwright: bool = False
    worker_auto_publish_threshold: float = 0.98
