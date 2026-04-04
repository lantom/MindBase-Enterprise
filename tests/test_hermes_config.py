from mindbase.hermes.config import generate_hermes_config


def test_config_has_mcp_server():
    cfg = generate_hermes_config()
    assert "mindbase" in cfg["mcp_servers"]
    assert cfg["mcp_servers"]["mindbase"]["transport"] == "streamable-http"


def test_config_has_memory_sources():
    cfg = generate_hermes_config()
    sources = cfg["memory"]["sources"]
    types = [s["type"] for s in sources]
    assert "mcp" in types
    assert "native" in types
