from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.core.database import get_db
from app.core.deps import get_current_user, get_current_admin
from app.models.user import User, UserRole
from app.schemas.auth import UserInfoResponse, UpdateProfileRequest
from pydantic import BaseModel

router = APIRouter(prefix="/api/users", tags=["用户管理"])


class UserListResponse(BaseModel):
    users: list[UserInfoResponse]
    total: int

    class Config:
        from_attributes = True


def _user_to_response(u: User) -> UserInfoResponse:
    return UserInfoResponse(
        id=u.id,
        username=u.username,
        nickname=u.nickname or u.username,
        role=u.role.value,
        created_at=u.created_at.isoformat(),
    )


@router.get("", response_model=UserListResponse, summary="获取用户列表（管理员）")
async def list_users(
    db: Annotated[AsyncSession, Depends(get_db)],
    current_admin: Annotated[User, Depends(get_current_admin)],
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    """获取所有注册用户列表，仅管理员可操作"""
    count_result = await db.execute(select(func.count(User.id)))
    total = count_result.scalar()

    result = await db.execute(
        select(User)
        .order_by(User.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    users = result.scalars().all()

    return UserListResponse(
        users=[_user_to_response(u) for u in users],
        total=total,
    )


@router.delete("/{user_id}", summary="删除用户（管理员）")
async def delete_user(
    user_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_admin: Annotated[User, Depends(get_current_admin)],
):
    """删除指定用户，不可删除自己，仅管理员可操作"""
    if user_id == current_admin.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="不能删除自己")

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="用户不存在")
    if user.role == UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="不能删除管理员账号")

    await db.delete(user)
    await db.flush()
    return {"message": "用户已删除"}


@router.get("/me", response_model=UserInfoResponse, summary="获取个人信息")
async def get_profile(current_user: Annotated[User, Depends(get_current_user)]):
    """获取当前登录用户的个人信息"""
    return _user_to_response(current_user)


@router.put("/me/profile", response_model=UserInfoResponse, summary="更新个人资料")
async def update_profile(
    req: UpdateProfileRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
):
    """更新昵称等个人资料"""
    current_user.nickname = req.nickname
    await db.flush()
    await db.refresh(current_user)
    return _user_to_response(current_user)
