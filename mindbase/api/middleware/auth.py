from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from mindbase.config import get_settings

EXEMPT = {"/health", "/docs", "/openapi.json"}


class ApiKeyMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        if request.url.path in EXEMPT:
            return await call_next(request)
        key = request.headers.get("X-API-Key", "")
        if key != get_settings().api_key:
            return JSONResponse({"error": "Unauthorized"}, status_code=401)
        return await call_next(request)
