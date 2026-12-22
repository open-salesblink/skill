# Sequences

## Endpoints

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/sequences` | GET | `sequences.read` | List sequences. Query: `limit`, `skip` (a page number), `status` (`running`, `paused` = launched then paused, `draft` = never launched, `completed`, `needs-attention`), `folder`, `search`, `sortBy`, `sortType`, `owned_by`, `starred`, `archived`, `sendAll`, `fields` |
| `/sequences/:id` | GET | `sequences.read` | Get sequence details including the internal `flowchart` object |
| `/sequences/:id/stats` | GET | `sequences.read` | Get lifetime totals (sent, opens, replies and more) |
| `/sequences/:id/steps/stats` | GET | `sequences.read` | Results per email step, and per template for an A/B test |
| `/sequences/:id/sender-conflicts` | GET | `sequences.read` | Mailboxes that other running sequences also use |
| `/sequences/:id/retry-scheduling` | POST | `sequences.write` | Try again after scheduling failed |
| `/sequences/:id/leads` | GET | `sequences.read` | List leads in a sequence (supports `status` filter) |
| `/sequences/:id/leads/:leadId/messages` | GET | `sequences.read` | Message history for a lead in a sequence |
| `/sequences/:id/leads/:leadId/unsubscribe` | POST | `sequences.write` | Remove a lead from this sequence |
| `/sequences/:id/export` | GET | `sequences.read` | Export sequence leads as CSV |
| `/sequences/:id/status` | POST | `sequences.write` | Launch, pause, stop or archive a sequence (ACTIVE, PAUSED, STOPPED, ARCHIVED) |
| `/sequences` | POST | `sequences.write` | Create a full sequence with steps, mailboxes (`senders`) and lists |
| `/sequences/:id` | PATCH | `sequences.write` | Update settings, pause/resume, rewrite steps |
| `/sequences/:id/clone` | POST | `sequences.write` | Copy the steps and lists of a sequence into a new draft |
| `/sequences/:id/archive` | PUT | `sequences.write` | Archive or unarchive a sequence |

## Get Sequences

**GET** `/sequences`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

| Query param | Description |
|-------------|-------------|
| `limit` | Page size, max 100 (default 100) |
| `skip` | A **page number**, not an item offset. With `limit=20`, `skip=1` returns items 21 to 40. `GET /sequences/:id/leads` is different: there `skip` is an offset. |
| `status` | One of the values below. Leave it out to get every status. |
| `search` | Part of the sequence name |
| `folder` | Folder ID (UUID) |
| `starred`, `archived` | Filters that are on when the param is present. Any value counts as true, including `false`, so leave the param out to turn the filter off. Archived sequences are hidden unless `archived` or `sendAll` is set. |
| `sendAll` | Include archived sequences along with the active ones |
| `sortBy` | `last_modified` (default, newest first), `name`, `created_date`, `scheduledAt`, `sent`, `opens`, `clicks`, `replies` |
| `sortType` | `DESC` for descending. Upper case only: any other value sorts ascending. |
| `owned_by` | Owner's user ID (from `GET /users`). Owners and admins only; other roles always see their own sequences. |
| `fields` | `summary` leaves out each flowchart's edges and node data |

| `status` value | Meaning |
|----------------|---------|
| `running` | Not paused and not completed. Sequences that use a mailbox which is not sending because of an error are listed under `needs-attention` instead. |
| `paused` | Launched, then paused. Includes sequences paused automatically after high bounces (`bouncePause` is true). |
| `draft` | Never launched: paused and no launch time. A sequence created through the API stays a draft until you launch it. |
| `completed` | Completed or stopped |
| `needs-attention` | Not paused and uses a mailbox which is not sending because of an error |

Response: `{ success, message, data: [...] }`. There is no total count, so keep paging until a page returns fewer than `limit` items.

## Get Sequence by ID

**GET** `/sequences/:id` (UUID)

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

> **Note:** The response exposes the internal `flowchart` object. Step data must be read from `flowchart`, not from a simplified `steps` array.

The flowchart can hold more than `steps` can write. Sequences built in the dashboard may also contain If/Else branches, A/B splits, tasks and lead actions (move, remove or unsubscribe a lead). Each node's `type` says which one it is.

Also in the response:
- `revision`: goes up each time the steps or settings are edited. Renaming, starring, moving, archiving, pausing and resuming leave it as it is. Send it back when you update the sequence (see Update Sequence).
- `pause_reason`: why the sequence is paused, for example `bounce_threshold`, or `null`.
- `scheduling_error`: `{ message, at }` when scheduling failed, otherwise `null`. See Failed scheduling.

Unknown ID: `404 Sequence not found`.

## Get Sequence Stats

**GET** `/sequences/:id/stats`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Returns lifetime totals for the sequence. The query params `from`, `to` and `sender` are accepted but ignored. There is no per-mailbox breakdown.

```json
{
  "success": true,
  "message": "Sequence statistics retrieved successfully",
  "data": {
    "leads": 120,
    "sent": 80,
    "scheduled": 300,
    "outbox": 0,
    "opens": 41,
    "link_clicks": 6,
    "replies": 9,
    "bounced": 2,
    "unsubscribed": 1,
    "positive_replies": 4,
    "errors": 0
  }
}
```

- `scheduled`: emails queued to send.
- `outbox`: emails waiting for your approval. Counted only while the sequence holds emails in the Outbox (`checkEmailBeforeSending`).
- `positive_replies`: replies tagged `interested` or `meeting-request`.
- `errors`: emails that failed plus leads that were skipped.

## Get Step Stats

**GET** `/sequences/:id/steps/stats`

`data.steps` has one entry per email step: `step_id`, `step_number`, `template`, `ab_test` and `totals` (`sent`, `opens`, `clicks`, `replies`, `bounced`). An A/B step also has `variants` with the same totals per template. A deleted step that sent emails comes last with `step_number: null`.

## Get Mailbox Conflicts

**GET** `/sequences/:id/sender-conflicts`

`data.conflicts` lists the mailboxes of this sequence that other running sequences also use, each with `sender_id`, `email` and `sequences`. It is empty when there are none.

## Create Sequence

**POST** `/sequences`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "name": "Q1 Outbound Campaign",
  "senders": "a1b2c3d4-e5f6-7890-abcd-000000000001,a1b2c3d4-e5f6-7890-abcd-000000000002",
  "lists": ["b2c3d4e5-f6a7-8901-bcde-000000000001"],
  "steps": [
    { "type": "email", "template_id": "507f1f77bcf86cd799439011" },
    { "type": "delay", "days": 3 },
    { "type": "email", "template_id": "507f1f77bcf86cd799439012", "send_as": "followup" }
  ],
  "paused": false,
  "launchTimingMode": "schedule",
  "scheduledAt": 1803909600000,
  "timezone": "Asia/Calcutta",
  "delayEnabled": true,
  "delayFrom": 10,
  "delayTo": 20,
  "stopWhenReplyRecieved": true,
  "stopWhenReplyRecievedWhen": "contact",
  "emailSendingHours": [
    { "enabled": true, "name": "Monday", "fromTime": "09:00", "toTime": "17:00" },
    { "enabled": true, "name": "Tuesday", "fromTime": "09:00", "toTime": "17:00" },
    { "enabled": true, "name": "Wednesday", "fromTime": "09:00", "toTime": "17:00" },
    { "enabled": true, "name": "Thursday", "fromTime": "09:00", "toTime": "17:00" },
    { "enabled": true, "name": "Friday", "fromTime": "09:00", "toTime": "17:00" },
    { "enabled": false, "name": "Saturday", "fromTime": "09:00", "toTime": "17:00" },
    { "enabled": false, "name": "Sunday", "fromTime": "09:00", "toTime": "17:00" }
  ]
}
```

