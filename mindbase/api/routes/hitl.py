from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from mindbase.db.connection import get_conn

router = APIRouter()


class HitlDecision(BaseModel):
    action: str   # approve | reject | modify
    respondedBy: str = "user"
    comment: str = ""


@router.post("/hitl/{ticket_id}")
async def resolve_hitl(ticket_id: str, body: HitlDecision):
    async with get_conn() as conn:
        cur = await conn.execute(
            "UPDATE hitl_tickets SET status='resolved', decision=%s, decided_at=NOW() WHERE id=%s RETURNING id",
            (body.action, ticket_id)
        )
        if not await cur.fetchone():
            raise HTTPException(404, "Ticket not found")
    return {"id": ticket_id, "decision": body.action}


@router.get("/hitl/{ticket_id}")
async def get_hitl(ticket_id: str):
    async with get_conn() as conn:
        cur = await conn.execute(
            "SELECT id, status, decision FROM hitl_tickets WHERE id=%s", (ticket_id,)
        )
        row = await cur.fetchone()
        if not row:
            raise HTTPException(404)
        return {"id": str(row[0]), "status": row[1], "decision": row[2]}
