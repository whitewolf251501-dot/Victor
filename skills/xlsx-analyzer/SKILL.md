---
name: xlsx-analyzer
version: 1.0.0
description: Parses Excel (.xlsx) workbooks into structured rows and indexes them for Victor Knowledge RAG.
triggers:
  - xlsx
  - excel
  - spreadsheet
tools:
  - vic.knowledge.ingest
  - vic.knowledge.search
permissions:
  - L1_READ_ONLY
  - L2_INTERNAL_WRITE
output_format: json_with_citations
failure_handling: Return explicit error if workbook contains no readable cells.
---
# XLSX Analyzer Skill
## Execution Steps
1. Detect `.xlsx` extension.
2. Extract sheet rows via `extractXlsxText`.
3. Ingest into Knowledge RAG with `[Source: <title>]` citations.
## Test Cases
- TC1: Upload `.xlsx` -> rows indexed and queryable.
