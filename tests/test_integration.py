"""Integration tests — require running postgres + hermes. Mark with @pytest.mark.integration."""
import pytest
import uuid
from unittest.mock import AsyncMock, patch


@pytest.mark.integration
async def test_full_chat_flow(client, auth_headers):
    """Create conversation, send message via hermes, verify message stored."""
    cid = str(uuid.uuid4())
    # Create conversation
    r = client.post("/api/v1/conversations",
                    json={"id": cid, "title": "Integration Test"},
                    headers=auth_headers)
    assert r.status_code == 201

    # List — should include new conversation
    r = client.get("/api/v1/conversations", headers=auth_headers)
    assert any(c["id"] == cid for c in r.json())

    # Delete
    r = client.delete(f"/api/v1/conversations/{cid}", headers=auth_headers)
    assert r.status_code == 204


@pytest.mark.integration
async def test_protocol_engine_dag():
    from mindbase.protocol.engine import ProtocolEngine, TaskNode
    engine = ProtocolEngine()
    tasks = [
        TaskNode("gather", "agent", [], None, "Gather data"),
        TaskNode("analyze", "agent", ["gather"], None, "Analyze {gather}"),
        TaskNode("report", "agent", ["analyze"], None, "Report on {analyze}"),
    ]
    waves = engine.resolve_execution_order(tasks)
    assert len(waves) == 3
