from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from mindbase.api.middleware.auth import ApiKeyMiddleware
from mindbase.db.connection import init_pool, close_pool


def create_app() -> FastAPI:
    app = FastAPI(title="MindBase Enterprise", version="5.0.0")
    app.add_middleware(ApiKeyMiddleware)
    app.add_middleware(CORSMiddleware, allow_origins=["*"],
                       allow_methods=["*"], allow_headers=["*"])

    @app.on_event("startup")
    async def startup():
        await init_pool()

    @app.on_event("shutdown")
    async def shutdown():
        await close_pool()

    @app.get("/health")
    async def health():
        return {"status": "ok", "version": "5.0.0"}

    from mindbase.api.routes import (
        conversations, documents, chat, protocols, processes, hitl, observer, agents
    )
    for router in [conversations.router, documents.router, chat.router,
                   protocols.router, processes.router, hitl.router,
                   observer.router, agents.router]:
        app.include_router(router, prefix="/api/v1")

    return app
