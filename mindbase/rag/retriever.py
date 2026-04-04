from dataclasses import dataclass
from mindbase.db.connection import get_conn
from mindbase.rag.embeddings import embed


@dataclass
class SearchResult:
    id: str
    title: str
    source: str
    snippet: str
    score: float


async def semantic_search(query: str, limit: int = 10) -> list[SearchResult]:
    vector = await embed(query)
    vec_str = "[" + ",".join(str(v) for v in vector) + "]"
    async with get_conn() as conn:
        cur = await conn.execute(
            """SELECT id, title, source,
                      LEFT(content, 500) as snippet,
                      1 - (embedding <=> %s::vector) as score
               FROM documents
               WHERE embedding IS NOT NULL
               ORDER BY embedding <=> %s::vector
               LIMIT %s""",
            (vec_str, vec_str, limit)
        )
        return [SearchResult(*row) async for row in cur]


async def keyword_search(query: str, limit: int = 10) -> list[SearchResult]:
    terms = [t for t in query.lower().split() if len(t) > 2]
    if not terms:
        return []
    async with get_conn() as conn:
        like_clauses = " OR ".join(["LOWER(content) LIKE %s ESCAPE '\\\\'" ] * len(terms))
        # Escape LIKE metacharacters to prevent wildcard injection
        def escape_like(s: str) -> str:
            return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        params = [f"%{escape_like(t)}%" for t in terms] + [limit]
        cur = await conn.execute(
            f"SELECT id, title, source, LEFT(content,500), 0.5 FROM documents WHERE {like_clauses} LIMIT %s",
            params
        )
        return [SearchResult(*row) async for row in cur]
