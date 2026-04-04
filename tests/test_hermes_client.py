import json
import pytest
from unittest.mock import AsyncMock, patch, MagicMock
from mindbase.hermes.client import HermesClient


@pytest.mark.asyncio
async def test_chat_returns_content():
    mock_resp = MagicMock()
    mock_resp.raise_for_status = MagicMock()
    mock_resp.json.return_value = {
        "choices": [{"message": {"content": "Hello!"}}]
    }
    with patch("httpx.AsyncClient.post", AsyncMock(return_value=mock_resp)):
        client = HermesClient()
        result = await client.chat([{"role": "user", "content": "Hi"}])
    assert result == "Hello!"
