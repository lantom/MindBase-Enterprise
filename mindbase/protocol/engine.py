import asyncio
from dataclasses import dataclass, field
from mindbase.db.queries.protocols import get_process, update_process_status
from mindbase.hermes.client import get_hermes


@dataclass
class TaskNode:
    key: str
    task_type: str
    depends_on: list[str]
    agent_id: str | None
    prompt: str
    id: str = ""
    status: str = "pending"
    result: dict = field(default_factory=dict)


class ProtocolEngine:
    def __init__(self, max_concurrency: int = 3):
        self._sem = asyncio.Semaphore(max_concurrency)

    def resolve_execution_order(self, tasks: list[TaskNode]) -> list[list[TaskNode]]:
        """Returns waves of tasks that can run in parallel."""
        completed: set[str] = set()
        remaining = list(tasks)
        waves: list[list[TaskNode]] = []
        while remaining:
            wave = [t for t in remaining if all(d in completed for d in t.depends_on)]
            if not wave:
                raise ValueError(f"Circular dependency or unresolved deps: {[t.key for t in remaining]}")
            waves.append(wave)
            completed.update(t.key for t in wave)
            remaining = [t for t in remaining if t.key not in completed]
        return waves

    async def execute_task(self, task: TaskNode, process_context: dict) -> dict:
        async with self._sem:
            hermes = get_hermes()
            messages = [
                {"role": "system", "content": f"You are a MindBase agent executing task: {task.key}"},
                {"role": "user", "content": task.prompt.format(**process_context)}
            ]
            result = await hermes.chat(messages)
            return {"output": result, "task_key": task.key}

    async def run_process(self, process_id: str, tasks: list[TaskNode]) -> None:
        await update_process_status(process_id, "running")
        context: dict = {}
        try:
            waves = self.resolve_execution_order(tasks)
            for wave in waves:
                results = await asyncio.gather(
                    *[self.execute_task(t, context) for t in wave],
                    return_exceptions=True
                )
                for task, result in zip(wave, results):
                    if isinstance(result, Exception):
                        await update_process_status(process_id, "failed")
                        return
                    context[task.key] = result
            await update_process_status(process_id, "completed")
        except Exception:
            await update_process_status(process_id, "failed")
