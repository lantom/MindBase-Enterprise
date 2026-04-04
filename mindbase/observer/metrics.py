from dataclasses import dataclass
from mindbase.db.connection import get_conn


@dataclass
class AgentMetrics:
    agent_id: str
    total_tasks: int
    failed_tasks: int
    error_rate: float
    avg_duration_ms: float


async def collect_agent_metrics(window_hours: int = 24) -> list[AgentMetrics]:
    async with get_conn() as conn:
        cur = await conn.execute(
            """SELECT agent_id,
                      COUNT(*) as total,
                      COUNT(*) FILTER (WHERE status='failed') as failed,
                      AVG(EXTRACT(EPOCH FROM (completed_at - created_at)) * 1000) as avg_ms
               FROM process_tasks
               WHERE created_at > NOW() - INTERVAL '%s hours'
                 AND agent_id IS NOT NULL
               GROUP BY agent_id""",
            (window_hours,)
        )
        results = []
        async for row in cur:
            agent_id, total, failed, avg_ms = row
            results.append(AgentMetrics(
                str(agent_id), int(total), int(failed or 0),
                float(failed or 0) / max(int(total), 1),
                float(avg_ms or 0)
            ))
        return results


async def get_process_stats(window_hours: int = 24) -> dict:
    async with get_conn() as conn:
        cur = await conn.execute(
            """SELECT status, COUNT(*) FROM processes
               WHERE created_at > NOW() - INTERVAL '%s hours'
               GROUP BY status""",
            (window_hours,)
        )
        return {row[0]: row[1] async for row in cur}
