from fastapi import APIRouter, HTTPException, BackgroundTasks
from pydantic import BaseModel
from mindbase.db.queries.protocols import list_processes, get_process, create_process, update_process_status, get_protocol
from mindbase.protocol.engine import ProtocolEngine, TaskNode

router = APIRouter()

_engine = ProtocolEngine()


def _parse_tasks(graph: dict) -> list[TaskNode]:
    return [
        TaskNode(
            key=t["key"],
            task_type=t.get("type", "agent"),
            depends_on=t.get("depends_on", []),
            agent_id=t.get("agent_id", None),
            prompt=t.get("prompt", ""),
        )
        for t in graph.get("tasks", [])
    ]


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
    protocol = await get_protocol(body.protocol_id)
    if protocol and protocol.graph:
        tasks = _parse_tasks(protocol.graph)
        if tasks:
            background_tasks.add_task(_engine.run_process, proc_id, tasks)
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
