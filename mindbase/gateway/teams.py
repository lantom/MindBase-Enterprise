import msal
from mindbase.gateway.base import BasePlatformAdapter, OutboundMessage
from mindbase.config import get_settings


class TeamsAdapter(BasePlatformAdapter):
    def __init__(self):
        self._token: str | None = None

    async def connect(self) -> None:
        s = get_settings()
        if not s.teams_app_id:
            raise RuntimeError("TEAMS_APP_ID not configured")
        app = msal.ConfidentialClientApplication(
            s.teams_app_id,
            authority=f"https://login.microsoftonline.com/{s.entra_tenant_id}",
            client_credential=s.teams_app_password,
        )
        result = app.acquire_token_for_client(
            scopes=["https://api.botframework.com/.default"]
        )
        if "access_token" not in result:
            raise RuntimeError(f"Teams auth failed: {result.get('error_description')}")
        self._token = result["access_token"]

    async def send(self, msg: OutboundMessage) -> None:
        import httpx
        if not self._token:
            await self.connect()
        async with httpx.AsyncClient() as client:
            await client.post(
                f"https://smba.trafficmanager.net/apis/v3/conversations/{msg.user_id}/activities",
                headers={"Authorization": f"Bearer {self._token}"},
                json={"type": "message", "text": msg.text}
            )

    async def disconnect(self) -> None:
        self._token = None
