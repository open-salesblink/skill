# Workflow Examples

## End-to-End Campaign Setup

Goal: Build a complete outreach campaign from scratch.

### Step 1: Create a list

**POST** `/lists`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "name": "Q1 Prospects"
}
```

Extract `LIST_ID` from `data.id` in the response. Duplicates are removed in the next step, with `remove_duplicates` on `POST /contacts`.

### Step 2: Add leads to the list

**POST** `/contacts`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "list_id": "LIST_ID_HERE",
  "contacts": [
    { "email": "alice@corp.com", "first_name": "Alice", "company_name": "Corp Inc" },
    { "email": "bob@startup.io", "first_name": "Bob", "company_name": "Startup IO" }
  ],
  "remove_duplicates": true
}
```

One call takes up to 500 leads and every key must be snake_case. The response is `{ "success": true }`.

### Step 3: Create email templates

**POST** `/templates`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "name": "Intro Email",
  "subject_line": "Quick question, {{first_name}}",
  "content": "<p>Hi {{first_name}},</p><p>I noticed {{company}} is scaling fast...</p>"
}
```

Extract `TEMPLATE_1_ID` (the 24-character ObjectId) from `data.id`. Repeat for follow-up templates.

### Step 4: Fetch your mailboxes

**GET** `/senders`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Extract the target mailbox ID (`MAILBOX_ID`, a UUID) from `data[].id`.

### Step 5: Create the sequence

**POST** `/sequences`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "name": "Q1 Outbound Campaign",
  "senders": "MAILBOX_ID_HERE",
  "lists": ["LIST_ID_HERE"],
  "steps": [
    { "type": "email", "template_id": "TEMPLATE_1_ID" },
    { "type": "delay", "days": 3 },
    { "type": "email", "template_id": "TEMPLATE_2_ID", "send_as": "followup" }
  ],
  "paused": false,
  "launchTimingMode": "schedule",
  "scheduledAt": 1803909600000,
  "timezone": "America/New_York"
}
```

`scheduledAt` is a Unix timestamp in milliseconds and must be in the future (the value above is 9:00 AM New York on 1 March 2027). Extract `SEQUENCE_ID` from `data.id`.

By default a new sequence holds every email in the Outbox until someone approves it, so nothing sends on its own. Add `"checkEmailBeforeSending": false` to send without review, or approve the emails in the dashboard Outbox (`https://run.salesblink.io/outreach/outbox`). To create a draft instead, leave out `paused`, `launchTimingMode` and `scheduledAt`, then launch it later with `POST /sequences/:id/status` and `{ "status": "ACTIVE" }`.

## Clone and Modify Workflow

Goal: Duplicate an existing sequence and tweak it.

### 1. Clone the sequence (creates a draft copy)

**POST** `/sequences/:id/clone`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Extract `NEW_SEQ_ID` from `response.data.clonedSequenceId`.

The clone copies the original's flowchart (its steps and the lists they send to) and is named `<name> (Clone)`. It has no mailboxes, and its settings are not the ones a new sequence gets: Outbox approval (`checkEmailBeforeSending`), stop on reply (`stopWhenReplyRecieved`) and sending to invalid emails (`invalidEmail`) are all off. Its `lists` field reads `[]`, but launching it unchanged still emails the original's lists. Set its mailboxes and settings with `PATCH` before launching it. To change the steps or the lists, send `steps` and `lists` in the same `PATCH`: `lists` alone is stored but doesn't change who is emailed, and `steps` without `lists` rebuilds the flowchart from the empty `lists` field, so the clone ends up with no lists.

### 2. Update the cloned sequence with its mailboxes and new steps

**PATCH** `/sequences/:id`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "name": "Q1 Campaign Variant B",
  "senders": "MAILBOX_ID_HERE",
  "lists": ["LIST_ID_HERE"],
  "steps": [
    { "type": "email", "template_id": "NEW_TEMPLATE_ID" },
    { "type": "delay", "days": 5 },
    { "type": "email", "template_id": "FOLLOW_UP_TEMPLATE_ID", "send_as": "followup" }
  ]
}
```

`steps` replaces the whole flowchart and is rebuilt from the `lists` sent with it. The clone's `lists` field is empty, so always send `lists` together with `steps`. Add any other setting you want to match the original (sending hours, delays, stop on reply).

### 3. Launch when ready

**PATCH** `/sequences/:id` (or `POST /sequences/:id/status` with `{ "status": "ACTIVE" }`)

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "paused": false,
  "launchTimingMode": "now"
}
```

## Archive Cleanup Workflow

Goal: Clean up old campaigns, lists, and templates.

### Archive a sequence (pauses it and removes pending tasks)

**PUT** `/sequences/:id/archive`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{ "archived": true }
```

### Archive the associated list

**PUT** `/lists/:id/archive`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{ "archived": true }
```

### Archive templates

**PUT** `/templates/:id/archive`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{ "archived": true }
```

### Expect `409 IN_USE`

A list or template that any sequence still uses is refused with `409` and `code: "IN_USE"`, and that includes sequences you archived a moment ago. The response names them in `sequences`. If the user confirms, repeat the request with `force`:

```json
{ "archived": true, "force": true }
```

Those sequences then fail their next launch or edit until they use another list or template.

> Archiving a sequence automatically pauses it and removes pending email tasks. Archiving a contact removes its pending tasks from all sequences. `PUT` calls are limited to 10 per minute.
