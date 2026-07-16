from langchain_huggingface import HuggingFaceEmbeddings
from langchain_openai import OpenAIEmbeddings
from langchain_chroma import Chroma
from app.core.config import settings
from functools import lru_cache


@lru_cache()
def get_embeddings():
    """Get the embedding model. Uses local HuggingFace model by default (free, no API key needed)."""

    if settings.EMBEDDING_PROVIDER == "openai":
        return OpenAIEmbeddings(
            model=settings.OPENAI_EMBEDDING_MODEL,
            openai_api_key=settings.OPENAI_API_KEY,
        )
    elif settings.EMBEDDING_PROVIDER == "deepseek":
        # DeepSeek doesn't have an embeddings API; fall back to local
        return _get_local_embeddings()
    else:
        # Default: local HuggingFace embeddings
        return _get_local_embeddings()


def _get_local_embeddings():
    """Use BGE Chinese embedding model locally."""
    return HuggingFaceEmbeddings(
        model_name="BAAI/bge-small-zh-v1.5",
        model_kwargs={"device": "cpu"},
        encode_kwargs={"normalize_embeddings": True},
    )


def get_embedding_collection() -> Chroma:
    """Get or create a Chroma collection for document storage."""
    embeddings = get_embeddings()
    vector_store = Chroma(
        collection_name="knowledge_base",
        embedding_function=embeddings,
        persist_directory=settings.CHROMA_PERSIST_DIRECTORY,
    )
    return vector_store


def get_retriever_collection() -> Chroma:
    """Get the Chroma collection for retrieval (same as storage)."""
    return get_embedding_collection()
