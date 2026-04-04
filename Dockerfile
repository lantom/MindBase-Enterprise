FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y git && rm -rf /var/lib/apt/lists/*

COPY pyproject.toml uv.lock* ./
RUN pip install uv && uv pip install --system -e ".[all]" || pip install -e ".[dev]"

COPY mindbase/ ./mindbase/
COPY scripts/ ./scripts/

EXPOSE 3000 8643

CMD ["python", "-m", "mindbase.main"]
