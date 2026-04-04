import httpx
from mindbase.config import get_settings

_client: httpx.AsyncClient | None = None


def _get_client() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(timeout=30)
    return _client


async def embed(text: str) -> list[float]:
    s = get_settings()
    client = _get_client()
    if s.embedding_provider == "ollama":
        r = await client.post(f"{s.embedding_url}/api/embeddings",
                              json={"model": s.embedding_model, "prompt": text})
        r.raise_for_status()
        return r.json()["embedding"]
    # OpenAI-compatible fallback
    r = await client.post(f"{s.embedding_url}/v1/embeddings",
                          headers={"Authorization": f"Bearer {s.llm_api_key}"},
                          json={"model": s.embedding_model, "input": text})
    r.raise_for_status()
    return r.json()["data"][0]["embedding"]
