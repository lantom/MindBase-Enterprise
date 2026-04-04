import pytest
from mindbase.mcp.server import get_mcp_app

def test_get_mcp_app_returns_asgi():
    """get_mcp_app() musí vrátit ASGI-kompatibilní objekt."""
    app = get_mcp_app()
    assert callable(app)  # ASGI apps are callable
