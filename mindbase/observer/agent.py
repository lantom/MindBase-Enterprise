import asyncio
import time
from mindbase.observer.metrics import collect_agent_metrics, get_process_stats
from mindbase.hermes.client import get_hermes
from mindbase.config import get_settings

_CACHE_TTL = 60  # seconds


class ObserverAgent:
    def __init__(self):
        self._cache_result: dict | None = None
        self._cache_time: float = 0.0

    async def analyze(self) -> dict:
        if self._cache_result is not None and (time.time() - self._cache_time) < _CACHE_TTL:
            return self._cache_result

        metrics = await collect_agent_metrics()
        stats = await get_process_stats()
        summary = {
            "agent_count": len(metrics),
            "high_error_agents": [m.agent_id for m in metrics if m.error_rate > 0.1],
            "process_stats": stats,
        }

        hermes = get_hermes()
        analysis = await hermes.chat([
            {"role": "system", "content": "You are the MindBase Observer. Analyze agent fleet metrics and identify issues."},
            {"role": "user", "content": f"Metrics: {summary}. Identify issues and propose actions."}
        ])
        result = {"summary": summary, "analysis": analysis}
        self._cache_result = result
        self._cache_time = time.time()
        return result

    async def run_loop(self):
        interval = get_settings().observer_interval_seconds
        while True:
            try:
                await self.analyze()
            except Exception:
                pass  # log in production
            await asyncio.sleep(interval)
