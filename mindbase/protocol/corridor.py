from dataclasses import dataclass
from enum import Enum
from mindbase.db.connection import get_conn


class CheckpointPolicy(str, Enum):
    STRICT = "strict"
    RETRY = "retry"
    AUTO_APPROVE = "auto_approve"
    SKIP_WITH_AUDIT = "skip_with_audit"


@dataclass
class Checkpoint:
    key: str
    policy: CheckpointPolicy
    max_retries: int = 3
    criteria: str = ""


class CorridorEngine:
    async def evaluate(self, checkpoint: Checkpoint, result: dict, process_id: str) -> tuple[bool, str]:
        """Returns (passed, reason). On strict failure creates HITL ticket."""
        if checkpoint.policy == CheckpointPolicy.AUTO_APPROVE:
            await self._audit_log(process_id, checkpoint.key, "auto_approved")
            return True, "auto_approved"

        passed = self._check_criteria(checkpoint.criteria, result)
        if passed:
            return True, "passed"

        if checkpoint.policy == CheckpointPolicy.SKIP_WITH_AUDIT:
            await self._audit_log(process_id, checkpoint.key, "skipped")
            return True, "skipped_with_audit"

        if checkpoint.policy in (CheckpointPolicy.STRICT, CheckpointPolicy.RETRY):
            await self._create_hitl_ticket(process_id, checkpoint)
            return False, f"checkpoint_failed_{checkpoint.policy}"

        return False, "failed"

    def _check_criteria(self, criteria: str, result: dict) -> bool:
        if not criteria:
            return True
        return bool(result.get("output"))

    async def _audit_log(self, process_id: str, checkpoint_key: str, action: str) -> None:
        import json
        async with get_conn() as conn:
            await conn.execute(
                "INSERT INTO audit_log (process_id, event, data) VALUES (%s,%s,%s::jsonb)",
                (process_id, "checkpoint", json.dumps({"key": checkpoint_key, "action": action}))
            )

    async def _create_hitl_ticket(self, process_id: str, checkpoint: Checkpoint) -> str:
        async with get_conn() as conn:
            cur = await conn.execute(
                "INSERT INTO hitl_tickets (process_id, question) VALUES (%s,%s) RETURNING id",
                (process_id, f"Checkpoint '{checkpoint.key}' failed. Approve to continue?")
            )
            row = await cur.fetchone()
            return str(row[0])
