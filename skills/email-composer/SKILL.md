---
name: email-composer
version: 1.0.0
description: Drafts or sends emails through configured provider with L3 owner approval enforcement.
triggers:
  - send email
  - draft email
tools:
  - vic.email.send
permissions:
  - L3_APPROVAL_REQUIRED
output_format: approval_gated_receipt
failure_handling: Require explicit L3 approval before sending; report clearly if RESEND_API_KEY is unconfigured.
---
# Email Composer Skill
## Execution Steps
1. Draft recipient, subject, and body.
2. Require L3 approval token before external dispatch.
3. Never claim email sent if provider is unconfigured.
## Test Cases
- TC1: Without approval token -> returns `approval_required`.
