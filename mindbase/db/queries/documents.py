from dataclasses import dataclass
from mindbase.db.connection import get_conn


@dataclass
class DocumentRow:
    id: str
    title: str
    source: str
    content: str
    metadata: dict
    created_at: str


async def list_documents(limit: int = 50, offset: int = 0) -> list[DocumentRow]:
    async with get_conn() as conn:
        cur = await conn.execute(
            "SELECT id, title, source_type || ':' || source_id AS source, content, metadata, ingested_at FROM documents ORDER BY ingested_at DESC LIMIT %s OFFSET %s",
            (limit, offset)
        )
        return [DocumentRow(*row) async for row in cur]


async def get_document(id: str) -> DocumentRow | None:
    async with get_conn() as conn:
        cur = await conn.execute(
            "SELECT id, title, source_type || ':' || source_id AS source, content, metadata, ingested_at FROM documents WHERE id=%s",
            (id,)
        )
        row = await cur.fetchone()
        return DocumentRow(*row) if row else None
