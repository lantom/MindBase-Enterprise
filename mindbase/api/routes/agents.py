from fastapi import APIRouter
from mindbase.db.connection import get_conn

router = APIRouter()


@router.get("/agents")
async def list_agents():
    async with get_conn() as conn:
        cur = await conn.execute(
            "SELECT id, name, llm_model, status, created_at FROM agent_registry ORDER BY name"
        )
        return [{"id": str(r[0]), "name": r[1], "model": r[2],
                 "status": r[3], "createdAt": str(r[4])} async for r in cur]
