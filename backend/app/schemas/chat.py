from pydantic import BaseModel, Field
from typing import Optional


class ChatRequest(BaseModel):
    conversation_id: Optional[int] = Field(None, description="会话ID，不传则创建新会话")
    question: str = Field(..., min_length=1, max_length=5000, description="用户问题")
    category: Optional[str] = Field(None, description="可选：按商品类别过滤知识库检索范围")


class ChatStreamChunk(BaseModel):
    type: str  # "token" | "citations" | "done" | "error" | "conversation_id"
    content: str = ""
    conversation_id: Optional[int] = None
    citations: list = []
