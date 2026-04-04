import httpx
from typing import AsyncIterator
from mindbase.config import get_settings


class HermesClient:
    def __init__(self):
        self.base = get_settings().hermes_api_url
        self._client = httpx.AsyncClient(timeout=120)

    async def chat_stream(
        self,
        messages: list[dict],
        model: str | None = None,
        session_id: str | None = None,
        tools: list[dict] | None = None,
    ) -> AsyncIterator[str]:
        """Yield SSE data chunks from hermes /v1/chat/completions."""
        headers = {"Accept": "text/event-stream"}
        if session_id:
            headers["X-Hermes-Session-Id"] = session_id
        payload = {
            "model": model or get_settings().llm_model,
            "messages": messages,
            "stream": True,
        }
        if tools:
            payload["tools"] = tools
        async with self._client.stream(
            "POST", f"{self.base}/v1/chat/completions",
            json=payload, headers=headers
        ) as resp:
            resp.raise_for_status()
            async for line in resp.aiter_lines():
                if line.startswith("data: ") and line != "data: [DONE]":
                    yield line[6:]

    async def chat(self, messages: list[dict], session_id: str | None = None) -> str:
        """Non-streaming chat, returns full content."""
        headers = {}
        if session_id:
            headers["X-Hermes-Session-Id"] = session_id
        payload = {
            "model": get_settings().llm_model,
            "messages": messages,
            "stream": False,
        }
        resp = await self._client.post(
            f"{self.base}/v1/chat/completions",
            json=payload, headers=headers
        )
        resp.raise_for_status()
        return resp.json()["choices"][0]["message"]["content"]

    async def close(self):
        await self._client.aclose()


_hermes: HermesClient | None = None


def get_hermes() -> HermesClient:
    global _hermes
    if _hermes is None:
        _hermes = HermesClient()
    return _hermes
