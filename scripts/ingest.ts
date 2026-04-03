#!/usr/bin/env tsx
// CLI document ingestion: reads files from a path and ingests them into the RAG store
// Usage: tsx scripts/ingest.ts --path ./docs --source-type manual --source-id my-docs
import 'dotenv/config'
import { readFile, readdir, stat } from 'fs/promises'
import { join, extname, basename } from 'path'
import { Pool } from 'pg'
import { createHash } from 'crypto'
import { loadConfig } from '../src/config.js'
import { RecursiveTextSplitter } from '../src/rag/chunker.js'
import { createEmbeddingProvider } from '../src/rag/embeddings.js'

const args = process.argv.slice(2)
function getArg(name: string, fallback?: string): string {
  const idx = args.indexOf(`--${name}`)
  if (idx !== -1 && args[idx + 1]) return args[idx + 1]
  if (fallback !== undefined) return fallback
  throw new Error(`Missing required argument --${name}`)
}

const sourcePath = getArg('path', '.')
const sourceType = getArg('source-type', 'manual')
const sourceId = getArg('source-id', basename(sourcePath))

const SUPPORTED_EXTENSIONS = ['.txt', '.md', '.json', '.csv', '.html']

async function collectFiles(dir: string): Promise<string[]> {
  const result: string[] = []
  const entries = await readdir(dir)
  for (const entry of entries) {
    const full = join(dir, entry)
    const s = await stat(full)
    if (s.isDirectory()) {
      result.push(...(await collectFiles(full)))
    } else if (SUPPORTED_EXTENSIONS.includes(extname(entry).toLowerCase())) {
      result.push(full)
    }
  }
  return result
}

async function main() {
  const config = loadConfig()
  const pool = new Pool({ connectionString: config.databaseUrl })
  const embedder = createEmbeddingProvider(config)
  const splitter = new RecursiveTextSplitter(512, 50)

  console.log(`Ingesting from: ${sourcePath}`)
  console.log(`Source type: ${sourceType}, Source ID: ${sourceId}`)

  let files: string[]
  try {
    const s = await stat(sourcePath)
    files = s.isDirectory() ? await collectFiles(sourcePath) : [sourcePath]
  } catch {
    console.error(`Path not found: ${sourcePath}`)
    process.exit(1)
  }

  console.log(`Found ${files.length} file(s)`)
  let ingested = 0
  let skipped = 0

  for (const filePath of files) {
    const content = await readFile(filePath, 'utf-8')
    const title = basename(filePath)
    const chunks = splitter.chunk(content)

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i]
      const hash = createHash('sha256').update(`${sourceId}:${filePath}:${i}:${chunk}`).digest('hex')

      // Check if already ingested
      const existing = await pool.query('SELECT id FROM documents WHERE hash = $1', [hash])
      if (existing.rows.length > 0) {
        skipped++
        continue
      }

      const embedding = await embedder.embed(chunk)

      await pool.query(`
        INSERT INTO documents (source_type, source_id, title, content, chunk_index, embedding, hash, metadata)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (hash) DO NOTHING
      `, [
        sourceType,
        sourceId,
        title,
        chunk,
        i,
        `[${embedding.join(',')}]`,
        hash,
        JSON.stringify({ filePath, chunkCount: chunks.length }),
      ])
      ingested++
    }
    process.stdout.write(`  ${title}: ${chunks.length} chunks\n`)
  }

  console.log(`\nDone. Ingested: ${ingested}, Skipped (already exists): ${skipped}`)
  await pool.end()
}

main().catch(err => {
  console.error('Ingest failed:', err)
  process.exit(1)
})
