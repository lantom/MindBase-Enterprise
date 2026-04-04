from abc import ABC, abstractmethod
from dataclasses import dataclass, field


@dataclass
class InboundMessage:
    platform: str
    user_id: str
    username: str
    text: str
    conversation_id: str | None = None
    attachments: list[str] = field(default_factory=list)


@dataclass
class OutboundMessage:
    user_id: str
    text: str
    conversation_id: str | None = None


class BasePlatformAdapter(ABC):
    @abstractmethod
    async def connect(self) -> None: ...

    @abstractmethod
    async def send(self, msg: OutboundMessage) -> None: ...

    @abstractmethod
    async def disconnect(self) -> None: ...
