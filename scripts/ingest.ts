#!/usr/bin/env tsx
// CLI document ingestion: reads files from a path and ingests them into the RAG store
// Usage: tsx scripts/ingest.ts --path ./docs --source-type manual --source-id my-docs
import 'dotenv/config'
import { readFile, readdir, stat } from 'fs/promises'
import { join, extname, basename } from 'path'
import { createRequire } from 'module'
import { Pool } from 'pg'
import { createHash } from 'crypto'
import { loadConfig } from '../src/config.js'
import { RecursiveTextSplitter } from '../src/rag/chunker.js'
import { createEmbeddingProvider } from '../src/rag/embeddings.js'

const require = createRequire(import.meta.url)
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfParse = require('pdf-parse') as (buf: Buffer) => Promise<{ text: string }>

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

const SUPPORTED_EXTENSIONS = ['.txt', '.md', '.json', '.csv', '.html', '.pdf']

async function extractText(filePath: string): Promise<string> {
  const ext = extname(filePath).toLowerCase()
  if (ext === '.pdf') {
    const buffer = await readFile(filePath)
    const data = await pdfParse(buffer)
    return data.text
  }
  return readFile(filePath, 'utf-8')
}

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
  console.log(`Embedding: ${config.embeddingProvider}/${config.embeddingModel} (${config.embeddingDimensions}d)`)
  console.log(`Source type: ${sourceType}, Source ID: ${sourceId}`)

  let files: string[]
  try {
    const s = await stat(sourcePath)
    files = s.isDirectory() ? await collectFiles(sourcePath) : [sourcePath]
  } catch {
    console.error(`Path not found: ${sourcePath}`)
    process.exit(1)
  }

  console.log(`Found ${files.length} file(s)\n`)
  let ingested = 0
  let skipped = 0
  let errors = 0

  for (const filePath of files) {
    const title = basename(filePath)
    try {
      const content = await extractText(filePath)
      if (!content.trim()) {
        process.stdout.write(`  [skip] ${title}: empty\n`)
        continue
      }

      const chunks = splitter.chunk(content)

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i]
        const hash = createHash('sha256').update(`${sourceId}:${filePath}:${i}:${chunk}`).digest('hex')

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
      process.stdout.write(`  [ok] ${title}: ${chunks.length} chunks\n`)
    } catch (err) {
      errors++
      process.stdout.write(`  [err] ${title}: ${err instanceof Error ? err.message : String(err)}\n`)
    }
  }

  console.log(`\nDone. Ingested: ${ingested} chunks, Skipped: ${skipped}, Errors: ${errors}`)
  await pool.end()
}

main().catch(err => {
  console.error('Ingest failed:', err)
  process.exit(1)
})
