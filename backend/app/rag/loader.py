"""Document loaders using standalone libraries (avoid heavy langchain_community deps)."""
from langchain_core.documents import Document
import os


def load_pdf(file_path: str) -> list[Document]:
    from pypdf import PdfReader
    reader = PdfReader(file_path)
    docs = []
    for i, page in enumerate(reader.pages):
        text = page.extract_text()
        if text and text.strip():
            docs.append(Document(
                page_content=text.strip(),
                metadata={"page": i + 1, "source_file": os.path.basename(file_path), "file_type": "pdf"},
            ))
    return docs


def load_txt(file_path: str) -> list[Document]:
    with open(file_path, "r", encoding="utf-8") as f:
        text = f.read()
    if not text.strip():
        return []
    return [Document(
        page_content=text,
        metadata={"source_file": os.path.basename(file_path), "file_type": "txt"},
    )]


def load_md(file_path: str) -> list[Document]:
    with open(file_path, "r", encoding="utf-8") as f:
        text = f.read()
    if not text.strip():
        return []
    return [Document(
        page_content=text,
        metadata={"source_file": os.path.basename(file_path), "file_type": "md"},
    )]


def load_csv(file_path: str) -> list[Document]:
    import csv
    docs = []
    with open(file_path, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for i, row in enumerate(reader):
            content = ", ".join(f"{k}: {v}" for k, v in row.items())
            docs.append(Document(
                page_content=content,
                metadata={"row": i + 1, "source_file": os.path.basename(file_path), "file_type": "csv"},
            ))
    return docs


def load_docx(file_path: str) -> list[Document]:
    from docx import Document as DocxDocument
    doc = DocxDocument(file_path)
    texts = []
    for para in doc.paragraphs:
        if para.text.strip():
            texts.append(para.text)
    if not texts:
        return []
    return [Document(
        page_content="\n".join(texts),
        metadata={"source_file": os.path.basename(file_path), "file_type": "docx"},
    )]


LOADER_MAP = {
    "pdf": load_pdf,
    "txt": load_txt,
    "md": load_md,
    "csv": load_csv,
    "docx": load_docx,
}


def load_document(file_path: str, file_type: str) -> list[Document]:
    """Load a document based on its file type and return a list of LangChain Documents."""
    loader = LOADER_MAP.get(file_type.lower())
    if loader is None:
        raise ValueError(f"Unsupported file type: {file_type}")
    return loader(file_path)
