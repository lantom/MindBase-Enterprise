from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from mindbase.db.queries.conversations import (
    list_conversations, create_conversation, update_conversation_title,
    delete_conversation, list_messages, append_message
)

router = APIRouter()


class CreateConversationBody(BaseModel):
    id: str
    title: str


class PatchTitleBody(BaseModel):
    title: str


class AppendMessageBody(BaseModel):
    role: str
    content: str


@router.get("/conversations")
async def get_conversations():
    rows = await list_conversations()
    return [{"id": r.id, "title": r.title,
             "createdAt": r.created_at.isoformat(),
             "updatedAt": r.updated_at.isoformat()} for r in rows]


@router.post("/conversations", status_code=201)
async def post_conversation(body: CreateConversationBody):
    await create_conversation(body.id, body.title)
    return {"id": body.id}


@router.patch("/conversations/{cid}")
async def patch_conversation(cid: str, body: PatchTitleBody):
    await update_conversation_title(cid, body.title)
    return {"id": cid}


@router.delete("/conversations/{cid}", status_code=204)
async def del_conversation(cid: str):
    await delete_conversation(cid)


@router.get("/conversations/{cid}/messages")
async def get_messages(cid: str):
    rows = await list_messages(cid)
    return [{"role": r.role, "content": r.content, "createdAt": r.created_at.isoformat()} for r in rows]


@router.post("/conversations/{cid}/messages", status_code=201)
async def post_message(cid: str, body: AppendMessageBody):
    await append_message(cid, body.role, body.content)
    return {"ok": True}
