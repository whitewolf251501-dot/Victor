---
name: task-manager
version: 1.0.0
description: Creates, updates, and tracks personal tasks, reminders, and scheduled follow-ups.
triggers:
  - create task
  - remind me
  - set alarm
tools:
  - vic.task.create
  - vic.reminder.set
permissions:
  - L2_INTERNAL_WRITE
output_format: json_receipt
failure_handling: Validate due date/time and report missing fields cleanly.
---
# Task Manager Skill
## Execution Steps
1. Parse task title, priority, and due time.
2. Persist task or schedule device alarm/reminder.
3. Return verified execution receipt.
## Test Cases
- TC1: Create task -> persisted and listed in `/api/tasks`.
