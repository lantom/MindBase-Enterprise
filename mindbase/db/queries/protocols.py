import json
from dataclasses import dataclass
from mindbase.db.connection import get_conn


@dataclass
class ProcessRow:
    id: str
    protocol_id: str
    title: str
    status: str
    input: dict
    context: dict
    sla_deadline: str | None
    started_at: str | None
    completed_at: str | None
    created_at: str


async def list_processes(status: str | None = None) -> list[ProcessRow]:
    async with get_conn() as conn:
        if status:
            cur = await conn.execute(
                "SELECT id, protocol_id, title, status, input, context, sla_deadline, started_at, completed_at, created_at FROM processes WHERE status=%s ORDER BY created_at DESC",
                (status,)
            )
        else:
            cur = await conn.execute(
                "SELECT id, protocol_id, title, status, input, context, sla_deadline, started_at, completed_at, created_at FROM processes ORDER BY created_at DESC"
            )
        return [ProcessRow(*row) async for row in cur]


async def get_process(id: str) -> ProcessRow | None:
    async with get_conn() as conn:
        cur = await conn.execute(
            "SELECT id, protocol_id, title, status, input, context, sla_deadline, started_at, completed_at, created_at FROM processes WHERE id=%s",
            (id,)
        )
        row = await cur.fetchone()
        return ProcessRow(*row) if row else None


async def create_process(protocol_id: str, title: str, input_data: dict) -> str:
    async with get_conn() as conn:
        cur = await conn.execute(
            "INSERT INTO processes (protocol_id, title, input) VALUES (%s,%s,%s) RETURNING id",
            (protocol_id, title, json.dumps(input_data))
        )
        row = await cur.fetchone()
        return str(row[0])


async def update_process_status(id: str, status: str) -> None:
    async with get_conn() as conn:
        await conn.execute(
            "UPDATE processes SET status=%s WHERE id=%s",
            (status, id)
        )


@dataclass
class ProtocolRow:
    id: str
    name: str
    version: str
    graph: dict


async def get_protocol(id: str) -> ProtocolRow | None:
    async with get_conn() as conn:
        cur = await conn.execute(
            "SELECT id, name, version, graph FROM protocols WHERE id=%s",
            (id,)
        )
        row = await cur.fetchone()
        return ProtocolRow(*row) if row else None
