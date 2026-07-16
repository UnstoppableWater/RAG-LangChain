from typing import Annotated
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.schemas.auth import (
    RegisterRequest,
    LoginRequest,
    TokenResponse,
    RefreshRequest,
    ChangePasswordRequest,
    UserInfoResponse,
)
from app.services import auth_service

router = APIRouter(prefix="/api/auth", tags=["认证"])


@router.post("/register", response_model=UserInfoResponse, summary="用户注册")
async def register(req: RegisterRequest, db: Annotated[AsyncSession, Depends(get_db)]):
    """注册新用户，默认角色为 user"""
    return await auth_service.register_user(db, req)


@router.post("/login", response_model=TokenResponse, summary="用户登录")
async def login(req: LoginRequest, db: Annotated[AsyncSession, Depends(get_db)]):
    """登录并返回 JWT access_token 和 refresh_token"""
    return await auth_service.login_user(db, req)


@router.post("/refresh", response_model=TokenResponse, summary="刷新令牌")
async def refresh(req: RefreshRequest, db: Annotated[AsyncSession, Depends(get_db)]):
    """使用 refresh_token 获取新的 access_token"""
    return await auth_service.refresh_access_token(db, req.refresh_token)


@router.put("/password", summary="修改密码")
async def change_password(
    req: ChangePasswordRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """修改当前用户密码"""
    return await auth_service.change_password(db, current_user, req)


@router.get("/me", response_model=UserInfoResponse, summary="获取当前用户信息")
async def get_me(current_user: Annotated[User, Depends(get_current_user)]):
    """获取当前登录用户信息"""
    return UserInfoResponse(
        id=current_user.id,
        username=current_user.username,
        nickname=current_user.nickname or current_user.username,
        role=current_user.role.value,
        created_at=current_user.created_at.isoformat(),
    )
