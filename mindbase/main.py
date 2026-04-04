import uvicorn
from mindbase.api.app import create_app

app = create_app()


def main():
    uvicorn.run("mindbase.main:app", host="0.0.0.0", port=3000, reload=True)


if __name__ == "__main__":
    main()
