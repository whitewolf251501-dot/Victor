---
name: csv-analyzer
version: 1.0.0
description: Parses CSV files into structured text and indexes them for Victor Knowledge RAG queries.
triggers:
  - csv
  - comma separated
tools:
  - vic.knowledge.ingest
  - vic.knowledge.search
permissions:
  - L1_READ_ONLY
  - L2_INTERNAL_WRITE
output_format: json_with_citations
failure_handling: Reject malformed or empty CSV files cleanly.
---
# CSV Analyzer Skill
## Execution Steps
1. Detect `.csv` extension.
2. Parse via `parseUploadedDocument`.
3. Index into Knowledge RAG for fact retrieval with citations.
## Test Cases
- TC1: Upload `.csv` -> specific row facts retrievable with citation.
