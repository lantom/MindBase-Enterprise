from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient
from mindbase.api.app import create_app
from mindbase.db.queries.conversations import ConversationRow
from datetime import datetime

client = TestClient(create_app())
HEADERS = {"X-API-Key": "dev-mindbase-key"}
NOW = datetime(2026, 4, 4, 12, 0, 0)


def test_list_conversations():
    row = ConversationRow("abc", "Test", NOW, NOW)
    with patch("mindbase.api.routes.conversations.list_conversations", AsyncMock(return_value=[row])):
        r = client.get("/api/v1/conversations", headers=HEADERS)
    assert r.status_code == 200
    assert r.json()[0]["id"] == "abc"


def test_delete_conversation():
    with patch("mindbase.api.routes.conversations.delete_conversation", AsyncMock()):
        r = client.delete("/api/v1/conversations/abc", headers=HEADERS)
    assert r.status_code == 204
