from mindbase.db.queries.protocols import list_processes, get_process, create_process, update_process_status


async def tool_process_list(status: str | None = None) -> dict:
    rows = await list_processes(status)
    return {"processes": [{"id": r.id, "title": r.title, "status": r.status} for r in rows]}


async def tool_process_status(process_id: str) -> dict:
    p = await get_process(process_id)
    if not p:
        return {"error": "Process not found"}
    return {"id": p.id, "status": p.status, "title": p.title}


async def tool_process_start(protocol_id: str, title: str, input_data: dict = {}) -> dict:
    proc_id = await create_process(protocol_id, title, input_data)
    return {"id": proc_id, "status": "pending"}
