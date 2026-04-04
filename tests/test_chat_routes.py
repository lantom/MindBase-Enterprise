from unittest.mock import AsyncMock, patch, MagicMock
import json
from fastapi.testclient import TestClient
from mindbase.api.app import create_app

client = TestClient(create_app())
HEADERS = {"X-API-Key": "dev-mindbase-key"}


def test_generate_title():
    with patch("mindbase.api.routes.chat.get_hermes") as mock_h:
        mock_h.return_value.chat = AsyncMock(return_value="Test Title")
        r = client.post("/api/v1/chat/generate-title",
                        json={"message": "Tell me about Python"},
                        headers=HEADERS)
    assert r.status_code == 200
    assert r.json()["title"] == "Test Title"
