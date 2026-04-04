import pytest
from mindbase.db.connection import init_pool, close_pool, get_conn


@pytest.mark.integration
async def test_pool_connect():
    await init_pool()
    async with get_conn() as conn:
        cur = await conn.execute("SELECT 1")
        row = await cur.fetchone()
        assert row[0] == 1
    await close_pool()
