#!/usr/bin/env python3
"""Ingest documents into MindBase: extract text, embed, store in pgvector."""
import asyncio
import json
import pathlib
import sys
import uuid
import httpx
import psycopg

DB_URL = "postgresql://mindbase:mindbase@localhost:5432/mindbase"
EMBEDDING_URL = "http://localhost:11434/api/embeddings"
EMBEDDING_MODEL = "nomic-embed-text"
CHUNK_SIZE = 1500


def chunk_text(text: str, size: int = CHUNK_SIZE) -> list[str]:
    words = text.split()
    chunks, current = [], []
    for word in words:
        current.append(word)
        if len(" ".join(current)) >= size:
            chunks.append(" ".join(current))
            current = current[-50:]  # 50-word overlap
    if current:
        chunks.append(" ".join(current))
    return chunks


async def embed(text: str) -> list[float]:
    async with httpx.AsyncClient() as client:
        r = await client.post(EMBEDDING_URL, json={"model": EMBEDDING_MODEL, "prompt": text})
        r.raise_for_status()
        return r.json()["embedding"]


async def ingest_file(path: pathlib.Path, conn) -> int:
    text = path.read_text(encoding="utf-8", errors="ignore")
    chunks = chunk_text(text)
    count = 0
    for i, chunk in enumerate(chunks):
        vec = await embed(chunk)
        vec_str = "[" + ",".join(str(v) for v in vec) + "]"
        doc_id = str(uuid.uuid4())
        await conn.execute(
            "INSERT INTO documents (id, title, source, content, embedding) VALUES (%s,%s,%s,%s,%s::vector)",
            (doc_id, f"{path.name} (chunk {i+1})", str(path), chunk, vec_str)
        )
        count += 1
    await conn.commit()
    return count


async def main():
    paths = [pathlib.Path(p) for p in sys.argv[1:]]
    if not paths:
        print("Usage: python scripts/ingest.py file1.txt file2.pdf ...")
        sys.exit(1)
    async with await psycopg.AsyncConnection.connect(DB_URL) as conn:
        for path in paths:
            if not path.exists():
                print(f"Not found: {path}")
                continue
            n = await ingest_file(path, conn)
            print(f"Ingested {path.name}: {n} chunks")


if __name__ == "__main__":
    asyncio.run(main())
