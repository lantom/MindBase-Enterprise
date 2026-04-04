import pytest
from mindbase.mcp.server import get_mcp_app
from mindbase.config import get_settings

def test_get_mcp_app_returns_asgi():
    """get_mcp_app() musí vrátit ASGI-kompatibilní objekt."""
    app = get_mcp_app()
    assert callable(app)  # ASGI apps are callable

def test_hermes_mcp_url_default():
    """hermes_mcp_url musí ukazovat na /mcp endpoint v rámci FastAPI."""
    get_settings.cache_clear()  # Clear LRU cache to ensure fresh settings
    s = get_settings()
    assert s.hermes_mcp_url == "http://localhost:3000/mcp"
