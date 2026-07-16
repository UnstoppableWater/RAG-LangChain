from pydantic_settings import BaseSettings
from typing import List
import os


class Settings(BaseSettings):
    # Local dev mode
    USE_SQLITE: bool = False

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://raguser:ragpassword@localhost:5432/ragdb"
    DATABASE_URL_SYNC: str = "postgresql://raguser:ragpassword@localhost:5432/ragdb"

    # Redis（本地模式可留空）
    REDIS_URL: str = ""

    # JWT
    SECRET_KEY: str = "your-super-secret-key-change-in-production-abc123xyz"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # DeepSeek
    DEEPSEEK_API_KEY: str = ""
    DEEPSEEK_BASE_URL: str = "https://api.deepseek.com"
    DEEPSEEK_MODEL: str = "deepseek-chat"

    # Embedding
    EMBEDDING_PROVIDER: str = "deepseek"
    OPENAI_API_KEY: str = ""
    OPENAI_EMBEDDING_MODEL: str = "text-embedding-3-small"

    # ChromaDB
    CHROMA_PERSIST_DIRECTORY: str = "./data/chroma"

    # MinIO
    MINIO_ENDPOINT: str = "localhost:9000"
    MINIO_ACCESS_KEY: str = "minioadmin"
    MINIO_SECRET_KEY: str = "minioadmin"
    MINIO_BUCKET: str = "knowledge-base"

    # App
    APP_ENV: str = "development"
    DEBUG: bool = True

    @property
    def CORS_ORIGINS(self) -> List[str]:
        return ["http://localhost:3000", "http://127.0.0.1:3000"]

    class Config:
        env_file = ".env"
        extra = "allow"


settings = Settings()

