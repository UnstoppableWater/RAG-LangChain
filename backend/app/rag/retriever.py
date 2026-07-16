from typing import List, Optional
from langchain_core.documents import Document
from app.rag.embedder import get_retriever_collection


def retrieve_documents(
    query: str,
    user_id: int,
    top_k: int = 5,
    category: Optional[str] = None,
    fetch_k: int = 20,
) -> List[Document]:
    """Retrieve relevant documents using MMR, scoped to the user's own files.

    Args:
        query: The user's question.
        user_id: The current user's ID (for per-user knowledge base isolation).
        top_k: Number of documents to return.
        category: Optional category filter for document metadata.
        fetch_k: Number of documents to fetch before MMR re-ranking.

    Returns:
        List of Document objects with similarity scores.
    """
    collection = get_retriever_collection()

    # Build filter: always scope to user's own documents
    search_filter = {"user_id": str(user_id)}
    if category:
        search_filter["category"] = category

    # Use similarity search with MMR for diversity
    retriever = collection.as_retriever(
        search_type="mmr",
        search_kwargs={
            "k": top_k,
            "fetch_k": fetch_k,
            "lambda_mult": 0.7,
            "filter": search_filter,
        },
    )

    docs = retriever.invoke(query)
    return docs
