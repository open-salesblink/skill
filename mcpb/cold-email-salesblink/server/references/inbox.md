# Inbox & Outreach

## Endpoints

| Endpoint                    | Method | Scope         | Description                                       |
| --------------------------- | ------ | ------------- | ------------------------------------------------- |
| `/inbox`                    | GET    | `inbox.read`  | Retrieve inbox conversations                      |
| `/inbox/:messageId/thread`  | GET    | `inbox.read`  | Get all messages in one conversation              |
| `/inbox/:messageId/reply`   | POST   | `inbox.write` | Reply to a lead's email                           |
| `/inbox/:messageId/forward` | POST   | `inbox.write` | Forward an email to another recipient             |
| `/inbox/:messageId`         | PATCH  | `inbox.write` | Mark as read/unread, set the reply tag (outcome)  |
| `/inbox/:messageId/cancel`  | POST   | `inbox.write` | Cancel a scheduled reply                          |
| `/inbox/:messageId/send-preview` | POST | `inbox.write` | Show what a reply or forward would send, without sending |
| `/reply-tags`               | GET    | `inbox.read`  | List the built-in, custom and deleted reply tags  |
| `/reply-tags`               | POST   | `inbox.write` | Create a custom reply tag                         |
| `/reply-tags/:id`           | PATCH  | `inbox.write` | Change a custom reply tag                         |
| `/reply-tags/:id`           | DELETE | `inbox.write` | Delete a custom reply tag                         |
| `/tasks`                    | GET    | `tasks.read`  | List manual tasks, or emails waiting for approval |
| `/tasks/:id/complete`       | POST   | `tasks.write` | Mark a manual task done                           |
| `/tasks/approve`            | PUT    | `tasks.write` | Approve emails waiting in the Outbox              |

`:messageId` is the conversation's `messageId`, as returned by `GET /inbox`. A sequence's follow-ups share the `messageId` of their conversation, so the whole exchange is one conversation. An id saved from an older follow-up still resolves to its conversation.

Owner and admin keys act on every conversation in the workspace. For other roles, reply and update are limited to your own conversations (403 `Forbidden` otherwise).

## Get Inbox

**GET** `/inbox`

Headers:

- `Authorization`: `SALESBLINK_API_KEY`

Query params:

| Param      | Type    | Description                                                                                          |
| ---------- | ------- | ---------------------------------------------------------------------------------------------------- |
| `type`     | string  | `draft`, `scheduled`, `sent`, `archived`, or omit for replies (default). Any other value is treated as the default |
| `limit`    | integer | Max 100 (default: 100)                                                                               |
| `skip`     | integer | Offset (default: 0)                                                                                  |
| `sequence` | string  | Filter by sequence UUID                                                                              |
| `outcome`  | string  | Filter by reply tag: a value listed under Update Mail State, or a custom tag id                      |
| `search`   | string  | Search in body, subject, or email address (max 200 characters, otherwise 400)                        |
| `date`     | string  | Date range as `startTimestamp-endTimestamp` (milliseconds)                                           |
| `sender`   | string  | Filter by mailbox ID                                                                                 |
| `unread`   | boolean | `true` or `1` lists only unread conversations                                                        |

Without `sender`, only mailboxes with "Show replies in Inbox" turned on are included.

