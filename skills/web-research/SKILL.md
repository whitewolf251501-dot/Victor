---
name: web-research
version: 1.0.0
description: Performs SSRF-safe web search and summarizes findings with source URLs.
triggers:
  - search web
  - research
  - look up online
tools:
  - vic.web.search
permissions:
  - L1_READ_ONLY
output_format: markdown_with_sources
failure_handling: Report clearly if web search provider key is unconfigured.
---
# Web Research Skill
## Execution Steps
1. Validate query and run `vic.web.search` (SSRF-safe).
2. Return findings with source URLs; never invent search results.
## Test Cases
- TC1: Unconfigured search key returns explicit unconfigured error.
