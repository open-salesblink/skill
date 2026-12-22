# Reports

## Endpoints

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/reports` | GET | `activity.read` | Retrieve activity reports with aggregated data |

## Get Reports

**GET** `/reports`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params:

| Param | Type | Description |
|-------|------|-------------|
| `from` | integer | Start date timestamp (milliseconds) |
| `to` | integer | End date timestamp (milliseconds) |
| `limit` | integer | Max 100 (default: 100) |
| `skip` | integer | Page number (0-based). The server converts this to skip × limit as the database offset. |
| `type` | string | Log type, or a comma-separated list, for example `outreach`, `open`, `click`, `reply`, `bounce`, `unsubscribed`, `skipped_unsubscribed`, `error`. Without it, every type except `action` is returned |
| `sequence` | string | Filter by sequence UUID |
| `email` | string | Filter by lead email address |
| `sender` | string | Filter by mailbox ID |
| `message` | string | Exact log message, for example `Sent` |
| `hideScheduled` | string | `1` leaves out `Scheduled` logs (each sent email also has one) |
| `sortBy`, `sortType` | string | `sortBy=Date` with `sortType=ASC` or `DESC`. The default is newest first |
| `timezone` | string | IANA timezone used to read `from` and `to` as whole days |

> The endpoint maps `from`/`to` to a date range filter internally. Both are optional; omitting them returns all available report data. With a `sequence` or `timezone`, the range is widened to whole days in that zone (the sequence's own zone wins). Without either, `to` runs to the end of its day.
> Owner and admin keys see every log in the workspace and can narrow it with `ownedby=<user id>`. Keys for other roles see only their own logs.

**GET** `/reports?from=1715000000000&to=1717600000000`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Returns `data` as an array of log rows, with the message `Reports retrieved successfully`. Each row is one event: `time` (milliseconds), `type`, `message`, `sequence`, `node`, `email`, `sender` (the mailbox ID), `senderEmail` (the mailbox's address, empty if it was removed) and `owned_by`. The response has no total count, so page until a response returns fewer rows than `limit`.
