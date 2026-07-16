from typing import Annotated
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.schemas.conversation import (
    ConversationCreate,
    ConversationUpdate,
    ConversationResponse,
    ConversationListResponse,
)
from app.schemas.message import MessageListResponse
from app.services import conversation_service

router = APIRouter(prefix="/api/conversations", tags=["会话管理"])


@router.get("", response_model=ConversationListResponse, summary="获取会话列表")
async def list_conversations(
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
):
    """获取当前用户的所有会话"""
    return await conversation_service.get_conversations(db, current_user)


@router.post("", response_model=ConversationResponse, summary="创建会话")
async def create_conversation(
    req: ConversationCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
):
    """创建新的对话会话"""
    return await conversation_service.create_conversation(db, current_user, req)


@router.put("/{conv_id}", response_model=ConversationResponse, summary="更新会话")
async def update_conversation(
    conv_id: int,
    req: ConversationUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
):
    """重命名会话"""
    return await conversation_service.update_conversation(db, current_user, conv_id, req)


@router.delete("/{conv_id}", summary="删除会话")
async def delete_conversation(
    conv_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
):
    """删除会话及其所有消息"""
    return await conversation_service.delete_conversation(db, current_user, conv_id)


@router.get("/{conv_id}/messages", response_model=MessageListResponse, summary="获取会话消息")
async def get_messages(
    conv_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
):
    """获取会话的所有消息"""
    return await conversation_service.get_messages(db, current_user, conv_id)
