from typing import AsyncIterator, Optional, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.models.user import User
from app.models.conversation import Conversation
from app.models.message import Message, MessageRole
from app.rag.chain import (
    stream_rag_response,
    format_chat_history,
    generate_conversation_title,
)
from app.services.conversation_service import save_message


async def process_chat_query(
    db: AsyncSession,
    user: User,
    question: str,
    conversation_id: Optional[int] = None,
    category: Optional[str] = None,
) -> AsyncIterator[Dict[str, Any]]:
    """Process a chat query end-to-end: create/get conversation, retrieve, generate, save.

    Yields SSE event dicts for streaming responses.
    """
    # Step 1: Get or create conversation
    if conversation_id:
        result = await db.execute(
            select(Conversation).where(
                Conversation.id == conversation_id,
                Conversation.user_id == user.id,
            )
        )
        conv = result.scalar_one_or_none()
        if not conv:
            yield {"type": "error", "content": "会话不存在", "citations": []}
            return
    else:
        # Create new conversation (title will be set after first response)
        conv = Conversation(
            user_id=user.id,
            title="新对话",
        )
        db.add(conv)
        await db.flush()
        await db.refresh(conv)
        conversation_id = conv.id

    # Yield conversation_id so frontend knows which conversation we're in
    yield {
        "type": "conversation_id",
        "content": "",
        "conversation_id": conversation_id,
        "citations": [],
    }

    # Step 2: Get chat history
    result = await db.execute(
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc())
        .limit(20)
    )
    past_messages = result.scalars().all()
    chat_history = format_chat_history(past_messages)

    # Step 3: Save user message
    await save_message(
        db=db,
        conversation_id=conversation_id,
        role="user",
        content=question,
    )

    # Step 4: Stream RAG response
    full_answer = ""
    all_citations = []

    async for event in stream_rag_response(
        question=question,
        chat_history=chat_history,
        user_id=user.id,
        category=category,
    ):
        yield event

        if event["type"] == "token":
            full_answer += event["content"]
        elif event["type"] == "citations":
            all_citations = event["citations"]
        elif event["type"] == "done":
            if event["content"]:
                full_answer = event["content"]
            if event["citations"]:
                all_citations = event["citations"]

    # Step 5: Save assistant message with citations
    if full_answer:
        # Add score info to citations if missing
        for c in all_citations:
            if "score" not in c:
                c["score"] = 0

        await save_message(
            db=db,
            conversation_id=conversation_id,
            role="assistant",
            content=full_answer,
            citations=all_citations,
        )

        # Step 6: Auto-generate title if this is the first message pair
        if len(past_messages) == 0:
            try:
                title = await generate_conversation_title(question)
                conv.title = title
                await db.flush()
            except Exception:
                pass  # Keep default title if generation fails
