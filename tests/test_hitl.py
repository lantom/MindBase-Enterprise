from unittest.mock import AsyncMock, patch, MagicMock
from fastapi.testclient import TestClient
from mindbase.api.app import create_app

client = TestClient(create_app())
HEADERS = {"X-API-Key": "dev-mindbase-key"}


def test_hitl_not_found():
    mock_conn = MagicMock()
    mock_cur = MagicMock()
    mock_cur.fetchone = AsyncMock(return_value=None)
    mock_conn.execute = AsyncMock(return_value=mock_cur)
    mock_conn.__aenter__ = AsyncMock(return_value=mock_conn)
    mock_conn.__aexit__ = AsyncMock(return_value=False)

    mock_ctx = MagicMock()
    mock_ctx.__aenter__ = AsyncMock(return_value=mock_conn)
    mock_ctx.__aexit__ = AsyncMock(return_value=False)

    with patch("mindbase.api.routes.hitl.get_conn", return_value=mock_ctx):
        r = client.post("/api/v1/hitl/nonexistent",
                        json={"action": "approve", "respondedBy": "user"},
                        headers=HEADERS)
    assert r.status_code == 404
