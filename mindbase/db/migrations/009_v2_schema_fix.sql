-- Migration 009: Fix processes table to match v2 schema
-- Migration 003 created processes with v1 columns (name, inputs, etc.)
-- Migration 008's CREATE TABLE IF NOT EXISTS was a no-op since table already existed
-- This migration adds the missing v2 columns

ALTER TABLE processes ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE processes ADD COLUMN IF NOT EXISTS input JSONB DEFAULT '{}';
ALTER TABLE processes ADD COLUMN IF NOT EXISTS context JSONB DEFAULT '{}';
ALTER TABLE processes ADD COLUMN IF NOT EXISTS sla_deadline TIMESTAMPTZ;
ALTER TABLE processes ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

-- Populate title from name column if present
UPDATE processes SET title = name WHERE title IS NULL;

-- Make title NOT NULL now that it's populated
ALTER TABLE processes ALTER COLUMN title SET NOT NULL;
