from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime


class Citation(BaseModel):
    doc_name: str
    chunk_text: str
    page: Optional[int] = None
    score: float


class MessageResponse(BaseModel):
    id: int
    conversation_id: int
    role: str
    content: str
    citations: Optional[List[Citation]] = None
    feedback: Optional[str] = None
    created_at: str

    class Config:
        from_attributes = True


class MessageListResponse(BaseModel):
    messages: List[MessageResponse]
    total: int


class FeedbackRequest(BaseModel):
    feedback: str = Field(..., pattern="^(like|dislike)$")
