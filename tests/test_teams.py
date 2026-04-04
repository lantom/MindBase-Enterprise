import pytest
from mindbase.gateway.teams import TeamsAdapter


@pytest.mark.asyncio
async def test_connect_raises_without_config(monkeypatch):
    monkeypatch.setenv("TEAMS_APP_ID", "")
    # Clear lru_cache so the empty env var is picked up
    from mindbase.config import get_settings
    get_settings.cache_clear()
    adapter = TeamsAdapter()
    with pytest.raises(RuntimeError, match="TEAMS_APP_ID"):
        await adapter.connect()
    # Restore cache
    get_settings.cache_clear()
