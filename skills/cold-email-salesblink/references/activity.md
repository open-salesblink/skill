# Activity Tracking

## Endpoints

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/sent` | GET | `activity.read` | Log of all sent emails |
| `/opens` | GET | `activity.read` | Email open events |
| `/clicks` | GET | `activity.read` | Link click events |
| `/replies` | GET | `activity.read` | Reply events |
| `/leads/:id/activity` | GET | `leads.read` | Activity history for a specific lead |
| `/leads/activity` | GET | `leads.read` | Activity history for a lead found by email |

## Query Parameters

The `/sent`, `/opens`, `/clicks`, and `/replies` endpoints support:

| Param | Type | Description |
|-------|------|-------------|
| `per_page` | integer | Default and max 100 |
| `page` | integer | 1-indexed (a value below 1 counts as 1) |
| `sequence_id` | string | Filter by sequence UUID |
| `recipient_email_address` | string | Filter by email address |
| `since` | integer | Filter events after this timestamp (ms) |
| `from` | integer | Start of date range (timestamp, ms) |
| `to` | integer | End of date range (timestamp, ms) |

> Use `per_page` and `page` for these activity endpoints, not `limit`/`skip`.
> `/leads/:id/activity` uses `limit`/`skip` instead (see Lead Activity section below).

Owner and admin keys see the whole workspace. Other roles see only their own events. Results come back newest first.

## Response Format

The response is a plain JSON array of events, with no `success` wrapper. Each event includes:
```json
{
  "id": "...",
  "time": 1715000000000,
  "message": "Sent",
  "type": "outreach",
  "sequence": "sequence-uuid",
  "email": "lead@example.com",
  "sequence_name": "Campaign Name"
}
```

For clicks and replies, `template_name` is also included.

## Examples

**GET** `/opens?sequence_id=SEQ_ID&per_page=100&page=1`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

**GET** `/replies?since=TIMESTAMP_30_DAYS_AGO&per_page=100`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

## Lead Activity

**GET** `/leads/:id/activity`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

`:id` is the lead's `id` (UUID). To look a lead up by email instead, call **GET** `/leads/activity?email=lead@example.com`. It takes the same query params and returns the same response.

Query params:

| Param | Type | Description |
|-------|------|-------------|
| `email` | string | Lead's email. Only for `/leads/activity`, where it is required |
| `sequence_id` | string | Filter by sequence UUID |
| `from` | integer | Start of date range (timestamp, ms) |
| `to` | integer | End of date range (timestamp, ms) |
| `limit` | integer | Maximum number of results (default 100, max 500) |
| `skip` | integer | Offset for pagination |

Returns the activity history for a specific lead across sequences, newest first, as `{ success, data, lead, count, skip, limit }`. Each item in `data` has `id`, `time`, `type`, `message`, `sequence_id`, `sequence_name`, `sender` (the mailbox used), `email`, `node`, `link` and `body`. `lead` is `{ id, email, first_name, last_name, company_name }`. An unknown lead answers 404 `Lead not found`.

Unlike the four endpoints above, the items use `sequence_id` (not `sequence`) and the response is wrapped.
