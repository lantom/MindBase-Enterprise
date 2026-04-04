import httpx
from mindbase.config import get_settings


async def embed(text: str) -> list[float]:
    s = get_settings()
    if s.embedding_provider == "ollama":
        r = httpx.post(f"{s.embedding_url}/api/embeddings",
                       json={"model": s.embedding_model, "prompt": text})
        r.raise_for_status()
        return r.json()["embedding"]
    # OpenAI-compatible fallback
    r = httpx.post(f"{s.embedding_url}/v1/embeddings",
                   headers={"Authorization": f"Bearer {s.llm_api_key}"},
                   json={"model": s.embedding_model, "input": text})
    r.raise_for_status()
    return r.json()["data"][0]["embedding"]
