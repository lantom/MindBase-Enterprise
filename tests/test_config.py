from mindbase.config import get_settings


def test_defaults():
    s = get_settings()
    assert s.api_key == "dev-mindbase-key"
    assert s.hermes_api_url == "http://localhost:8642"
