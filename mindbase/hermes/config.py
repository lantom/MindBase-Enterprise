import yaml
import pathlib
import os
from mindbase.config import get_settings

SKILLS_DIR = pathlib.Path(__file__).parent.parent / "skills"


def generate_hermes_config() -> dict:
    s = get_settings()
    return {
        "model": {"provider": "openai_compatible",
                  "base_url": "http://localhost:3000/internal/llm",
                  "api_key": s.api_key,
                  "model": s.llm_model},
        "mcp_servers": {
            "mindbase": {
                "url": s.hermes_mcp_url,
                "transport": "streamable-http",
            }
        },
        "memory": {
            "sources": [
                {"type": "mcp", "server": "mindbase",
                 "tool": "rag_search", "name": "Organization Knowledge"},
                {"type": "native"},
            ]
        },
        "skills_dirs": [str(SKILLS_DIR)],
        "gateway": {"platform": "api_server", "port": 8642},
        "log_level": s.log_level,
    }


def write_hermes_config(path: str = None) -> str:
    cfg = generate_hermes_config()
    target = pathlib.Path(path or os.path.expanduser("~/.hermes/config.yaml"))
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(yaml.dump(cfg, default_flow_style=False))
    return str(target)
