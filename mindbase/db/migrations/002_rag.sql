-- Migration 002: RAG document store

CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}',
  chunk_index INTEGER NOT NULL DEFAULT 0,
  embedding vector(1536),
  hash TEXT NOT NULL,
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- HNSW index for fast ANN search on document chunks
CREATE INDEX IF NOT EXISTS idx_documents_embedding ON documents
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- Indexes for source-based operations
CREATE INDEX IF NOT EXISTS idx_documents_source ON documents (source_type, source_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_documents_hash ON documents (hash);
CREATE INDEX IF NOT EXISTS idx_documents_updated ON documents (updated_at);
