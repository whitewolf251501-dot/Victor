---
name: docx-reader
version: 1.0.0
description: Extracts text and structure from .docx/.doc Word documents for Victor Knowledge RAG.
triggers:
  - docx
  - word document
  - doc
tools:
  - vic.knowledge.ingest
  - vic.knowledge.search
permissions:
  - L1_READ_ONLY
  - L2_INTERNAL_WRITE
output_format: json_with_citations
failure_handling: Return explicit error if XML/text extraction yields empty content.
---
# DOCX Reader Skill
## Execution Steps
1. Detect `.docx` or `.doc` extension.
2. Extract text via `extractDocxText` / `extractDocText`.
3. Ingest into `knowledge_documents` & `knowledge_chunks` with citations.
## Test Cases
- TC1: Upload `.docx` -> extracted text indexed and searchable.
