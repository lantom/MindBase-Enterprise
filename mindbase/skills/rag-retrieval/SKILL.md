---
name: rag-retrieval
description: How to retrieve organization knowledge from MindBase document store
version: 1.0.0
author: MindBase Enterprise
license: MIT
metadata:
  hermes:
    tags: [MindBase, RAG, Documents]
---
# RAG Retrieval Procedure

## When to Use
Use this skill whenever the user asks about documents, CVs, company knowledge, policies, or any information that might be in the organization's document store.

## Procedure
1. Call `rag_search` with a concise semantic query (translate to document language if needed).
2. If semantic results are poor (score < 0.3), also call `rag_keyword_search` with key terms.
3. For full content of a relevant document, call `rag_get_document` with its ID.
4. Cite sources in your answer: include document title and source path.

## Pitfalls
- Do NOT fabricate document contents. Only use what the tools return.
- If no results found, say so clearly and suggest the user check if documents were ingested.

## Verification
Response must cite at least one document when documents were found.
