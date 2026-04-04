import pytest
import uuid
from mindbase.db.queries.conversations import create_conversation, list_conversations, delete_conversation


@pytest.mark.integration
async def test_conversation_crud():
    cid = str(uuid.uuid4())
    await create_conversation(cid, "Test")
    convs = await list_conversations()
    assert any(c.id == cid for c in convs)
    await delete_conversation(cid)
    convs = await list_conversations()
    assert not any(c.id == cid for c in convs)
