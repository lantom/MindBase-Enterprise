import pytest
from mindbase.protocol.engine import ProtocolEngine, TaskNode


def make_task(key, depends_on=None):
    return TaskNode(key=key, task_type="agent", depends_on=depends_on or [],
                    agent_id=None, prompt="Test prompt")


def test_single_task_wave():
    engine = ProtocolEngine()
    tasks = [make_task("t1")]
    waves = engine.resolve_execution_order(tasks)
    assert len(waves) == 1
    assert waves[0][0].key == "t1"


def test_sequential_tasks():
    engine = ProtocolEngine()
    tasks = [make_task("t1"), make_task("t2", ["t1"]), make_task("t3", ["t2"])]
    waves = engine.resolve_execution_order(tasks)
    assert len(waves) == 3


def test_parallel_tasks():
    engine = ProtocolEngine()
    tasks = [make_task("t1"), make_task("t2"), make_task("t3", ["t1", "t2"])]
    waves = engine.resolve_execution_order(tasks)
    assert len(waves[0]) == 2  # t1 and t2 in parallel
    assert waves[1][0].key == "t3"


def test_circular_dependency_raises():
    engine = ProtocolEngine()
    tasks = [make_task("t1", ["t2"]), make_task("t2", ["t1"])]
    with pytest.raises(ValueError):
        engine.resolve_execution_order(tasks)
