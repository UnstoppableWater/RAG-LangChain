from typing import Annotated, Optional
from fastapi import APIRouter, Depends, UploadFile, File, Form, Query
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db
from app.core.deps import get_current_user, get_current_admin
from app.models.user import User
from app.schemas.knowledge import (
    DocumentListResponse,
    DocumentResponse,
    KnowledgeStatsResponse,
)
from app.services import knowledge_service

router = APIRouter(prefix="/api/knowledge", tags=["知识库管理"])


# ========== User endpoints (upload + my documents) ==========

@router.post("/upload", response_model=DocumentResponse, summary="上传文档（所有用户）")
async def upload_document(
    file: Annotated[UploadFile, File(description="文档文件")],
    category: Annotated[Optional[str], Form(description="商品分类标签")] = None,
    db: Annotated[AsyncSession, Depends(get_db)] = None,
    current_user: Annotated[User, Depends(get_current_user)] = None,
):
    """上传文档到个人知识库"""
    return await knowledge_service.upload_document(db, file, current_user, category)


@router.get("/my/documents", response_model=DocumentListResponse, summary="我的文档")
async def get_my_documents(
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    category: Annotated[Optional[str], Query()] = None,
    status: Annotated[Optional[str], Query()] = None,
    keyword: Annotated[Optional[str], Query(description="文件名模糊搜索")] = None,
    db: Annotated[AsyncSession, Depends(get_db)] = None,
    current_user: Annotated[User, Depends(get_current_user)] = None,
):
    """获取当前用户上传的文档列表"""
    return await knowledge_service.get_user_documents(
        db, current_user.id, page, page_size, category, status, keyword=keyword
    )


@router.delete("/my/documents/{doc_id}", summary="删除我的文档")
async def delete_my_document(
    doc_id: int,
    db: Annotated[AsyncSession, Depends(get_db)] = None,
    current_user: Annotated[User, Depends(get_current_user)] = None,
):
    """删除自己上传的文档"""
    return await knowledge_service.delete_user_document(db, doc_id, current_user.id)


# ========== Admin endpoints (manage all documents) ==========

@router.get("/documents", response_model=DocumentListResponse, summary="全部文档（管理员）")
async def get_all_documents(
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    category: Annotated[Optional[str], Query()] = None,
    status: Annotated[Optional[str], Query()] = None,
    user_id: Annotated[Optional[int], Query(description="按用户筛选")] = None,
    keyword: Annotated[Optional[str], Query(description="文件名模糊搜索")] = None,
    uploader: Annotated[Optional[str], Query(description="按上传者昵称搜索")] = None,
    date_from: Annotated[Optional[str], Query(description="上传起始日期")] = None,
    date_to: Annotated[Optional[str], Query(description="上传截止日期")] = None,
    db: Annotated[AsyncSession, Depends(get_db)] = None,
    current_admin: Annotated[User, Depends(get_current_admin)] = None,
):
    """获取所有用户上传的文档列表（仅管理员）"""
    return await knowledge_service.get_documents(
        db, page, page_size, category, status, user_id,
        keyword=keyword, uploader_nickname=uploader,
        date_from=date_from, date_to=date_to,
    )


@router.delete("/documents/{doc_id}", summary="删除文档（管理员）")
async def admin_delete_document(
    doc_id: int,
    db: Annotated[AsyncSession, Depends(get_db)] = None,
    current_admin: Annotated[User, Depends(get_current_admin)] = None,
):
    """删除任意文档及其向量数据（仅管理员）"""
    return await knowledge_service.delete_document(db, doc_id)


@router.put("/documents/{doc_id}", response_model=DocumentResponse, summary="更新文档（管理员）")
async def admin_update_document(
    doc_id: int,
    category: Annotated[Optional[str], Form()] = None,
    db: Annotated[AsyncSession, Depends(get_db)] = None,
    current_admin: Annotated[User, Depends(get_current_admin)] = None,
):
    """更新文档信息（仅管理员）"""
    return await knowledge_service.update_document(db, doc_id, category)


@router.get("/stats", response_model=KnowledgeStatsResponse, summary="知识库统计（管理员）")
async def admin_get_stats(
    db: Annotated[AsyncSession, Depends(get_db)] = None,
    current_admin: Annotated[User, Depends(get_current_admin)] = None,
):
    """获取知识库整体统计数据（仅管理员）"""
    return await knowledge_service.get_knowledge_stats(db)
