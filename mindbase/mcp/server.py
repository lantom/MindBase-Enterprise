import fastmcp
from mindbase.mcp.tools import rag
from mindbase.db.connection import init_pool

mcp = fastmcp.FastMCP("mindbase")


@mcp.tool()
async def rag_search(query: str, limit: int = 10) -> dict:
    """Semantic search across organization documents."""
    return await rag.tool_rag_search(query, limit)


@mcp.tool()
async def rag_keyword_search(query: str, limit: int = 10) -> dict:
    """Keyword search across organization documents."""
    return await rag.tool_rag_keyword(query, limit)


@mcp.tool()
async def rag_get_document(doc_id: str) -> dict:
    """Retrieve full document content by ID."""
    return await rag.tool_rag_get_document(doc_id)


async def start_mcp_server(port: int = 8643):
    await init_pool()
    mcp.run(transport="streamable-http", port=port)
