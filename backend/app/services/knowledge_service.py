import os
import uuid
from typing import Optional, List
from fastapi import HTTPException, status, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, case
from app.models.document import Document, DocumentStatus
from app.models.user import User
from app.schemas.knowledge import (
    DocumentResponse,
    DocumentListResponse,
    KnowledgeStatsResponse,
)
from app.core.config import settings
from app.rag.loader import load_document
from app.rag.splitter import split_documents
from app.rag.embedder import get_embedding_collection

ALLOWED_EXTENSIONS = {"pdf", "txt", "md", "csv", "docx"}
MAX_FILE_SIZE = 50 * 1024 * 1024  # 50MB


async def upload_document(
    db: AsyncSession,
    file: UploadFile,
    user: User,
    category: Optional[str] = None,
) -> DocumentResponse:
    # Validate extension
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"不支持的文件类型: .{ext}，支持的类型: {', '.join(ALLOWED_EXTENSIONS)}",
        )

    # Read file content
    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"文件过大，最大支持 50MB",
        )

    # Save to local storage (also can use MinIO)
    file_id = uuid.uuid4().hex
    save_dir = os.path.join(settings.CHROMA_PERSIST_DIRECTORY, "..", "uploads")
    os.makedirs(save_dir, exist_ok=True)
    save_path = os.path.join(save_dir, f"{file_id}_{file.filename}")
    with open(save_path, "wb") as f:
        f.write(content)

    # Create DB record
    doc = Document(
        filename=file.filename,
        file_type=ext,
        file_size=len(content),
        category=category,
        status=DocumentStatus.PROCESSING,
        minio_path=save_path,
        uploaded_by=user.id,
    )
    db.add(doc)
    await db.flush()

    # Process document: load → split → embed → store
    try:
        docs = load_document(save_path, ext)
        chunks = split_documents(docs, doc_id=doc.id)
        collection = get_embedding_collection()

        # Prepare data for ChromaDB with user_id for per-user isolation
        texts = [chunk.page_content for chunk in chunks]
        metadatas = []
        for chunk in chunks:
            meta = chunk.metadata
            meta["user_id"] = str(user.id)  # Per-user scoping
            meta["category"] = category or ""
            metadatas.append(meta)
        ids = [f"doc_{doc.id}_chunk_{i}" for i in range(len(chunks))]

        collection.add_texts(texts=texts, metadatas=metadatas, ids=ids)

        doc.chunk_count = len(chunks)
        doc.status = DocumentStatus.DONE
    except Exception as e:
        doc.status = DocumentStatus.ERROR
        doc.error_message = str(e)

    await db.flush()
    await db.refresh(doc)

    return DocumentResponse(
        id=doc.id,
        filename=doc.filename,
        file_type=doc.file_type,
        file_size=doc.file_size,
        category=doc.category,
        chunk_count=doc.chunk_count,
        status=doc.status.value,
        error_message=doc.error_message,
        uploaded_by=doc.uploaded_by,
        created_at=doc.created_at.isoformat(),
        updated_at=doc.updated_at.isoformat(),
    )


async def get_documents(
    db: AsyncSession,
    page: int = 1,
    page_size: int = 20,
    category: Optional[str] = None,
    status_filter: Optional[str] = None,
    user_id: Optional[int] = None,
    keyword: Optional[str] = None,
    uploader_nickname: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
) -> DocumentListResponse:
    from app.models.user import User
    from datetime import datetime, timezone, timedelta

    query = select(Document)
    count_query = select(func.count(Document.id))

    # Join with User for nickname search
    if uploader_nickname:
        query = query.join(User, Document.uploaded_by == User.id)
        count_query = count_query.join(User, Document.uploaded_by == User.id)

    if user_id is not None:
        query = query.where(Document.uploaded_by == user_id)
        count_query = count_query.where(Document.uploaded_by == user_id)
    if category:
        query = query.where(Document.category == category)
        count_query = count_query.where(Document.category == category)
    if status_filter:
        query = query.where(Document.status == status_filter)
        count_query = count_query.where(Document.status == status_filter)
    if keyword:
        query = query.where(Document.filename.ilike(f"%{keyword}%"))
        count_query = count_query.where(Document.filename.ilike(f"%{keyword}%"))
    if uploader_nickname:
        query = query.where(User.nickname.ilike(f"%{uploader_nickname}%"))
        count_query = count_query.where(User.nickname.ilike(f"%{uploader_nickname}%"))
    if date_from:
        try:
            dt_from = datetime.fromisoformat(date_from)
            query = query.where(Document.created_at >= dt_from)
            count_query = count_query.where(Document.created_at >= dt_from)
        except ValueError:
            pass
    if date_to:
        try:
            dt_to = datetime.fromisoformat(date_to) + timedelta(days=1)
            query = query.where(Document.created_at < dt_to)
            count_query = count_query.where(Document.created_at < dt_to)
        except ValueError:
            pass

    total_result = await db.execute(count_query)
    total = total_result.scalar()

    query = query.order_by(Document.created_at.desc())
    query = query.offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(query)
    docs = result.scalars().all()

    # Batch fetch uploader nicknames
    user_ids = list(set(d.uploaded_by for d in docs))
    user_nicknames: dict[int, str] = {}
    if user_ids:
        from app.models.user import User
        user_result = await db.execute(
            select(User.id, User.nickname).where(User.id.in_(user_ids))
        )
        for uid, nickname in user_result:
            user_nicknames[uid] = nickname or f"用户#{uid}"

    return DocumentListResponse(
        documents=[
            DocumentResponse(
                id=d.id,
                filename=d.filename,
                file_type=d.file_type,
                file_size=d.file_size,
                category=d.category,
                chunk_count=d.chunk_count,
                status=d.status.value,
                error_message=d.error_message,
                uploaded_by=d.uploaded_by,
                uploader_name=user_nicknames.get(d.uploaded_by, f"用户#{d.uploaded_by}"),
                created_at=d.created_at.isoformat(),
                updated_at=d.updated_at.isoformat(),
            )
            for d in docs
        ],
        total=total,
        page=page,
        page_size=page_size,
    )


