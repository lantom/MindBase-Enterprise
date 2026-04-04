from mindbase.gateway.base import BasePlatformAdapter, InboundMessage, OutboundMessage


def test_inbound_message():
    msg = InboundMessage(platform="telegram", user_id="123",
                         username="user", text="Hello")
    assert msg.platform == "telegram"


def test_base_adapter_is_abstract():
    import inspect
    assert inspect.isabstract(BasePlatformAdapter)
