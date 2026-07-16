from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.database import engine, Base
from app.api import auth, knowledge, chat, conversations, users


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: ensure data directories exist
    import os
    os.makedirs("data", exist_ok=True)
    os.makedirs("data/chroma", exist_ok=True)
    os.makedirs("data/uploads", exist_ok=True)

    # Create tables and seed admin user
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await seed_admin()
    yield
    # Shutdown
    await engine.dispose()


async def seed_admin():
    """Create default admin user if not exists."""
    from app.core.database import async_session_factory
    from app.models.user import User, UserRole
    from app.core.security import hash_password
    from sqlalchemy import select

    async with async_session_factory() as session:
        result = await session.execute(
            select(User).where(User.username == "admin")
        )
        existing = result.scalar_one_or_none()
        if not existing:
            admin = User(
                username="admin",
                password_hash=hash_password("123456"),
                role=UserRole.ADMIN,
            )
            session.add(admin)
            await session.commit()


app = FastAPI(
    title="RAG 企业级知识库问答系统",
    description="基于 LangChain 的电商商品知识库智能问答平台",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth.router)
app.include_router(knowledge.router)
app.include_router(chat.router)
app.include_router(conversations.router)
app.include_router(users.router)


@app.get("/", summary="健康检查")
async def health_check():
    return {"status": "ok", "service": "RAG知识库问答系统", "version": "1.0.0"}