async def delete_document(db: AsyncSession, doc_id: int) -> dict:
    result = await db.execute(select(Document).where(Document.id == doc_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="文档不存在",
        )

    # Delete vectors from ChromaDB
    try:
        collection = get_embedding_collection()
        chunk_ids = [f"doc_{doc.id}_chunk_{i}" for i in range(doc.chunk_count)]
        if chunk_ids:
            collection.delete(ids=chunk_ids)
    except Exception:
        pass  # ChromaDB may not have the chunks if processing failed

    # Delete file
    if doc.minio_path and os.path.exists(doc.minio_path):
        os.remove(doc.minio_path)

    await db.delete(doc)
    await db.flush()

    return {"message": "文档已删除"}


async def get_user_documents(
    db: AsyncSession,
    user_id: int,
    page: int = 1,
    page_size: int = 20,
    category: Optional[str] = None,
    status_filter: Optional[str] = None,
    keyword: Optional[str] = None,
) -> DocumentListResponse:
    """Get documents uploaded by a specific user."""
    return await get_documents(db, page, page_size, category, status_filter,
                               user_id=user_id, keyword=keyword)


async def delete_user_document(db: AsyncSession, doc_id: int, user_id: int) -> dict:
    """Delete a document, verifying ownership."""
    result = await db.execute(
        select(Document).where(Document.id == doc_id, Document.uploaded_by == user_id)
    )
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="文档不存在或无权删除",
        )
    # Delete vectors
    try:
        collection = get_embedding_collection()
        chunk_ids = [f"doc_{doc.id}_chunk_{i}" for i in range(doc.chunk_count)]
        if chunk_ids:
            collection.delete(ids=chunk_ids)
    except Exception:
        pass
    if doc.minio_path and os.path.exists(doc.minio_path):
        os.remove(doc.minio_path)
    await db.delete(doc)
    await db.flush()
    return {"message": "文档已删除"}


async def update_document(
    db: AsyncSession, doc_id: int, category: Optional[str]
) -> DocumentResponse:
    result = await db.execute(select(Document).where(Document.id == doc_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="文档不存在",
        )

    if category is not None:
        doc.category = category

    await db.flush()
    await db.refresh(doc)

    return DocumentResponse(
        id=doc.id,
        filename=doc.filename,
        file_type=doc.file_type,
        file_size=doc.file_size,
        category=doc.category,
        chunk_count=doc.chunk_count,
        status=doc.status.value,
        error_message=doc.error_message,
        uploaded_by=doc.uploaded_by,
        created_at=doc.created_at.isoformat(),
        updated_at=doc.updated_at.isoformat(),
    )


async def get_knowledge_stats(db: AsyncSession) -> KnowledgeStatsResponse:
    # Total documents
    total_result = await db.execute(select(func.count(Document.id)))
    total_docs = total_result.scalar()

    # Total chunks
    chunks_result = await db.execute(
        select(func.sum(Document.chunk_count)).where(
            Document.status == DocumentStatus.DONE
        )
    )
    total_chunks = chunks_result.scalar() or 0

    # By status
    status_result = await db.execute(
        select(Document.status, func.count(Document.id)).group_by(Document.status)
    )
    by_status = {row[0].value: row[1] for row in status_result}

    # By category
    cat_result = await db.execute(
        select(Document.category, func.count(Document.id))
        .where(Document.category.isnot(None))
        .group_by(Document.category)
    )
    by_category = {row[0]: row[1] for row in cat_result}

    # Last updated
    last_result = await db.execute(
        select(Document.updated_at).order_by(Document.updated_at.desc()).limit(1)
    )
    last_doc = last_result.scalar_one_or_none()

    return KnowledgeStatsResponse(
        total_documents=total_docs,
        total_chunks=total_chunks,
        documents_by_status=by_status,
        documents_by_category=by_category,
        last_updated=last_doc.isoformat() if last_doc else None,
    )
