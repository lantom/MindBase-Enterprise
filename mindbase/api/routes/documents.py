from fastapi import APIRouter, HTTPException
from mindbase.db.queries.documents import list_documents, get_document

router = APIRouter()


@router.get("/documents")
async def get_documents(limit: int = 50, offset: int = 0):
    rows = await list_documents(limit, offset)
    return [{"id": r.id, "title": r.title, "source": r.source,
             "createdAt": r.created_at} for r in rows]


@router.get("/documents/{doc_id}")
async def get_document_detail(doc_id: str):
    doc = await get_document(doc_id)
    if not doc:
        raise HTTPException(404, "Document not found")
    return {"id": doc.id, "title": doc.title, "source": doc.source,
            "content": doc.content, "metadata": doc.metadata,
            "createdAt": doc.created_at}
