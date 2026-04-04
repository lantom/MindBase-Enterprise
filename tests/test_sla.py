from mindbase.protocol.sla import SlaStatus
from datetime import datetime, timezone, timedelta


def test_sla_status_breached():
    deadline = datetime.now(timezone.utc) - timedelta(hours=1)
    started = datetime.now(timezone.utc) - timedelta(hours=2)
    total = (deadline - started).total_seconds()
    elapsed = timedelta(hours=2).total_seconds()
    pct = min(elapsed / total, 1.0)
    s = SlaStatus("p1", deadline, pct, pct >= 1.0)
    assert s.breached
