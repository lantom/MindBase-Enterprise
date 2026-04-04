import asyncio
import sys
import uvicorn
from mindbase.api.app import create_app

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

app = create_app()


def main():
    uvicorn.run("mindbase.main:app", host="0.0.0.0", port=3000, reload=True, loop="asyncio")


if __name__ == "__main__":
    main()
