import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from mindbase.api.middleware.auth import ApiKeyMiddleware
from mindbase.db.connection import init_pool, close_pool
from mindbase.config import get_settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_pool()
    # Regenerate Hermes config at startup so MCP URL is always current
    try:
        from mindbase.hermes.config import write_hermes_config
        write_hermes_config()
    except Exception as e:
        logging.getLogger(__name__).warning("Hermes config regeneration failed: %s", e)
    yield
    await close_pool()
    from mindbase.hermes.client import _hermes
    if _hermes is not None:
        await _hermes.close()


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(title="MindBase Enterprise", version="5.0.0", lifespan=lifespan)
    app.add_middleware(ApiKeyMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://localhost:3000"],
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["X-API-Key", "Content-Type", "Accept"],
    )

    @app.get("/health")
    async def health():
        return {"status": "ok", "version": "5.0.0"}

    from mindbase.api.routes import (
        conversations, documents, chat, protocols, processes, hitl, observer, agents,
        llm_proxy,
    )
    for router in [conversations.router, documents.router, chat.router,
                   protocols.router, processes.router, hitl.router,
                   observer.router, agents.router]:
        app.include_router(router, prefix="/api/v1")
    app.include_router(llm_proxy.router, prefix="/internal/llm")

    # Mount MCP server — RAG a process tools pro Hermes
    from mindbase.mcp.server import get_mcp_app
    app.mount("/mcp", get_mcp_app())

    return app
