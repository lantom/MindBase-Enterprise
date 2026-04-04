from mindbase.observer.metrics import AgentMetrics


def test_error_rate_calculation():
    m = AgentMetrics("agent1", 100, 15, 15/100, 250.0)
    assert m.error_rate == 0.15
    assert m.error_rate > 0.1  # would be flagged
