# Email Templates

## Endpoints

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/templates` | GET | `templates.read` | List templates (includes `cold_email_score`) |
| `/templates/:id` | GET | `templates.read` | Get full template details + score breakdown |
| `/templates` | POST | `templates.write` | Create a template |
| `/templates/:id` | PATCH | `templates.write` | Update template content, attachments |
| `/templates/:id/archive` | PUT | `templates.write` | Archive or unarchive a template |
| `/templates/:id/send-test` | POST | `templates.write` | Send the template as a test email to the key's user |

Template IDs are 24-character MongoDB ObjectIds. A malformed ID, an unknown ID and a template deleted in the dashboard all return `404` with `Template not found` on GET, PATCH and archive. (A sequence step with a bad `template_id` is different: that is a `400` from the sequence endpoints.)

## Get Templates

**GET** `/templates`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

| Query param | Description |
|-------------|-------------|
| `limit` | Page size, max 100 (default 100) |
| `skip` | A **page number**, not an item offset. With `limit=20`, `skip=1` returns items 21 to 40. |
| `search` | Part of the template name |
| `folder` | Folder ID (UUID) |
| `type` | `Email` for email templates only. Without it the list also holds task templates. |
| `starred`, `archived` | Filters that are on when the param is present. Any value counts as true, including `false`, so leave the param out to turn the filter off. Archived templates are hidden unless `archived` is set. |
| `sortBy` | `date_created` (default, newest first), `name`, `last_updated`, `opens`, `clicks`, `replies`, `completed` |
| `sortType` | `DESC` for descending. Upper case only: any other value sorts ascending. |
| `owned_by` | Owner's user ID (from `GET /users`). Owners and admins only; other roles always see their own templates. |

Response: `{ success, message, data: [...] }`. There is no total count, so keep paging until a page returns fewer than `limit` items.

**GET** `/templates/:id`

Add `includeTests=true` to attach the template's inbox placement tests as `inbox_placement_tests`.

## Create Template

**POST** `/templates`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json` (use `multipart/form-data` when you attach files)

Body:
```json
{
  "name": "Cold Outreach V1",
  "subject_line": "Quick question, {{first_name}}",
  "content": "<p>Hi {{first_name}},</p><p>I noticed {{company}} is scaling fast...</p>",
  "folder": "folder_id",
  "starred": false
}
```

| Field | Type | Req | Description |
|-------|------|-----|-------------|
| `name` | string | ✅ | Template name |
| `subject_line` | string | ✅ | Email subject (supports `{{variables}}`) |
| `content` | string | ✅ | HTML body (supports `{{first_name}}`, `{{company}}`, etc.) |
| `folder` | string | | General folder ID (UUID). Must be a folder created without a `type` (i.e., not a mailbox folder). |
| `starred` | boolean | | Star the template |
| `attachments` | file[] | | Files to attach (**max 3 total**, 10 MB each: documents, images except SVG, and archives). Use FormData field name `attachment`. A file that is not allowed returns `400` with a `code`. |

A missing or non-string `name`, `subject_line` or `content` returns `400` (`name is required and must be a string`, and so on).

Response: `{ success, message: "Template created successfully", data }`. `data` is the template with its `id` and `cold_email_score`:
```json
{
  "score": 72.5,
  "rating": "Good",
  "details": {
    "word_count": 85,
    "personalization_count": 3,
    "link_count": 1,
    "image_count": 0,
    "question_count": 1,
    "spam_word_count": 0,
    "spam_categories": { "Over Promise": 0, "Urgency": 0, "Shady": 0, "Money": 0, "Unnatural": 0 }
  }
}
```

`rating` is `Perfect` (90 and up), `Good` (70 and up), `Poor` (50 and up) or `Very Poor`.

## Update Template

**PATCH** `/templates/:id` (ObjectId)

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json` (use `multipart/form-data` when you attach files)

Body:
```json
{
  "name": "Updated Template",
  "subject_line": "New subject {{first_name}}",
  "content": "<p>Updated content here</p>",
  "remove_attachments": ["1764562800000_old_file.pdf"]
}
```

| Field | Type | Description |
|-------|------|-------------|
| `name` | string | New template name |
| `subject_line` | string | New subject line |
| `content` | string | New HTML body |
| `folder` | string | Move template to a general folder (a folder created without a `type`, not a mailbox folder). Pass an empty string to remove from folder. |
| `starred` | boolean | Star/unstar |
| `attachments` | file[] | New files to **append** (total must not exceed 3). Use FormData field name `attachment` |
| `remove_attachments` | string[] | The `name` of each existing attachment to **remove**, exactly as `GET /templates/:id` returns it in `attachments[].name` (it starts with a prefix, such as `1764562800000_`). A JSON array string also works in FormData. |

> **IMPORTANT**: To remove attachments, use the `remove_attachments` array with the stored attachment **names**, not bare file names and not the `attachments` field.

`archived` is ignored here; use the archive endpoint. Response: `{ success, message: "Template updated successfully", data: { success: true } }`.

Errors: `404 Template not found`; `403 Forbidden` when your role only sees its own templates and this one is not yours; `400` when the attachments would exceed 3 (`Maximum 3 attachments allowed per template`) or `remove_attachments` is not an array.

## Archive Template

**PUT** `/templates/:id/archive` (ObjectId)

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{ "archived": true }
```

`archived` defaults to `true` when the body is empty. Send `{ "archived": false }` to unarchive. Response: `{ success: true, message: "Template archived" }` (or `"Template unarchived"`).

**Templates a sequence uses.** Archiving a template that any sequence still uses (archived sequences included) is refused with `409`:

```json
{
  "success": false,
  "code": "IN_USE",
  "message": "This template is used in 1 sequence: \"Q1 Outbound Campaign\". If you archive it, those steps stop working until you choose another one.",
  "sequences": [{ "id": "a1b2c3d4-e5f6-7890-abcd-000000000009", "name": "Q1 Outbound Campaign" }]
}
```

`sequences` lists up to 50 of them. Ask the user before you go ahead, then repeat the request with `force`, either in the body (`{ "archived": true, "force": true }`) or as `?force=true`. Those steps then stop working: the next launch or edit of each sequence is refused until it uses another template. Unarchiving and archiving an already archived template are never asked about.

## Send a Test Email

**POST** `/templates/:id/send-test` with `{ "sender_id": "mailbox-uuid" }`

Sends the template through that mailbox. It always goes to the email address of the key's user, never to another address. Errors: 400 without `sender_id`, 404 when the template or mailbox is not found.
