# Inbox Placement Tests

Dashboard: [Inbox placement](https://run.salesblink.io/outreach/inbox-placement-test).

## Endpoints

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/inbox-placement` | GET | `inbox_placement.read` | List deliverability tests |
| `/inbox-placement` | POST | `inbox_placement.write` | Create a new deliverability test |
| `/inbox-placement/:id/pause` | PUT | `inbox_placement.write` | Pause an active **recurring** test |
| `/inbox-placement/:id` | DELETE | `inbox_placement.write` | Delete a test |

Errors come back as `{ "success": false, "message": "..." }`. The messages quoted below are the server's exact text.

## Get Tests

**GET** `/inbox-placement`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params:

| Param | Type | Description |
|-------|------|-------------|
| `search` | string | Filter by test name (case-insensitive) |
| `status` | string | Filter by status: `pending`, `sending`, `tracking`, `completed`, `failed`, `stopped` |
| `mode` | string | Filter by mode: `one-time`, `recurring` |
| `ownedBy` | string | Filter by user ID. Keys for roles other than owner and admin always see only their own tests |
| `limit` | integer | Page size (max 100, default: 100) |
| `skip` | integer | Offset (default: 0) |
| `sortBy` | string | Sort field (default: `created_at`) |
| `sortType` | integer | `-1` for descending, `1` for ascending |

> Note: filtering by `status=completed` excludes recurring tests since they never truly complete. A recurring test goes back to `pending` after each run and keeps its last 5 finished runs in `history`.

Returns the tests in `data` with the message `Inbox placement tests retrieved successfully`. There is no total count. Each test has `status`, `mode`, `source`, `tracking_uuid`, `scheduled_at`, `summary` (`total`, `inbox`, `spam`, `promotions`, `updates`, `other`, `not_received`) and `results` (one entry per seed address with `seed_email`, `provider`, `landed_in` and `category`).

## Create Test

**POST** `/inbox-placement`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

| Field | Type | Req | Description |
|-------|------|-----|-------------|
| `name` | string | ✅ | Test name (min 3 characters) |
| `mode` | string | ✅ | `"one-time"` or `"recurring"` |
| `source` | string | ✅ | `"from-salesblink"` or `"from-outside"` |
| `email_senders` | array | ✅* | Array of mailboxes and folders to test from (see format below). Use `sender_id` for a legacy single mailbox instead. |
| `sender_id` | string | ✅* | Legacy single mailbox ID. Do not use together with `email_senders`. |
| `content_type` | string | ✅* | `"custom"`, `"sequence"`, or `"template"` (required when `source="from-salesblink"` or `mode="recurring"`) |
| `subject` | string | ✅* | Email subject (required when `content_type="custom"`) |
| `body` | string | ✅* | Email HTML body (required when `content_type="custom"`) |
| `sequence_id` | string | ✅* | Sequence UUID (required when `content_type="sequence"`) |
| `template_id` | string | ✅* | Template ObjectId (required when `content_type="sequence"` or `"template"`) |
| `schedule_day` | integer | ✅* | Day of week: `0`=Sunday through `6`=Saturday (required when `mode="recurring"`). Any other value fails with 500 `Failed to create test.` |
| `plainText` | boolean | | Send as plain text instead of HTML. |
| `tracking_uuid` | string | | Optional UUID for `from-outside` tests. Auto-generated if omitted. |

#### `email_senders` array format

Each item in `email_senders` must include these fields:

| Sub-field | Type | Description |
|-----------|------|-------------|
| `key` | string | UUID of the folder or mailbox. For folders this is the folder UUID; for mailboxes this is the mailbox UUID. Same as `value`. |
| `value` | string | UUID of the folder or mailbox (same as `key`). The UUID used by the server. |
| `label` | string | Human-readable label, e.g. folder name or mailbox email address. |
| `serviceName` | string | Selection type. **MUST be `"folder"`** for folders. For individual mailboxes use any value other than `"folder"` (commonly the provider name). |

You can mix folders and individual mailboxes in the same array. Folders are expanded server-side into all mailboxes they contain, and duplicates are automatically removed. A folder with no mailboxes returns 400 `Selected folder "<label>" has no mailboxes.`

> *Field requirement depends on `source`, `mode`, and `content_type` values.

**Errors:**

| Status | Message | When |
|--------|---------|------|
| 400 | `Test name must be at least 3 characters.` | `name` is missing or too short |
| 400 | `Invalid test mode.` / `Invalid source.` | `mode` or `source` is not one of the values above |
| 400 | `Please select at least one mailbox or folder.` | `from-salesblink` or recurring test with no `email_senders` and no `sender_id` |
| 400 | `Cannot provide both sender_id and email_senders.` | Both sent |
| 400 | `Please enter a subject.` / `Please enter a body.` | `content_type="custom"` without them |
| 400 | `Please select a sequence.` / `Please select a template.` | `content_type="sequence"` or `"template"` without `sequence_id` or `template_id` |
| 400 | `Please select a schedule day.` | Recurring test without `schedule_day` |
| 404 | `Mailbox not found.` | `sender_id` is not a mailbox in this workspace |

**Behavior:**
- **One-time tests** run ~2 minutes after creation by default.
- **Recurring tests** run weekly on the specified `schedule_day` at 09:00 UTC. If `schedule_day` is today, the first run starts about 5 minutes after creation.
- **`from-outside` tests** are not sent by SalesBlink: you send the email to the seed addresses yourself. The public API does not return the seed addresses (the create response has no `seed_emails`); the Inbox placement page in the dashboard shows them. The `tracking_uuid` in the response is the one to put in your email.
- **`from-salesblink` tests** send automatically using the selected mailboxes.

**V1 Wrapper behavior:** When `source="from-salesblink"` is provided without a valid `content_type`:
- If `subject` and `body` are present → `content_type` becomes `"custom"`
- Otherwise → `content_type` becomes `"sequence"` with `sequence_id: "from_api"` if you sent none. `template_id` is still required, so send `content_type` yourself unless you pass `subject` and `body`.

### Example: One-time custom content test with multiple mailboxes

**POST** `/inbox-placement`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "name": "Gmail Deliverability Check",
  "mode": "one-time",
  "source": "from-salesblink",
  "email_senders": [
    {
      "key": "folder-uuid-here",
      "value": "folder-uuid-here",
      "label": "Sales Team Mailboxes",
      "serviceName": "folder"
    },
    {
      "key": "mailbox-uuid-here",
      "value": "mailbox-uuid-here",
      "label": "outreach@example.com",
      "serviceName": "gmail"
    }
  ],
  "content_type": "custom",
  "subject": "Hello from SalesBlink",
  "body": "<p>This is a test email.</p>"
}
```

### Example: Recurring sequence-based test

**POST** `/inbox-placement`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "name": "Weekly Sequence Check",
  "mode": "recurring",
  "source": "from-salesblink",
  "email_senders": [
    {
      "key": "mailbox-uuid-here",
      "value": "mailbox-uuid-here",
      "label": "outreach@example.com",
      "serviceName": "gmail"
    }
  ],
  "content_type": "sequence",
  "sequence_id": "sequence-uuid-here",
  "template_id": "507f1f77bcf86cd799439011",
  "schedule_day": 1
}
```

### Example: From-outside test

**POST** `/inbox-placement`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "name": "External Send Test",
  "mode": "one-time",
  "source": "from-outside"
}
```

Response for `from-outside`:
```json
{
  "success": true,
  "message": "Inbox placement test created successfully",
  "data": { "id": "...", "tracking_uuid": "...", ... }
}
```

## Pause Test

**PUT** `/inbox-placement/:id/pause`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Only works on **recurring** tests. Sets status to `stopped`, clears scheduling and removes the pending tracking tasks. Returns the updated test in `data`. The public API has no resume route.

| Status | Message | When |
|--------|---------|------|
| 400 | `Only recurring tests can be stopped` | The test is one-time |
| 404 | `Test not found` | Unknown `id` |

## Delete Test

**DELETE** `/inbox-placement/:id`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Deletes the test and all associated tracking tasks. An unknown `id` returns 404 `Test not found`.
