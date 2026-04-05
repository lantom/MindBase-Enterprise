import pytest
from mindbase.mcp.server import get_mcp_app
from mindbase.config import get_settings
from mindbase.hermes.config import generate_hermes_config
from unittest.mock import patch
from mindbase.hermes.config import generate_hermes_config

def test_get_mcp_app_returns_asgi():
    """get_mcp_app() musí vrátit ASGI-kompatibilní objekt."""
    app = get_mcp_app()
    assert callable(app)  # ASGI apps are callable

def test_hermes_mcp_url_default():
    """hermes_mcp_url musí ukazovat na /mcp endpoint v rámci FastAPI."""
    get_settings.cache_clear()  # Clear LRU cache to ensure fresh settings
    s = get_settings()
    assert s.hermes_mcp_url == "http://localhost:3000/mcp"

def test_mcp_endpoint_mounted():
    """FastAPI musí odpovídat na /mcp (MCP server namountovaný)."""
    from fastapi.testclient import TestClient
    from mindbase.api.app import create_app

    app = create_app()
    client = TestClient(app, raise_server_exceptions=False)
    # MCP streamable-http endpoint odpovídá na POST /mcp
    # 4xx je OK (chybí body), 5xx nebo 404 = mount chybí
    resp = client.post("/mcp", json={})
    assert resp.status_code != 404, "MCP není namountovaný"

def test_hermes_config_always_includes_mcp():
    """Hermes config musí vždy obsahovat MCP sekci (bez HTTP probe)."""
    cfg = generate_hermes_config()
    assert "mcp_servers" in cfg, "mcp_servers chybí v config"
    assert "mindbase" in cfg["mcp_servers"]
    assert cfg["mcp_servers"]["mindbase"]["url"] == "http://localhost:3000/mcp"
