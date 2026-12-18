"""Application settings, loaded from environment / backend/.env."""
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    ENVIRONMENT: str = "development"
    DATABASE_URL: str
    # Optional Postgres schema (used by the test-suite to stay away from real tables).
    DB_SCHEMA: str | None = None

    JWT_SECRET: str
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_DAYS: int = 7

    CORS_ORIGINS: str = "http://localhost:3000"
    FRONTEND_URL: str = "http://localhost:3000"
    PUBLIC_BASE_URL: str = "http://localhost:8000"

    # Auth
    GOOGLE_CLIENT_ID: str = ""
    ALLOW_DEV_LOGIN: bool = False
    ADMIN_EMAILS: str = ""

    # Payments
    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""
    RAZORPAY_WEBHOOK_SECRET: str = ""
    PENDING_PAYMENT_EXPIRY_MINUTES: int = 30

    # Delivery
    DELIVERY_PROVIDER: str = "google"  # google | osrm | none
    GOOGLE_MAPS_API_KEY: str = ""
    OSRM_BASE_URL: str = "https://router.project-osrm.org"
    NOMINATIM_BASE_URL: str = "https://nominatim.openstreetmap.org"

    # Catalogue discovery
    GSMARENA_API_BASE_URL: str = "https://api.api.sh"
    GSMARENA_API_KEY: str = ""
    CATALOGUE_SYNC_ENABLED: bool = True
    CATALOGUE_SYNC_HOUR_UTC: int = 21  # 02:30 IST
    CATALOGUE_SYNC_MAX_DETAILS: int = 25
    CRON_SECRET: str = ""

    # Uploads / email
    CLOUDINARY_URL: str = ""
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = ""

    RATE_LIMIT_DEFAULT: str = "240/minute"
    RATE_LIMIT_ENABLED: bool = True
    SCHEDULER_ENABLED: bool = True

    @property
    def sqlalchemy_url(self) -> str:
        url = self.DATABASE_URL.strip()
        for prefix in ("postgresql://", "postgres://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        return url

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() in ("production", "prod")

    @property
    def dev_login_enabled(self) -> bool:
        return bool(self.ALLOW_DEV_LOGIN) and not self.is_production

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def admin_emails(self) -> set[str]:
        return {e.strip().lower() for e in self.ADMIN_EMAILS.split(",") if e.strip()}

    @property
    def razorpay_configured(self) -> bool:
        return bool(self.RAZORPAY_KEY_ID and self.RAZORPAY_KEY_SECRET)

    @property
    def smtp_configured(self) -> bool:
        return bool(self.SMTP_HOST and self.SMTP_FROM)


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]


settings = get_settings()
