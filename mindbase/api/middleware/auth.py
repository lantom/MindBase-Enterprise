from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from mindbase.config import get_settings

EXEMPT = {"/health", "/docs", "/openapi.json"}
# Internal LLM proxy is localhost-only, exempt from API key auth
EXEMPT_PREFIXES = {"/internal/llm", "/mcp"}


class ApiKeyMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        if path in EXEMPT:
            return await call_next(request)
        if any(path.startswith(p) for p in EXEMPT_PREFIXES):
            return await call_next(request)
        key = request.headers.get("X-API-Key", "")
        if key != get_settings().api_key:
            return JSONResponse({"error": "Unauthorized"}, status_code=401)
        return await call_next(request)
