import fastmcp
from mindbase.mcp.tools import rag
from mindbase.mcp.tools import protocols as proto_tools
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


@mcp.tool()
async def process_list(status: str = None) -> dict:
    """List active processes."""
    return await proto_tools.tool_process_list(status)


@mcp.tool()
async def process_status(process_id: str) -> dict:
    """Get status of a specific process."""
    return await proto_tools.tool_process_status(process_id)


@mcp.tool()
async def process_start(protocol_id: str, title: str) -> dict:
    """Start a new process from a protocol."""
    return await proto_tools.tool_process_start(protocol_id, title)


def get_mcp_app():
    """Vrátí ASGI app pro mount do FastAPI na /mcp."""
    return mcp.http_app(transport="streamable-http", path="/")
