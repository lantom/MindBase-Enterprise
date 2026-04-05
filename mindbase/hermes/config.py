import yaml
import pathlib
import os
from mindbase.config import get_settings

SKILLS_DIR = pathlib.Path(__file__).parent.parent / "skills"


def generate_hermes_config() -> dict:
    s = get_settings()
    model_cfg: dict = {
        "api_key": s.llm_api_key,
        "model": s.llm_model,
        "base_url": "http://localhost:3000/internal/llm",
    }
    cfg: dict = {
        "model": model_cfg,
        "memory": {
            "sources": [
                {
                    "type": "mcp",
                    "server": "mindbase",
                    "tool": "rag_search",
                    "name": "Organization Knowledge",
                },
                {"type": "native"},
            ]
        },
        "mcp_servers": {
            "mindbase": {
                "url": s.hermes_mcp_url,
                "transport": "streamable-http",
            }
        },
        "skills_dirs": [str(SKILLS_DIR)],
        "gateway": {"platform": "api_server", "port": 8642},
        "log_level": s.log_level,
    }
    return cfg


def write_hermes_config(path: str = None) -> str:
    cfg = generate_hermes_config()
    target = pathlib.Path(path or os.path.expanduser("~/.hermes/config.yaml"))
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(yaml.dump(cfg, default_flow_style=False), encoding="utf-8")
    return str(target)
