---
name: unpdf
version: 1.0.0
description: Extracts structured text, page metadata, and searchable chunks from PDF documents for Victor Knowledge RAG with source citations.
triggers:
  - pdf
  - unpdf
  - extract pdf
  - read pdf
  - summarize document
inputs:
  - name: file
    type: application/pdf
    required: true
    description: Uploaded PDF document bytes
  - name: query
    type: string
    required: false
    description: Optional question or topic to retrieve from the indexed PDF
tools:
  - vic.knowledge.ingest
  - vic.knowledge.search
permissions:
  - L1_READ_ONLY
  - L2_INTERNAL_WRITE
output_format: json_with_citations
failure_handling: If text extraction yields fewer than 10 characters (scanned/image-only PDF), fall back to extracting the first page image for Victor Vision or return an explicit unreadable-PDF error without fabricating content.
---

# UNPDF Skill

## Execution Steps
1. Detect `.pdf` file extension or `application/pdf` MIME type during upload.
2. Run `unpdf` (`extractText(bytes, { mergePages: true })`) with `extractPdfText` fallback.
3. Validate extracted text length (>= 10 characters); if image-only, route first JPEG frame to Victor Vision.
4. Chunk, embed (when embedding provider is configured), and store in `knowledge_documents` and `knowledge_chunks` scoped to `owner_id`.
5. Retrieve relevant passages via Hybrid RAG and return answers with `[Source: <title>]` citations.

## Output Format
- `title`: Cleaned document title
- `content`: Extracted plain text
- `citations`: Array of matching document titles and excerpts
- `appliedSkill`: `"unpdf"`

## Failure Handling
- Corrupt or encrypted PDF: return HTTP 400 / `status: "error"` with explicit message.
- Scanned image-only PDF: extract first page JPEG for Vision inspection; never invent text.

## Test Cases
- TC1: Upload a multi-paragraph synthetic PDF -> `appliedSkill: "unpdf"`, `routedTo: "knowledge"`, `status: "imported"`.
- TC2: Query a specific fact from the uploaded PDF -> returns exact fact with `[Source: <title>]` citation.
- TC3: Delete the PDF -> subsequent queries return 0 stale chunks for that document.
