from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime


class DocumentResponse(BaseModel):
    id: int
    filename: str
    file_type: str
    file_size: int
    category: Optional[str] = None
    chunk_count: int
    status: str
    error_message: Optional[str] = None
    uploaded_by: int
    uploader_name: str = ""
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class DocumentListResponse(BaseModel):
    documents: List[DocumentResponse]
    total: int
    page: int
    page_size: int


class DocumentUpdateRequest(BaseModel):
    category: Optional[str] = Field(None, max_length=100, description="商品分类标签")


class KnowledgeStatsResponse(BaseModel):
    total_documents: int
    total_chunks: int
    documents_by_status: dict
    documents_by_category: dict
    last_updated: Optional[str] = None
