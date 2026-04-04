import pytest
from fastapi.testclient import TestClient
from mindbase.api.app import create_app


@pytest.fixture
def client():
    return TestClient(create_app())


def test_no_key_returns_401(client):
    r = client.get("/api/v1/conversations")
    assert r.status_code == 401


def test_valid_key_passes(client):
    r = client.get("/health")
    assert r.status_code == 200


def test_wrong_key_returns_401(client):
    r = client.get("/api/v1/conversations", headers={"X-API-Key": "wrong"})
    assert r.status_code == 401
