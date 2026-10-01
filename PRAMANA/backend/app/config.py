from pydantic_settings import BaseSettings
from typing import Optional

class Settings(BaseSettings):
    PROJECT_NAME: str = "PRAMANA API"
    SECRET_KEY: str = "supersecretkey-for-prototype-only-do-not-use-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    
    # Use SQLite for local demo development as per requirements, but can be overridden
    DATABASE_URL: str = "sqlite:///./pramana.db"
    
    # File Storage
    MAX_EVIDENCE_FILES_PER_CASE: int = 5
    
    # MinIO Storage
    MINIO_ENDPOINT: str = "127.0.0.1:9000"
    MINIO_ACCESS_KEY: str = "minioadmin"
    MINIO_SECRET_KEY: str = "minioadminpassword"
    MINIO_BUCKET: str = "pramana-evidence"
    MINIO_SECURE: bool = False
    
    class Config:
        env_file = ".env"

settings = Settings()
