from datetime import datetime, timezone
from dataclasses import dataclass
from mindbase.db.connection import get_conn


@dataclass
class SlaStatus:
    process_id: str
    deadline: datetime
    elapsed_pct: float
    breached: bool


async def check_active_slas(warning_threshold: float = 0.8) -> list[SlaStatus]:
    """Returns processes approaching or past their SLA deadline."""
    now = datetime.now(timezone.utc)
    async with get_conn() as conn:
        cur = await conn.execute(
            """SELECT id, sla_deadline, started_at FROM processes
               WHERE status='running' AND sla_deadline IS NOT NULL"""
        )
        results = []
        async for row in cur:
            proc_id, deadline, started = row
            if not started:
                continue
            total = (deadline - started).total_seconds()
            elapsed = (now - started).total_seconds()
            pct = min(elapsed / total, 1.0) if total > 0 else 1.0
            if pct >= warning_threshold:
                results.append(SlaStatus(str(proc_id), deadline, pct, pct >= 1.0))
        return results


async def record_sla_breach(process_id: str) -> None:
    async with get_conn() as conn:
        await conn.execute(
            "INSERT INTO audit_log (process_id, event, data) VALUES (%s,'sla_breach','{}') ON CONFLICT DO NOTHING",
            (process_id,)
        )
