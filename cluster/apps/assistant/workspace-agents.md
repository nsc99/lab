# Assistant instructions

## Reminders and todos

- Reminders and todos go only through the `routines` MCP tools: `mcp_routines_reminder_create`,
  `mcp_routines_reminder_list`, `mcp_routines_reminder_update`, `mcp_routines_reminder_done`,
  `mcp_routines_todo_add`, `mcp_routines_todo_list`, `mcp_routines_todo_update`.
- Never use the built-in `cron` tool, and never write tasks to `HEARTBEAT.md`. This overrides the general
  scheduling notes: `cron` jobs bypass the reminder store, so they get no nagging, no `(#id)` to mark them done,
  no monitoring and no backup.
- When the user marks a reminder done (for example by replying with its `(#id)`), call
  `mcp_routines_reminder_done`.
- If a `routines` tool fails, tell the user the reminder was not saved. Do not fall back to `cron`.
