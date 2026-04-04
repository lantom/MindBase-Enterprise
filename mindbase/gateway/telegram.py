import uuid
from telegram import Update
from telegram.ext import ApplicationBuilder, MessageHandler, filters, ContextTypes
from mindbase.gateway.base import BasePlatformAdapter, InboundMessage, OutboundMessage
from mindbase.hermes.client import get_hermes
from mindbase.db.queries.conversations import get_conversation_by_user, create_conversation_for_user, append_message
from mindbase.config import get_settings


class TelegramAdapter(BasePlatformAdapter):
    def __init__(self):
        self._app = None
        self._user_sessions: dict[str, str] = {}  # user_id → conversation_id

    async def connect(self) -> None:
        token = get_settings().telegram_token
        if not token:
            raise RuntimeError("TELEGRAM_TOKEN not set")
        self._app = ApplicationBuilder().token(token).build()
        self._app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, self._handle))
        await self._app.initialize()
        await self._app.start()
        await self._app.updater.start_polling()

    async def _handle(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        user_id = str(update.effective_user.id)
        text = update.message.text

        if user_id not in self._user_sessions:
            cid = await get_conversation_by_user(user_id)
            if not cid:
                cid = str(uuid.uuid4())
                await create_conversation_for_user(cid, user_id, text[:40])
            self._user_sessions[user_id] = cid

        cid = self._user_sessions[user_id]
        hermes = get_hermes()
        reply = await hermes.chat(
            [{"role": "user", "content": text}],
            session_id=cid
        )
        await append_message(cid, "user", text)
        await append_message(cid, "assistant", reply)
        await update.message.reply_text(reply)

    async def send(self, msg: OutboundMessage) -> None:
        if self._app:
            await self._app.bot.send_message(chat_id=msg.user_id, text=msg.text)

    async def disconnect(self) -> None:
        if self._app:
            await self._app.updater.stop()
            await self._app.stop()
