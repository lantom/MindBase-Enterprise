from fastapi import APIRouter
from mindbase.observer.agent import ObserverAgent

router = APIRouter()
_observer = ObserverAgent()


@router.get("/observer")
async def get_observer_insights():
    return await _observer.analyze()