Required fields marked with ✅:

| Field | Type | Req | Description |
|-------|------|-----|-------------|
| `name` | string | ✅ | Sequence name |
| `senders` | string | ✅ | **Comma-separated string** of mailbox IDs (called senders in the API) and mailbox folder IDs (NOT an array). Folder IDs here must be folders of type `email-sender`. |
| `lists` | string[] | ✅ | Array of list UUIDs. At least one. |
| `steps` | Step[] | ✅ | Ordered array of email and delay steps. At least one. |
| `folder` | string | | General folder ID (UUID). Must be a folder created without a `type` (i.e., not a mailbox folder). |
| `starred` | boolean | | Star the sequence. Used on update only: create ignores it, so set it with `PATCH`. |
| `paused` | boolean | | Create in paused state (default: **true**). A paused sequence with `launchTimingMode` `"now"` is a draft. |
| `launchTimingMode` | string | | `"now"` (default): with `paused: false` the sequence starts in 5 minutes. `"schedule"`: starts at `scheduledAt` (requires `scheduledAt`). |
| `scheduledAt` | integer | | UTC timestamp in **milliseconds**, in the future. Required if `launchTimingMode = "schedule"`. Send a number: ISO 8601 strings are not parsed and make the request fail. |
| `timezone` | string | | IANA timezone for the sending hours, e.g. `"Asia/Calcutta"` or `"America/New_York"`. Defaults to `"UTC"`. |
| `delayEnabled` | boolean | | Enable random delay between emails (default: true) |
| `delayFrom` | integer | | Minimum delay in minutes (default: 10) |
| `delayTo` | integer | | Maximum delay in minutes (default: 20). Must not be below `delayFrom` while the delay is enabled. |
| `stopWhenReplyRecieved` | boolean | | Stop sequence when lead replies (default: true). Needs `checkEmailReply`. |
| `stopWhenReplyRecievedWhen` | string | | `"contact"` or `"contact-with-same-domain"` (default: `"contact"`) |
| `evergreen` | boolean | | Keep emailing new leads added to the sequence's lists (default: false) |
| `bounceThreshold` | number | | Bounce rate in **percent** at which auto-pause pauses the sequence (default: 2). The dashboard allows 1 to 5. |
| `bouncePause` | boolean | | Set by the server when auto-pause paused the sequence on bounces. Sending it does not switch auto-pause on or off; use `autoPause`. (default: false) |
| `autoPause` | boolean | | Pause the sequence when the bounce rate reaches `bounceThreshold` (default: true) |
| `autoTagReplies` | boolean | | Tag each reply's outcome with AI (default: true when your plan includes AI reply tagging; needs `checkEmailReply`). A non-boolean value gets a 400. |
| `stopOnOutOfOffice` | boolean | | Stop the sequence for a lead when they send an out-of-office or other automatic reply. When false, the lead's next emails wait until the day after the return date in the reply (default: false) |
| `outOfOfficeWaitDays` | integer | | If an out-of-office or automatic reply has no return date, the number of days after the reply to wait before the lead's next email, 1-90. Ignored when `stopOnOutOfOffice` is true (default: 7) |
| `plainText` | boolean | | Send as plain text (default: true). Turns off open and click tracking, so `checkEmailOpen` and `checkEmailClick` do nothing. Set `false` to send HTML. |
| `auto_reply` | boolean | | Let AI prepare a reply to a lead's reply (default: true). Takes effect only when `stopWhenReplyRecieved` is false and AI auto-reply is on in your AI settings. |
| `matchProvider` | boolean | | Send from a mailbox with the same email provider as the lead (default: true) |
| `skip_esg` | boolean | | Skip leads behind an email security gateway you selected in your settings (default: true). Used only when `sendToOnlyVerifiedEmail` is true. |
| `sendToOnlyVerifiedEmail` | boolean | | Only send to leads that were verified in SalesBlink (default: false). Unverified leads are skipped. |
| `validEmail` | boolean | | Allow leads with a valid verification result (default: true). Used only when `sendToOnlyVerifiedEmail` is true. |
| `riskyEmail` | boolean | | Allow leads with a risky verification result (default: true). Used only when `sendToOnlyVerifiedEmail` is true. |
| `invalidEmail` | boolean | | Allow leads with an invalid verification result (default: true). Used only when `sendToOnlyVerifiedEmail` is true, so with the defaults it skips only unverified leads. |
| `checkEmailOpen` | boolean | | Track opens (default: false). Needs `plainText: false`. |
| `checkEmailClick` | boolean | | Track link clicks (default: false). Needs `plainText: false`. |
| `checkEmailReply` | boolean | | Track replies (default: true). Needed to stop on reply, tag replies and for AI replies. |
| `checkEmailBeforeSending` | boolean | | Hold every email in the Outbox until you approve it (default: **true**) |
| `bcc` | string | | BCC email address for all outgoing emails (default: `""`) |
| `emailSendingHours` | array | | Sending hours per day of the week (see default below). At least one day must be enabled, and each enabled day's `toTime` must be later than its `fromTime` (24-hour `HH:mm`). |

