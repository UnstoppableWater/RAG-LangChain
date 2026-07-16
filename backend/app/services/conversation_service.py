from typing import List
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, func
from fastapi import HTTPException, status
from app.models.conversation import Conversation
from app.models.message import Message, MessageRole, FeedbackType
from app.models.user import User
from app.schemas.conversation import (
    ConversationCreate,
    ConversationUpdate,
    ConversationResponse,
    ConversationListResponse,
)
from app.schemas.message import MessageResponse, MessageListResponse, Citation


async def create_conversation(
    db: AsyncSession, user: User, req: ConversationCreate
) -> ConversationResponse:
    conv = Conversation(
        user_id=user.id,
        title=req.title or "新对话",
    )
    db.add(conv)
    await db.flush()
    await db.refresh(conv)

    return ConversationResponse(
        id=conv.id,
        title=conv.title,
        created_at=conv.created_at.isoformat(),
        updated_at=conv.updated_at.isoformat(),
        message_count=0,
    )


async def get_conversations(
    db: AsyncSession, user: User
) -> ConversationListResponse:
    result = await db.execute(
        select(Conversation)
        .where(Conversation.user_id == user.id)
        .order_by(Conversation.updated_at.desc())
    )
    convs = result.scalars().all()

    conv_list = []
    for conv in convs:
        # Count messages
        count_result = await db.execute(
            select(func.count(Message.id)).where(
                Message.conversation_id == conv.id
            )
        )
        msg_count = count_result.scalar() or 0

        conv_list.append(
            ConversationResponse(
                id=conv.id,
                title=conv.title,
                created_at=conv.created_at.isoformat(),
                updated_at=conv.updated_at.isoformat(),
                message_count=msg_count,
            )
        )

    return ConversationListResponse(
        conversations=conv_list,
        total=len(conv_list),
    )


async def update_conversation(
    db: AsyncSession, user: User, conv_id: int, req: ConversationUpdate
) -> ConversationResponse:
    result = await db.execute(
        select(Conversation).where(
            Conversation.id == conv_id,
            Conversation.user_id == user.id,
        )
    )
    conv = result.scalar_one_or_none()
    if not conv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="会话不存在",
        )

    conv.title = req.title
    await db.flush()
    await db.refresh(conv)

    count_result = await db.execute(
        select(func.count(Message.id)).where(Message.conversation_id == conv.id)
    )
    msg_count = count_result.scalar() or 0

    return ConversationResponse(
        id=conv.id,
        title=conv.title,
        created_at=conv.created_at.isoformat(),
        updated_at=conv.updated_at.isoformat(),
        message_count=msg_count,
    )


async def delete_conversation(
    db: AsyncSession, user: User, conv_id: int
) -> dict:
    result = await db.execute(
        select(Conversation).where(
            Conversation.id == conv_id,
            Conversation.user_id == user.id,
        )
    )
    conv = result.scalar_one_or_none()
    if not conv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="会话不存在",
        )

    await db.delete(conv)
    await db.flush()

    return {"message": "会话已删除"}


async def get_messages(
    db: AsyncSession, user: User, conv_id: int
) -> MessageListResponse:
    # Verify ownership
    result = await db.execute(
        select(Conversation).where(
            Conversation.id == conv_id,
            Conversation.user_id == user.id,
        )
    )
    conv = result.scalar_one_or_none()
    if not conv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="会话不存在",
        )

    result = await db.execute(
        select(Message)
        .where(Message.conversation_id == conv_id)
        .order_by(Message.created_at.asc())
    )
    messages = result.scalars().all()

    return MessageListResponse(
        messages=[
            MessageResponse(
                id=m.id,
                conversation_id=m.conversation_id,
                role=m.role.value,
                content=m.content,
                citations=[
                    Citation(
                        doc_name=c.get("doc_name", ""),
                        chunk_text=c.get("chunk_text", ""),
                        page=c.get("page"),
                        score=c.get("score", 0),
                    )
                    for c in (m.citations or [])
                ] if m.citations else None,
                feedback=m.feedback.value if m.feedback else None,
                created_at=m.created_at.isoformat(),
            )
            for m in messages
        ],
        total=len(messages),
    )


async def save_message(
    db: AsyncSession,
    conversation_id: int,
    role: str,
    content: str,
    citations: list | None = None,
) -> Message:
    msg = Message(
        conversation_id=conversation_id,
        role=MessageRole(role),
        content=content,
        citations=citations,
    )
    db.add(msg)
    await db.flush()
    await db.refresh(msg)

    # Update conversation updated_at
    await db.execute(
        update(Conversation)
        .where(Conversation.id == conversation_id)
        .values(updated_at=datetime.now(timezone.utc))
    )

    return msg


async def update_message_feedback(
    db: AsyncSession, user: User, message_id: int, feedback: str
) -> dict:
    result = await db.execute(
        select(Message)
        .join(Conversation)
        .where(
            Message.id == message_id,
            Conversation.user_id == user.id,
        )
    )
    msg = result.scalar_one_or_none()
    if not msg:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="消息不存在",
        )
    if msg.role != MessageRole.ASSISTANT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="只能对助手回答进行反馈",
        )

    msg.feedback = FeedbackType(feedback)
    await db.flush()

    return {"message": "反馈已提交"}
