from typing import AsyncIterator, List, Optional, Dict, Any
from langchain_openai import ChatOpenAI
from langchain_core.documents import Document
from app.core.config import settings
from app.rag.prompts import get_rag_prompt, QUERY_REWRITE_PROMPT
from app.rag.retriever import retrieve_documents


def get_llm(streaming: bool = True) -> ChatOpenAI:
    """Get the DeepSeek LLM via OpenAI-compatible API."""
    return ChatOpenAI(
        model=settings.DEEPSEEK_MODEL,
        openai_api_key=settings.DEEPSEEK_API_KEY,
        openai_api_base=f"{settings.DEEPSEEK_BASE_URL}/v1",
        temperature=0.3,
        max_tokens=2048,
        streaming=streaming,
    )


def get_rewrite_llm() -> ChatOpenAI:
    """Get a lightweight LLM for query rewriting (non-streaming)."""
    return ChatOpenAI(
        model=settings.DEEPSEEK_MODEL,
        openai_api_key=settings.DEEPSEEK_API_KEY,
        openai_api_base=f"{settings.DEEPSEEK_BASE_URL}/v1",
        temperature=0.1,
        max_tokens=256,
        streaming=False,
    )


def format_chat_history(messages: list) -> str:
    """Format past messages into a chat history string."""
    if not messages:
        return "暂无对话历史"

    history_parts = []
    for msg in messages[-6:]:  # Last 6 messages (3 turns)
        role = "用户" if msg.role.value == "user" else "助手"
        history_parts.append(f"{role}: {msg.content[:200]}")  # Trim long messages

    return "\n".join(history_parts)


async def rewrite_query(question: str, chat_history: str) -> str:
    """Rewrite the user query based on chat history for better retrieval."""
    llm = get_rewrite_llm()
    prompt_text = QUERY_REWRITE_PROMPT.format(
        chat_history=chat_history,
        question=question,
    )
    response = await llm.ainvoke(prompt_text)
    return response.content.strip()


def format_context(docs: List[Document]) -> tuple[str, List[dict]]:
    """Format retrieved documents into context string and citation list."""
    context_parts = []
    citations = []

    for i, doc in enumerate(docs, 1):
        source = doc.metadata.get("source_file", "未知来源")
        page = doc.metadata.get("page", None)
        score = doc.metadata.get("score", getattr(doc, "score", None))
        if score is None and hasattr(doc, "metadata"):
            # ChromaDB stores distance as a metadata field
            pass

        context_parts.append(f"[{i}] 来源: {source}\n{doc.page_content}")

        citations.append({
            "doc_name": source,
            "chunk_text": doc.page_content[:300],
            "page": page,
        })

    return "\n\n---\n\n".join(context_parts), citations


async def stream_rag_response(
    question: str,
    chat_history: str,
    user_id: int,
    category: Optional[str] = None,
) -> AsyncIterator[Dict[str, Any]]:
    """Stream the RAG response with citations.

    Yields dicts with keys: type, content, citations, conversation_id
    """
    # Step 1: Query rewriting for better retrieval
    rewritten_query = await rewrite_query(question, chat_history)

    # Step 2: Retrieve relevant documents (scoped to user)
    docs = retrieve_documents(
        query=rewritten_query,
        user_id=user_id,
        top_k=5,
        category=category,
    )

    # Step 3: Format context and citations
    context, citations = format_context(docs)

    # Step 4: Yield citations first
    yield {
        "type": "citations",
        "content": "",
        "citations": citations,
    }

    # Step 5: Build prompt and stream LLM response
    prompt = get_rag_prompt()
    formatted_prompt = await prompt.ainvoke({
        "context": context,
        "chat_history": chat_history,
        "question": question,
    })

    llm = get_llm(streaming=True)
    full_response = []

    async for chunk in llm.astream(formatted_prompt.to_string()):
        if chunk.content:
            full_response.append(chunk.content)
            yield {
                "type": "token",
                "content": chunk.content,
                "citations": [],
            }

    # Step 6: Yield done signal with full response and citations
    yield {
        "type": "done",
        "content": "".join(full_response),
        "citations": citations,
    }


async def generate_conversation_title(question: str) -> str:
    """Generate a conversation title based on the first question."""
    from app.rag.prompts import CONVERSATION_TITLE_PROMPT

    llm = get_rewrite_llm()
    prompt_text = CONVERSATION_TITLE_PROMPT.format(question=question)
    response = await llm.ainvoke(prompt_text)
    title = response.content.strip()
    return title[:20] if title else question[:20]
