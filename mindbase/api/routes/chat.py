import json
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from mindbase.hermes.client import get_hermes
from mindbase.db.queries.conversations import append_message

router = APIRouter()


class ChatRequest(BaseModel):
    message: str
    profile: str = "general"
    conversationId: str
    history: list[dict] = []


class TitleRequest(BaseModel):
    message: str


@router.post("/chat")
async def chat_endpoint(body: ChatRequest):
    hermes = get_hermes()
    messages = body.history + [{"role": "user", "content": body.message}]

    async def generate():
        full = ""
        async for chunk in hermes.chat_stream(messages, session_id=body.conversationId):
            try:
                data = json.loads(chunk)
                delta = data["choices"][0].get("delta", {}).get("content", "")
                if delta:
                    full += delta
                    yield f"data: {json.dumps({'type':'chunk','content':delta})}\n\n"
            except Exception:
                pass
        await append_message(body.conversationId, "user", body.message)
        await append_message(body.conversationId, "assistant", full)
        yield f"data: {json.dumps({'type':'done'})}\n\n"

    return StreamingResponse(generate(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.post("/chat/generate-title")
async def generate_title(body: TitleRequest):
    hermes = get_hermes()
    reply = await hermes.chat([
        {"role": "system", "content": "Generate a 2-4 word conversation title in the user's language. Return ONLY the title, nothing else."},
        {"role": "user", "content": body.message}
    ])
    return {"title": reply.strip()[:60]}
