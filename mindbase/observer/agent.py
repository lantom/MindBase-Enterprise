import asyncio
from mindbase.observer.metrics import collect_agent_metrics, get_process_stats
from mindbase.hermes.client import get_hermes
from mindbase.config import get_settings


class ObserverAgent:
    async def analyze(self) -> dict:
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
        return {"summary": summary, "analysis": analysis}

    async def run_loop(self):
        interval = get_settings().observer_interval_seconds
        while True:
            try:
                await self.analyze()
            except Exception:
                pass  # log in production
            await asyncio.sleep(interval)