> **Approval is on by default.** Unless you send `checkEmailBeforeSending: false`, every email the sequence schedules waits in the Outbox (`https://run.salesblink.io/outreach/outbox`) until someone approves it. To approve them through the API, use `GET /tasks?status=review` and `PUT /tasks/approve` (see the inbox reference).

**Steps structure** (ordered array mixing `email` and `delay` types):

```json
"steps": [
  { "type": "email", "template_id": "507f1f77bcf86cd799439011" },
  { "type": "delay", "days": 3 },
  { "type": "email", "template_id": "507f1f77bcf86cd799439012", "send_as": "followup" }
]
```

- `type: "email"` → MUST include `template_id` (the template's `id`, a 24-character MongoDB ObjectId). MAY include `send_as`: `"new"` (default) sends a fresh thread; `"followup"` sends the email as a reply in the lead's existing thread (`"Re: <original subject>"`).
- `send_as: "followup"` is ignored on the **first email step** of the sequence, because there is no previous thread to reply to, so it always sends as a new thread. Only steps after the first email can follow up.
- `type: "delay"` → MUST include `days` (a positive number of days to wait). `send_as` is not valid on delay steps.
- Omitting `type` or misspelling it fails with a 400.
- `steps` writes `email` and `delay` steps in a straight line. For If/Else branches, A/B splits, tasks and lead actions, use the dashboard, or `flowchart` on `PATCH /sequences/:id`.
- The stored value is readable back on `GET /sequences/:id` as `flowchart.nodes[].data.send_as` (`{ "label": "RE: Follow Up", "value": "followup" }`); nodes without `send_as` send as new threads.

**Default `emailSendingHours`:**
```json
[
  { "enabled": true, "name": "Monday", "fromTime": "09:00", "toTime": "17:00" },
  { "enabled": true, "name": "Tuesday", "fromTime": "09:00", "toTime": "17:00" },
  { "enabled": true, "name": "Wednesday", "fromTime": "09:00", "toTime": "17:00" },
  { "enabled": true, "name": "Thursday", "fromTime": "09:00", "toTime": "17:00" },
  { "enabled": true, "name": "Friday", "fromTime": "09:00", "toTime": "17:00" },
  { "enabled": false, "name": "Saturday", "fromTime": "09:00", "toTime": "17:00" },
  { "enabled": false, "name": "Sunday", "fromTime": "09:00", "toTime": "17:00" }
]
```

Response (status 200):
```json
{
  "success": true,
  "message": "Sequence created successfully. You will need to approve emails manually from the outbox before they are sent.",
  "data": { "id": "new-sequence-uuid", "name": "Q1 Outbound Campaign", "paused": false, "date_created": 1796122800000 }
}
```

The second sentence of `message` is left out when `checkEmailBeforeSending` is false.

Errors are `400` with `{ success: false, message }`:

- `name is required and must be a string`
- `senders is required and must be a string (comma-separated UUIDs)`
- `lists is required and must be a non-empty array`
- `steps is required and must be a non-empty array`
- `steps[0].type must be 'email' or 'delay'`, `steps[0].template_id is required for email type`, `steps[1].days is required for delay type and must be a number`, `steps[1].send_as is only valid for email steps.`, `steps[2].send_as must be 'new' or 'followup'.` (the number is the step's position)
- `One or more selected lists do not exist or are not accessible.`
- `One or more selected senders or sender folders do not exist or are not accessible.`
- `One or more selected email templates do not exist or are not accessible.` Also returned when a `template_id` is not a valid 24-character ID.
- `scheduledAt is required when launchTimingMode is "schedule"` and `scheduledAt must be a future timestamp`
- `delayFrom must be less than or equal to delayTo when delay is enabled`
- `At least one day for sending should be selected.` and `"Till" time should be more than "From" time on Monday` (the day is the one that failed)
- `stopOnOutOfOffice must be true or false.` and `outOfOfficeWaitDays must be a whole number from 1 to 90.`
- `List "<name>" is still processing duplicate removal. Please try again in a few minutes.` (only when creating with `paused: false`)

## Update Sequence

**PATCH** `/sequences/:id` (UUID)

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "folder": "folder_uuid",
  "paused": true
}
```

Accepts the same fields as create (all optional), plus `starred`. Also used to **pause/resume** (`paused`). `archived` is not accepted here; use `PUT /sequences/:id/archive`. Response: `{ success: true, message: "Sequence updated successfully", data: { revision } }`.

> **Critical**: When updating `steps`, the entire array is **replaced**: send the full desired step list. This rebuilds the whole flowchart from the steps. If the sequence has branches, Wait-until steps, tasks or lead actions, the call returns `409` with `code: "FLOWCHART_BRANCHED"` and changes nothing. `force: true` goes ahead and erases them, so ask the user first.

> **Editing a branching sequence**: read it with `GET /sequences/:id`, change `flowchart`, and send `{ "flowchart": { "nodes": [...], "edges": [...] }, "revision": <revision> }`. It replaces the whole flow, including the lists in its source steps, so don't send `steps` or `lists` with it. The flow must be a tree without loops, and branches can't rejoin. A malformed flowchart gets a 400.

> **`revision`** is required with `flowchart` (400 `REVISION_REQUIRED`) and optional otherwise. If someone saved the sequence after you read it, the call returns 409 `SEQUENCE_CHANGED`: read it again and redo the change.

> To change `lists`, send them together with `steps`. The flowchart's source step decides which lists feed the sequence, and only a `steps` update rewrites it.

> Updates to `name`, `starred`, `folder`, `stopOnOutOfOffice` or `outOfOfficeWaitDays` do **not** trigger task rescheduling. `folder` must be a folder created without a `type` (i.e., not a mailbox folder). All other field updates do, and they re-check the lists and templates the sequence uses: if one is archived or deleted, or a step has no list or template, the call fails with a 500 and `message.error` lists the problems (for example `Template Intro is deleted or archived.`).

- A completed sequence only accepts `starred`, `archived`, `folder` and `paused`. Anything else returns `403` with `This sequence is completed and cannot be modified. You can only update the starred, archived, folder and paused fields.`
- `evergreen: false` on an Evergreen sequence returns `400` with `Evergreen cannot be disabled for an Evergreen sequence.`
- Launching (`paused: false`), or changing a running sequence in a way that reschedules it, is refused with `400` while a source list is still removing duplicates.
- Unknown ID: `404 Sequence not found`. Another user's sequence for a role that only sees its own: `403 Forbidden`.

## Clone Sequence

**POST** `/sequences/:id/clone` (UUID)

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Copies the steps and lists (the flowchart) into a new draft named `<name> (Clone)`. Mailboxes, folder, schedule and every sequence setting (delays, sending hours, stop on reply, tracking and so on) are **not** copied, and the clone starts with no mailboxes. Its settings are not the defaults listed under Create Sequence either. Outbox approval (`checkEmailBeforeSending`), stop on reply (`stopWhenReplyRecieved`) and sending to invalid emails (`invalidEmail`) are all off. Set `senders` and any setting you need with `PATCH` before you launch it. If you want the original's settings, read them with `GET /sequences/:id` and send them in that `PATCH`. The clone's `lists` field reads `[]` even though its flowchart still sends to the original's lists. To change steps or lists, send `steps` and `lists` together: `lists` alone doesn't change who is emailed, and `steps` alone leaves the clone with no lists.

Response:
```json
{
  "success": true,
  "data": { "clonedSequenceId": "new-sequence-uuid" },
  "message": "Sequence cloned successfully"
}
```

Unknown ID: `404` with `Could not find the sequence!`.

## Archive Sequence

**PUT** `/sequences/:id/archive` (UUID)

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{ "archived": true }
```

`archived` defaults to `true` when the body is empty. Send `{ "archived": false }` to unarchive.

Archiving a sequence automatically pauses it and removes its pending email tasks. Unarchiving does not resume it: the sequence stays paused until you launch it. `:id` can also be a comma-separated list of sequence IDs to archive several at once; IDs you cannot access are skipped, and the call returns `404 Sequence not found` only if none are accessible.

Response: `{ success: true, message: "Sequence archived" }` (or `"Sequence unarchived"`).

Archiving a sequence never returns `409 IN_USE`. That check applies to the lists and templates a sequence uses (see the lists and templates docs).

## Sequence Lead Lifecycle

**GET** `/sequences/:id/leads`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params: `limit` (max 500, default 100), `skip` (offset), `status` (`not_contacted`, `contacted`, `opened`, `clicked`, `replied`, `bounced`, `unsubscribed`)

The status filter works in two scopes: `not_contacted` (first email not yet sent) and `contacted` (first email sent) are evaluated on the lead's first-outreach task. `opened`, `clicked`, `replied`, `bounced` and `unsubscribed` match engagement recorded on any step of the sequence, so leads who engaged with a follow-up step are included. An unknown `status` value applies no filter.

Response: `{ success, data: [...], count, total, skip, limit }`. Each lead is `{ lead_id, email, first_name, last_name, company_name, status, last_task_time }`. The `status` field reads `Not Contacted`, `Contacted`, `Opened`, `Clicked`, `Replied`, `Bounced` or `Unsubscribed`. A lead appears once per page, so `count` can be lower than `limit` and `total`.

**GET** `/sequences/:id/leads/:leadId/messages`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

`leadId` is the lead's `lead_id`.

Query params: `from`, `to` (Unix ms), `limit` (max 500, default 100), `skip` (offset)

Response: `{ success, data: [...], count, skip, limit }`, newest first. Each entry is `{ id, time, type, message, body, sender, email, node, link }`.

Unknown sequence or lead: `404` with `Sequence not found` or `Lead not found`.

**POST** `/sequences/:id/leads/:leadId/unsubscribe`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Removes the lead from this sequence only (same behavior as the internal remove-from-sequence action). It deletes the lead's pending emails here and keeps the lead out when the sequence rebuilds. It does not add the lead to the unsubscribe list; use `POST /leads/:id/unsubscribe` for that. Returns `{ success: true, message: "Lead removed from sequence" }`. Unknown sequence or lead: `404`.

## Sequence Export & Status

**GET** `/sequences/:id/export`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params: `limit` (max 50000, default 10000)

Returns a CSV download (UTF-8 with a byte order mark) of the sequence's leads, without archived leads. Columns: `lead_id`, `email`, `first_name`, `last_name`, `company_name`, `phone`, `status`, `sent`, `opened`, `clicked`, `replied`, `bounced`, `unsubscribed`, `created_date`. There is no `skip`. Unknown ID: `404 Sequence not found`.

**POST** `/sequences/:id/status`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{ "status": "PAUSED" }
```

`status` is case-insensitive. Each value sets the flags below, runs the same rebuild as a `PATCH`, and returns before the emails are scheduled.

| Status | What it does |
|--------|--------------|
| `ACTIVE` | Launches or resumes the sequence, and unarchives it. A draft starts at its saved launch time if that is still ahead, otherwise in 5 minutes. |
| `PAUSED` | Pauses the sequence, unarchives it, and deletes its pending emails (they are rebuilt on resume). |
| `STOPPED` | Pauses the sequence and marks it completed. A completed sequence cannot be launched or edited again. |
| `ARCHIVED` | Archives and pauses the sequence, and deletes its pending emails. |

Response:
```json
{
  "success": true,
  "message": "Sequence status updated to PAUSED",
  "data": { "sequence_id": "sequence-uuid", "status": "PAUSED" }
}
```

Errors:
- `400` `status must be ACTIVE, PAUSED, STOPPED, or ARCHIVED`
- `404` `Sequence not found`
- `403` `This sequence is completed and cannot be edited.` (any status, once the sequence is completed or stopped)
- `400` with the `List "<name>" is still processing duplicate removal...` message when `ACTIVE` finds a source list that is still removing duplicates
- `500` with `message.error` when `ACTIVE` finds an archived or deleted list or template, or a step with no list or template. The sequence stays paused.

### Failed scheduling

A launch or edit returns success and schedules in the background. If the run fails (for example, none of the sequence's mailboxes can send), the server retries after 1, 5 and 15 minutes and then leaves the sequence failed. The dashboard shows "Scheduling failed" with the error and a Retry button. `GET /sequences/:id` returns the error in `scheduling_error`. Fix the cause, then call **POST** `/sequences/:id/retry-scheduling`. It returns 409 when there is no failed scheduling to retry. A successful retry starts sending.
