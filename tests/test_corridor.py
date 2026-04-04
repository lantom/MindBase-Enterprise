import pytest
from unittest.mock import AsyncMock, patch
from mindbase.protocol.corridor import CorridorEngine, Checkpoint, CheckpointPolicy


@pytest.mark.asyncio
async def test_auto_approve_always_passes():
    engine = CorridorEngine()
    cp = Checkpoint("gate1", CheckpointPolicy.AUTO_APPROVE)
    with patch.object(engine, "_audit_log", AsyncMock()):
        passed, reason = await engine.evaluate(cp, {}, "proc1")
    assert passed
    assert reason == "auto_approved"


@pytest.mark.asyncio
async def test_strict_fail_returns_false():
    engine = CorridorEngine()
    cp = Checkpoint("gate2", CheckpointPolicy.STRICT, criteria="must_pass")
    with patch.object(engine, "_create_hitl_ticket", AsyncMock(return_value="ticket1")):
        passed, reason = await engine.evaluate(cp, {}, "proc1")
    assert not passed
