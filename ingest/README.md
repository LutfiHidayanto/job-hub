# ingest

- `jobhub-ingest`: fetch the sources, store new matches, alert them to Discord.
- `jobhub-digest`: send the daily digest (deadlines, expiring documents, failed sources).

Environment variables (local `.env`, GitHub Secrets in Actions):

| Name | Used by |
|---|---|
| `DATABASE_URL` | both |
| `DISCORD_WEBHOOK_REMOTE_IT` | `jobhub-ingest`; alerts are skipped without it |
| `DISCORD_WEBHOOK_DEADLINES` | `jobhub-digest` |
