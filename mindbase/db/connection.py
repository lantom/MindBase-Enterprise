from contextlib import asynccontextmanager
from typing import AsyncGenerator
import pathlib
import psycopg_pool
from mindbase.config import get_settings

_pool: psycopg_pool.AsyncConnectionPool | None = None


async def init_pool() -> None:
    global _pool
    s = get_settings()
    _pool = psycopg_pool.AsyncConnectionPool(
        s.database_url, min_size=2, max_size=10, open=False
    )
    await _pool.open()


async def close_pool() -> None:
    if _pool:
        await _pool.close()


@asynccontextmanager
async def get_conn() -> AsyncGenerator:
    assert _pool, "Pool not initialized"
    async with _pool.connection() as conn:
        yield conn


async def run_migrations(conn) -> None:
    migrations_dir = pathlib.Path(__file__).parent / "migrations"
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY)
    """)
    for sql_file in sorted(migrations_dir.glob("*.sql")):
        async with conn.cursor() as cur:
            await cur.execute("SELECT 1 FROM _migrations WHERE name=%s", (sql_file.name,))
            if await cur.fetchone():
                continue
        await conn.execute(sql_file.read_text())
        await conn.execute("INSERT INTO _migrations VALUES (%s)", (sql_file.name,))
    await conn.commit()
