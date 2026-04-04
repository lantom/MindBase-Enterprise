from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient
from mindbase.api.app import create_app

client = TestClient(create_app())
HEADERS = {"X-API-Key": "dev-mindbase-key"}


def test_get_document_not_found():
    with patch("mindbase.api.routes.documents.get_document", AsyncMock(return_value=None)):
        r = client.get("/api/v1/documents/nonexistent", headers=HEADERS)
    assert r.status_code == 404
