import pytest
from unittest.mock import AsyncMock, patch, MagicMock


def test_import():
    from mindbase.db.queries.protocols import ProcessRow
    p = ProcessRow("1", "2", "Test", "pending", {}, "{}", None, None, None, "2026-01-01")
    assert p.status == "pending"