> **Note:** `owned_by` is not a filter on this endpoint. Rows carry `owned_by` (the owner's email) in the response, so filter by it client-side.

```
GET /inbox?type=sent&limit=50&skip=0
GET /inbox?type=sent&sequence=SEQ_ID&limit=100
GET /inbox?search=acme&unread=true&limit=20
```

Response `data`:

| Field                 | Description                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `result`              | One row per conversation: its newest message, plus `messageCount`, `unread`, `outcome` and `bounced` for the whole conversation |
| `totalCount`          | Number of matching conversations (always exact for API keys)                                                        |
| `totalCountEstimated` | `false` for API keys                                                                                                |
| `count`               | Number of replies you can see, ignoring filters. `0` when `skip` is above 0                                         |

## Get Thread

**GET** `/inbox/:messageId/thread`

Headers:

- `Authorization`: `SALESBLINK_API_KEY`

Returns all messages in the conversation as an array in `data`, oldest first. Archived conversations are included. An unknown id returns 404 `Invalid thread id.`

## Forward Email

**POST** `/inbox/:messageId/forward`

Headers:

- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:

```json
{
  "email": "colleague@company.com",
  "content": "<p>Please see below.</p>"
}
```

| Field              | Type    | Req | Description                                                              |
| ------------------ | ------- | --- | ------------------------------------------------------------------------ |
| `email`            | string  |     | Recipient email address (defaults to the original contact if omitted)    |
| `content`          | string  |     | HTML content to send. Omit it to forward the newest message's body as-is |
| `cc`               | string  |     | Optional CC email address                                                |
| `bcc`              | string  |     | Optional BCC email address                                               |
| `scheduled_time`   | integer |     | Schedule at this timestamp (ms). Defaults to ~20s delay                  |
| `tzMode`           | string  |     | Timezone mode: `"sequence"` or `"custom"`                                |
| `selectedTimezone` | string  |     | Timezone identifier if tzMode is custom                                  |

> If `email` is omitted, the email is forwarded to the original contact. `email`, `cc` and `bcc` take one address or a comma- or semicolon-separated list. An invalid address returns 400 with the field name, for example `cc: "x" is not a valid email address`.
> Attachments follow the same rules as Reply to Email. With no new attachment, the newest message's attachments are forwarded.

Returns the new forwarding task in `data` with the message `Message forwarded successfully`. See Reply and forward errors for the blocklist check.

## Reply to Email

**POST** `/inbox/:messageId/reply`

Headers:

- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:

```json
{
  "content": "<p>Thanks for getting back to me! Let's schedule a call.</p>",
  "cc": "manager@company.com"
}
```

| Field              | Type    | Req | Description                                             |
| ------------------ | ------- | --- | ------------------------------------------------------- |
| `content`          | string  | ✅  | HTML content of the reply                               |
| `cc`               | string  |     | Optional CC email address (one, or a comma- or semicolon-separated list) |
| `bcc`              | string  |     | Optional BCC email address (same format as `cc`)        |
| `scheduled_time`   | integer |     | Schedule at this timestamp (ms). Defaults to ~20s delay |
| `tzMode`           | string  |     | Timezone mode: `"sequence"` or `"custom"`               |
| `selectedTimezone` | string  |     | Timezone identifier if tzMode is custom                 |

> Attachments are supported via FormData field `attachment`: up to 3 files, 10 MB each. Documents, images and archives are allowed; executables, HTML and SVG are refused with 400.
> Base64 PNG and JPEG images in the HTML are automatically uploaded to S3.
> The reply is automatically sent from the same mailbox that originally contacted the lead.

Returns `data` with `id`, `task_type` (`reply`), `status` (`scheduled`), `scheduled_time` (ISO 8601) and `message_id`, and the message `Reply scheduled successfully`. Keep the `id` if the user may want to cancel the reply.

### Reply and forward errors

Every error is `{ "success": false, "message": "..." }`.

| Status | Message                                                                                     | When                                                                                                   |
| ------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 400    | `content is required and must be a string`                                                  | Reply without `content`                                                                                |
| 400    | `cc: ...`, `bcc: ...` or `email: ...` with the reason                                       | An invalid address                                                                                     |
| 403    | `This recipient is on your blocklist or has unsubscribed, so the email wasn't sent.`        | Any recipient (the address you send to, the lead's current address, `cc`, `bcc`) or its domain is blocklisted or unsubscribed. Nothing is sent |
| 503    | `We couldn't check the blocklist, so the email wasn't sent. Please try again.`              | The blocklist lookup failed. The check fails closed: nothing is sent. Retry                            |
| 403    | `This mailbox moved to another workspace, so you can no longer send from it here.`          | The conversation's mailbox now belongs to another workspace                                            |
| 403    | `Forbidden`                                                                                 | Reply or update on a conversation that is not yours (keys other than owner and admin)                  |
| 404    | `Mail not found`                                                                            | Reply: unknown `messageId`                                                                             |
| 404    | `No previous mail found.`                                                                   | Forward: unknown `messageId`                                                                           |

## Update Mail State

**PATCH** `/inbox/:messageId`

Headers:

- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:

```json
{
  "unread": false,
  "outcome": "interested"
}
```

| Field      | Type    | Description                                                                                                                                                              |
| ---------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `unread`   | boolean | Mark as read (`false`) or unread (`true`)                                                                                                                                |
| `outcome`  | string  | Classify the reply: `"interested"`, `"not-interested"`, `"automatic-response"`, `"meeting-request"`, `"out-of-office"`, `"do-not-contact"`, `"wrong-person"`, `"closed"`, or a custom tag id from `GET /reply-tags` (for example `"c-pricing-question"`) |
| `approved` | boolean | `true` approves a pending reply (for example an AI draft) so it sends. Needs a role that can approve in the Outbox, otherwise 403 `Your role can view drafts but not approve them.` |

> **Note:** Any other field returns 400 `Invalid fields: "x". Allowed fields: "unread", "outcome", "approved".` An `outcome` that is neither in the table nor an active custom tag of the workspace returns 400 `Invalid outcome. Use one of: interested, not-interested, automatic-response, meeting-request, out-of-office, do-not-contact, wrong-person, closed, c-pricing-question.` (the list ends with the workspace's custom tag ids). A non-boolean `unread` or `approved` returns 400 `Invalid update payload.` A body with none of the three fields returns 400 `No updatable fields provided.`

Returns `data: "Mail updated."` with the message `Mail updated successfully`. An unknown `messageId` returns 404 `Mail not found`.

## Cancel a Scheduled Reply

**POST** `/inbox/:messageId/cancel`

The reply goes back to the thread's drafts. If the thread has several scheduled replies, send `{ "id": "<reply id>" }`; without it the call returns 409 `AMBIGUOUS` with `replies` (`{ id, scheduled_time }`). A reply that was already sent, or is being sent, returns 409 `ALREADY_SENT`. 404 means there is no scheduled reply.

## Preview a Reply or Forward

**POST** `/inbox/:messageId/send-preview`

Body: `mode` (`"reply"` or `"forward"`, required), `email` (forward only: the new recipient), `cc`, `bcc`.

Sends nothing. `data` has `mode`, `from`, `to`, `cc`, `bcc`, `subject`, `original_recipient` and `outside_recipient` (true when a forward goes to someone other than the original recipient). A blocked recipient gets the same 403 as the real send.

## Reply Tags

**GET** `/reply-tags` returns `data` with `builtin`, `custom` and `deleted`. Older replies and webhook events can still carry the ID of a deleted tag.

**POST** `/reply-tags`

```json
{ "name": "Pricing question", "color": "blue", "description": "Asks what it costs" }
```

All three fields are required. `name` is up to 30 characters, `color` is `gray`, `green`, `orange`, `red`, `blue` or `yellow`, and `description` is 10 to 200 characters. The AI uses the description to decide when to apply the tag. A workspace can have 20 custom tags. Returns `201`. A tag with the name of a deleted one gets its old ID back.

**PATCH** `/reply-tags/:id` changes any of the three fields. The ID stays the same.

**DELETE** `/reply-tags/:id` deletes a custom tag. `409 IN_USE` means a sequence uses the tag. `sequences` lists up to 50 of them as `{ id, name }`. Name them to the user and repeat with `force=true` (query or body) only after they confirm. Replies already tagged keep the ID.

Only owners and admins can manage tags (403 `FORBIDDEN` otherwise). Built-in tags can't be changed (404). Other 409 codes: `NAME_TAKEN`, `LIMIT_REACHED`, and `TAGS_CHANGED` (try again).

## Tasks and Outbox Approval

**GET** `/tasks`

| Param | Description |
| ----- | ----------- |
| `status` | `due` (default): overdue and due now. `upcoming`: scheduled later. `completed`: done. `review`: emails waiting in the Outbox for approval |
| `sequence` | Only tasks of this sequence ID |
| `limit`, `skip` | Page size (default 20, max 100) and offset |

Response: `{ success, data: [...], count }`. `count` covers all pages. Each task has `id`, `type` (for example `Call`), `title`, `due_at`, `completed_at`, `sequence_id`, `step_id`, `lead` (`{ id, email }`) and `owner_id`. With `status=review` it also has `subject`, `task_type` and `sender_id`. Editing a sequence rebuilds its tasks, so an ID you saved earlier can return 404.

**POST** `/tasks/:id/complete` marks a manual task done, and the lead moves to the next step. 409 `ALREADY_COMPLETED` or `NOT_SEQUENCE_TASK` (the task is not part of an active sequence).

**PUT** `/tasks/approve` with `{ "ids": ["<task id>"], "mode": "schedule" }` approves 1 to 200 emails from `GET /tasks?status=review`. `schedule` (default) sends at the scheduled time and `now` sends as soon as possible.

> **Approving sends real emails.** Show the user the recipients and subjects first.

Response: `data: { approved, skipped }`. Each `skipped` entry has `id`, `email` and `reason`. AI-personalized emails are always skipped (`personalized`): the user approves those one at a time in the Outbox. Developer and client keys can list these emails but not approve them (403).
