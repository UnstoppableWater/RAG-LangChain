from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_core.documents import Document


def split_documents(
    docs: list[Document],
    chunk_size: int = 1000,
    chunk_overlap: int = 200,
    doc_id: int = 0,
) -> list[Document]:
    """Split documents into chunks with metadata enrichment."""
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        separators=["\n\n", "\n", "。", ".", "！", "!", "？", "?", "；", ";", " ", ""],
        length_function=len,
        is_separator_regex=False,
    )

    chunks = text_splitter.split_documents(docs)

    # Enrich metadata
    for i, chunk in enumerate(chunks):
        chunk.metadata.update({
            "chunk_index": i,
            "doc_id": doc_id,
            "chunk_size": len(chunk.page_content),
        })

    return chunks
