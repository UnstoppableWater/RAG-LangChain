import json
from typing import Annotated, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.redis_client import get_redis
from app.models.user import User
from app.schemas.chat import ChatRequest
from app.schemas.message import FeedbackRequest
from app.services import conversation_service
from app.services.rag_service import process_chat_query

router = APIRouter(prefix="/api/chat", tags=["问答"])


@router.post("/query", summary="发送问题（SSE流式返回）")
async def chat_query(
    req: ChatRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
):
    """发送问题并获取流式回答，支持SSE推送"""

    # Rate limiting: 30 requests per minute per user
    redis = await get_redis()
    allowed = await redis.check_rate_limit(current_user.id, max_requests=30, window=60)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="请求过于频繁，请稍后再试",
        )

    async def event_stream():
        async for event in process_chat_query(
            db=db,
            user=current_user,
            question=req.question,
            conversation_id=req.conversation_id,
            category=req.category,
        ):
            yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/message/{message_id}/feedback", summary="提交回答反馈")
async def submit_feedback(
    message_id: int,
    req: FeedbackRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
):
    """对助手回答进行点赞或点踩"""
    return await conversation_service.update_message_feedback(
        db, current_user, message_id, req.feedback
    )
