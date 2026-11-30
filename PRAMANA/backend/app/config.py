import secrets

from pydantic_settings import BaseSettings

_WEAK_SECRET_MARKERS = (
    "change-me", "changeme", "supersecret", "do-not-use", "do_not_use",
    "placeholder", "your-secret", "secret-key", "example", "password",
)
_DEFAULT_MINIO_VALUES = {"minioadmin", "minioadminpassword"}


class Settings(BaseSettings):
    PROJECT_NAME: str = "PRAMANA API"

    # ENV: "development" (default) or "production"
    ENV: str = "development"
    # Demo mode must be switched on explicitly. Never enable it in production.
    DEMO_MODE: bool = False
    OTP_MAX_ATTEMPTS: int = 5

    SECRET_KEY: str = ""  # empty = random per-start key in development; required in production
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # Use SQLite for local demo development, can be overridden
    DATABASE_URL: str = "sqlite:///./pramana.db"

    # File Storage
    MAX_EVIDENCE_FILES_PER_CASE: int = 5

    # MinIO Storage
    MINIO_ENDPOINT: str = "127.0.0.1:9000"
    MINIO_ACCESS_KEY: str = "minioadmin"
    MINIO_SECRET_KEY: str = "minioadminpassword"
    MINIO_BUCKET: str = "pramana-evidence"
    MINIO_SECURE: bool = False

    # Evidence storage backend: "minio" (default) or "local" (persistent folder on disk)
    STORAGE_BACKEND: str = "minio"
    # Used when STORAGE_BACKEND=local. Keep it OUTSIDE the Git repository.
    # If empty, the local backend uses ~/pramana-evidence
    EVIDENCE_STORAGE_DIR: str = ""

    class Config:
        env_file = ".env"


settings = Settings()


_KNOWN_DEFAULT_SECRET = "supersecretkey-for-prototype-only-do-not-use-in-production"
_PRODUCTION_ENVS = ("production", "prod")
_DEVELOPMENT_ENVS = ("development", "dev", "local", "test", "testing")


def _env_name(s: Settings) -> str:
    return (s.ENV or "").strip().lower()


def is_production(s: Settings) -> bool:
    return _env_name(s) in _PRODUCTION_ENVS


def validate_production_settings(s: Settings) -> None:
    """Fail closed: unknown ENV values and unsafe production settings stop startup."""
    env = _env_name(s)
    if env not in _PRODUCTION_ENVS and env not in _DEVELOPMENT_ENVS:
        raise RuntimeError("Unknown ENV value. Use 'development' or 'production'.")
    if env not in _PRODUCTION_ENVS:
        return

    problems = []
    key = (s.SECRET_KEY or "").strip()
    if not key:
        problems.append("SECRET_KEY is empty")
    elif len(key) < 32:
        problems.append("SECRET_KEY is shorter than 32 characters")
    elif key == _KNOWN_DEFAULT_SECRET or any(m in key.lower() for m in _WEAK_SECRET_MARKERS):
        problems.append("SECRET_KEY looks like a placeholder or default value")
    elif len(set(key)) < 10:
        problems.append("SECRET_KEY has too little variety (weak)")

    if s.DEMO_MODE:
        problems.append("DEMO_MODE must be false in production")

    minio_keys = [(s.MINIO_ACCESS_KEY or "").strip(), (s.MINIO_SECRET_KEY or "").strip()]
    if any(not k for k in minio_keys):
        problems.append("MinIO credentials are empty")
    elif any(k.lower() in _DEFAULT_MINIO_VALUES for k in minio_keys):
        problems.append("MinIO is using default credentials")

    if problems:
        raise RuntimeError("Unsafe production configuration: " + "; ".join(problems))


def apply_development_defaults(s: Settings) -> None:
    """Development only: no secret configured -> random per-start key (never a known default)."""
    if not is_production(s) and not (s.SECRET_KEY or "").strip():
        s.SECRET_KEY = secrets.token_urlsafe(48)


validate_production_settings(settings)
apply_development_defaults(settings)
