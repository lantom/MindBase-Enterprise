from mindbase.rag.retriever import semantic_search, keyword_search
from mindbase.db.queries.documents import get_document


async def tool_rag_search(query: str, limit: int = 10) -> dict:
    results = await semantic_search(query, limit)
    return {"results": [{"id": r.id, "title": r.title, "source": r.source,
                         "snippet": r.snippet, "score": round(r.score, 3)}
                        for r in results]}


async def tool_rag_keyword(query: str, limit: int = 10) -> dict:
    results = await keyword_search(query, limit)
    return {"results": [{"id": r.id, "title": r.title, "snippet": r.snippet}
                        for r in results]}


async def tool_rag_get_document(doc_id: str) -> dict:
    doc = await get_document(doc_id)
    if not doc:
        return {"error": "Document not found"}
    return {"id": doc.id, "title": doc.title, "content": doc.content,
            "source": doc.source, "metadata": doc.metadata}
