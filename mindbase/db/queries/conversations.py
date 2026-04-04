from dataclasses import dataclass
from datetime import datetime
from mindbase.db.connection import get_conn


@dataclass
class ConversationRow:
    id: str
    title: str
    created_at: datetime
    updated_at: datetime


@dataclass
class MessageRow:
    id: str
    conversation_id: str
    role: str
    content: str
    created_at: datetime


async def list_conversations() -> list[ConversationRow]:
    async with get_conn() as conn:
        cur = await conn.execute(
            "SELECT id, title, created_at, updated_at FROM conversations ORDER BY updated_at DESC"
        )
        return [ConversationRow(*row) async for row in cur]


async def create_conversation(id: str, title: str) -> None:
    async with get_conn() as conn:
        await conn.execute(
            "INSERT INTO conversations (id, title) VALUES (%s, %s) ON CONFLICT DO NOTHING",
            (id, title)
        )


async def update_conversation_title(id: str, title: str) -> None:
    async with get_conn() as conn:
        await conn.execute(
            "UPDATE conversations SET title=%s, updated_at=NOW() WHERE id=%s",
            (title, id)
        )


async def delete_conversation(id: str) -> None:
    async with get_conn() as conn:
        await conn.execute("DELETE FROM conversation_messages WHERE conversation_id=%s", (id,))
        await conn.execute("DELETE FROM conversations WHERE id=%s", (id,))


async def list_messages(conversation_id: str) -> list[MessageRow]:
    async with get_conn() as conn:
        cur = await conn.execute(
            "SELECT id, conversation_id, role, content, created_at FROM conversation_messages WHERE conversation_id=%s ORDER BY created_at",
            (conversation_id,)
        )
        return [MessageRow(*row) async for row in cur]


async def append_message(conversation_id: str, role: str, content: str) -> None:
    async with get_conn() as conn:
        await conn.execute(
            "INSERT INTO conversation_messages (conversation_id, role, content) VALUES (%s, %s, %s)",
            (conversation_id, role, content)
        )


async def get_conversation_by_user(user_id: str) -> str | None:
    """Return most recent conversation_id for a given user_id, or None."""
    async with get_conn() as conn:
        cur = await conn.execute(
            "SELECT id FROM conversations WHERE user_id=%s ORDER BY updated_at DESC LIMIT 1",
            (user_id,)
        )
        row = await cur.fetchone()
        return str(row[0]) if row else None


async def create_conversation_for_user(id: str, user_id: str, title: str) -> None:
    """Create a conversation with a specific user_id."""
    async with get_conn() as conn:
        await conn.execute(
            "INSERT INTO conversations (id, user_id, title) VALUES (%s, %s, %s) ON CONFLICT DO NOTHING",
            (id, user_id, title)
        )
