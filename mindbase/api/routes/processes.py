from fastapi import APIRouter, HTTPException, BackgroundTasks
from pydantic import BaseModel
from mindbase.db.queries.protocols import list_processes, get_process, create_process, update_process_status

router = APIRouter()


class StartProcessBody(BaseModel):
    protocol_id: str
    title: str
    input: dict = {}


@router.get("/processes")
async def get_processes(status: str | None = None):
    rows = await list_processes(status)
    return [{"id": r.id, "title": r.title, "status": r.status,
             "startedAt": str(r.started_at) if r.started_at else None} for r in rows]


@router.post("/processes", status_code=201)
async def start_process(body: StartProcessBody, background_tasks: BackgroundTasks):
    proc_id = await create_process(body.protocol_id, body.title, body.input)
    return {"id": proc_id, "status": "pending"}


@router.get("/processes/{proc_id}")
async def get_process_detail(proc_id: str):
    p = await get_process(proc_id)
    if not p:
        raise HTTPException(404)
    return {"id": p.id, "title": p.title, "status": p.status,
            "input": p.input, "startedAt": str(p.started_at) if p.started_at else None}


@router.patch("/processes/{proc_id}")
async def patch_process(proc_id: str, body: dict):
    if "status" in body:
        await update_process_status(proc_id, body["status"])
    return {"id": proc_id}
