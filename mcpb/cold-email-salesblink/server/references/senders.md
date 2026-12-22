# Mailboxes & OAuth

Mailboxes (called senders in the API paths) are the connected accounts that send your sequence emails and receive replies.

## Endpoints

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/senders` | GET | `senders.read` | List all connected mailboxes (flat list, not grouped by folder) |
| `/senders/connect-link` | GET | `login_link` | Get a magic login link to the mailbox connection page in the SalesBlink web UI. |
| `/senders/bulk-connect-link` | GET | `login_link` | Get a magic login link to the bulk CSV mailbox upload page in the SalesBlink web UI. |
| `/senders/add-sender` | POST | `senders.write` | Add an SMTP/IMAP mailbox directly |
| `/senders/add-bulk-senders` | POST | `senders.write` | Upload a CSV of SMTP/IMAP mailboxes (multipart) |
| `/senders/:id` | PATCH | `senders.write` | Update mailbox settings (warmup, inbox, signature, tracking, folder, etc.) |
| `/senders/:id` | GET | `senders.read` | Get one mailbox |
| `/senders/:id` | DELETE | `senders.write` | Delete a mailbox |
| `/senders/:id/usage` | GET | `senders.read` | Which sequences use a mailbox, and what is waiting on it |
| `/senders/:id/domain-health` | GET | `senders.read` | Run a live check of the mailbox's domain |
| `/senders/:id/reconnect` | POST | `senders.write` | Reconnect a failed mailbox |
| `/senders/:id/health` | GET | `senders.read` | Get mailbox health/reputation score |
| `/senders/:id/warmup-stats` | GET | `senders.read` | Date-wise warmup stats |
| `/senders/:id/fetch-messages` | POST | `senders.write` | Retrieve sent emails and received replies for a mailbox (max 50 messages, use `?skip` for pagination) |
| `/senders/multi/fetch-messages` | POST | `senders.write` | Bulk retrieve sent emails and received replies across mailboxes (max 50 messages, use `?skip` for pagination) |
| `/warmup-links` | GET | `senders.read` | List warmup link configurations |
| `/oauth/google` | POST | `senders.write` | Get Google OAuth URL for connecting Gmail |
| `/oauth/outlook` | POST | `senders.write` | Get Microsoft OAuth URL for connecting Outlook |

## Get Mailboxes

**GET** `/senders`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params:
- `limit` (default and max 100)
- `skip` (counts pages of `limit` mailboxes, not single mailboxes: `skip=1&limit=50` starts at the 51st)
- `folder` (mailbox folder ID, a folder of type `email-sender`)
- `search` (part of a mailbox email address or alias)
- `filter`: `has-error`, `connecting`, `connected`, `warmup-active`, `warmup-paused`, `ready-for-outreach` or `no-custom-domain`. Any other value is ignored.
- `ids` and `ninids` (comma-separated mailbox IDs to include or leave out)
- `owned_by` (owners and admins only): filters by the owner's user ID, not email. Other roles always get only their own mailboxes.
- `fetchSentCount=true` adds `emailsSent` (emails sent today, UTC) to each mailbox

> **Note:** The response is a flat array of mailboxes. It is **not** grouped by folder.

Settings come back under their stored names, for example `warmupEnabled`, `warmupSchedule`, `maxDailyFrequency`, `starting_warmup_frequency`, `warmup_keyword`, `warmup_taper_disabled`, `healthScore` and `readyForOutreach` (`ready`, `not_ready` or `unknown`). `warmupURLs` entries are `{ label, value }` with the warmup link ID in `value`. `warmupTemplates` entries are `{ key, label, value }` with the template ID in `value`. `warmup_tier` and `warmup_tier_reason` appear only when warmup pools are enabled and warmup is on for the mailbox. Passwords and tokens are never returned.

If the workspace has no mailboxes, `data` is `[]` and `message` is `No mailboxes found. Please connect a mailbox (Google, Outlook, SMTP) or purchase DFY mailboxes with full deliverability setup.` A key with the `login_link` scope also gets `login_link` and `destination` at the top level of the response, next to `message`. On a trial the link opens billing (`/account/billing`) instead. A key without that scope gets only the message.

> Use `PATCH /senders/:id` with `folder` to move a mailbox into a mailbox folder, or pass an empty string to remove it from its folder. The `folder` field is **not** accepted when creating a mailbox.

## Get Single Mailbox Connection Link

**GET** `/senders/connect-link`

> **Important**: To connect a mailbox, use one of these options:
> - **Gmail / Google Workspace**: use **POST** `/oauth/google` to get an authorization URL. The mailbox is created automatically after OAuth completion.
> - **Microsoft 365 / Outlook**: use **POST** `/oauth/outlook` to get an authorization URL. The mailbox is created automatically after OAuth completion.
> - **SMTP/IMAP**: use **POST** `/senders/add-sender` (below), or request this endpoint to get a magic login link that opens the Mailboxes page of the SalesBlink web UI. The response's `destination` is still the old path `/outreach/email-senders?addsenders=true`, which redirects to `/outreach/mailboxes?addsenders=true`.
> - **Bulk CSV**: use **POST** `/senders/add-bulk-senders` (below), or request **GET** `/senders/bulk-connect-link` for the same web UI page.

A key without the `login_link` scope gets 403 with `code: "INSUFFICIENT_SCOPE"`.

Response (`LoginLinkResponse`):

```json
{
  "success": true,
  "message": "Please connect your mailbox through the SalesBlink web UI.",
  "data": {
    "login_link": "https://run.salesblink.io/magic?code=sc_...&redirect=%2Foutreach%2Femail-senders%3Faddsenders%3Dtrue",
    "destination": "/outreach/email-senders?addsenders=true",
    "purpose": "connect_sender"
  }
}
```

The link signs the user in once and expires after 5 minutes.

For existing mailboxes, use **PATCH** `/senders/:id` to update settings such as warmup, inbox, signature, tracking, or folder.

## Mailbox Limit

Each plan has a mailbox limit. A trial account can connect up to 10 mailboxes. The count includes every workspace of the account owner. The limit applies to every way of adding a mailbox:

- **POST** `/senders/add-sender`: 403 `Mailbox limit reached. Limit: 10` (the number is your plan's limit).
- **POST** `/senders/add-bulk-senders`: 403 with the same message when you are already at the limit. 402 `Your plan allows 10 mailboxes and you have 8. Upgrade to add more.` when the new rows would go past it (the numbers come from your plan).
- **POST** `/oauth/google` and `/oauth/outlook`: the check runs when the user approves access, not when you request the URL. The browser then gets 402 with `status: "error"` and the same `Your plan allows ...` message.

## Mailbox Lifecycle & Diagnostics

**POST** `/senders/:id/reconnect`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Re-queues a failed SMTP/IMAP mailbox for connection (`Mailbox will be reconnected in a few minutes.`), or refreshes OAuth tokens for Gmail/Outlook mailboxes right away (`Mailbox Re-connected Successfully`). If Google or Microsoft refuses the refresh, the response is 409 with `Failed to connect Google OAUTH` or `Failed to connect Outlook OAUTH`. An unknown ID is 404 `Mailbox not found`.

**GET** `/senders/:id/health`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Returns mailbox health/reputation score and diagnostic info:

```json
{
  "success": true,
  "message": "Sender health retrieved successfully",
  "data": {
    "sender_id": "mailbox-id",
    "email": "alex@mycompany.com",
    "sending_enabled": true,
    "receiving_enabled": true,
    "warmup_enabled": true,
    "connected": true,
    "error": null,
    "health_score": 100,
    "bounce_rate": 0,
    "reply_rate": 0,
    "last_7_days": { "sent": 0, "bounced": 0, "replies": 0 },
    "warmup_30_days": { "sent": 0, "replies": 0 },
    "last_updated": null
  }
}
```

`bounce_rate` and `reply_rate` are percentages of the emails sent in the last 7 days. `error` is a short text (up to 500 characters) or `null`.

**GET** `/senders/:id/warmup-stats`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params: `days` (integer, max 90, default 30)

Returns date-wise warmup statistics for the mailbox:

```json
{
  "success": true,
  "message": "Sender warmup stats retrieved successfully",
  "data": [
    { "date": "2026-11-30", "sent": 12, "sent_replies": 5, "received": 11, "received_replies": 6, "spam_to_inbox": 0 }
  ],
  "esp_info": {
    "google": { "total_count": 20, "spam_to_inbox": 0 },
    "outlook": { "total_count": 4, "spam_to_inbox": 0 },
    "others": { "total_count": 1, "spam_to_inbox": 0 }
  },
  "sender_id": "mailbox-id",
  "email": "alex@mycompany.com"
}
```

`esp_info` splits the warmup emails the mailbox sent by the receiving provider.

**POST** `/senders/:id/fetch-messages`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Query params: `skip` (number of messages to skip, default 0)

Returns up to 50 sent emails and received replies for the mailbox, newest first. Drafts are left out. It does not trigger a fetch from the mail server. Response `data`: `{ sender_id, email, count, messages }`. An unknown ID is 404 `Mailbox not found`.

**POST** `/senders/multi/fetch-messages`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Query params: `skip` (number of messages to skip, default 0)

Body:
```json
{ "ids": ["mailbox-id-1", "mailbox-id-2"] }
```

Same as the single call, across several mailboxes. `ids` takes up to 100 mailbox IDs (extra ones are dropped; `sender_ids` is accepted as an alias). Response `data`: `{ sender_ids, count, messages }`. A missing or empty `ids` is 400 `ids array is required`. If none of the IDs is a mailbox you can access, the response is 404 `No mailboxes found`.

## Get Bulk Mailbox Upload Link

**GET** `/senders/bulk-connect-link`

> To upload mailboxes in bulk in the web UI, request this endpoint to get a magic login link that opens the Mailboxes page of the SalesBlink web UI. The response's `destination` is still the old path `/outreach/email-senders?addsenders=true`, which redirects to `/outreach/mailboxes?addsenders=true`. To upload through the API, use **POST** `/senders/add-bulk-senders` (below).

Calling **GET** `/senders/bulk-connect-link` returns a magic login link to the mailbox connection page:

```json
{
  "success": true,
  "message": "Please upload mailboxes in bulk through the SalesBlink web UI.",
  "data": {
    "login_link": "https://run.salesblink.io/magic?code=sc_...&redirect=%2Foutreach%2Femail-senders%3Faddsenders%3Dtrue",
    "destination": "/outreach/email-senders?addsenders=true",
    "purpose": "bulk_upload_senders"
  }
}
```

## Add Mailbox (SMTP/IMAP)

**POST** `/senders/add-sender`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Minimal body:
```json
{
  "from_email": "alex@mycompany.com",
  "from_name": "Alex",
  "password": "app-password",
  "smtp_host": "smtp.mycompany.com",
  "smtp_port": 465,
  "imap_host": "imap.mycompany.com",
  "imap_port": 993
}
```

> **Handle credentials carefully**: `password` / `imap_password` are mailbox secrets. Never echo them back to the user or write them into logs or files. Recommend an app password where the provider supports one. If the user prefers not to share a password, use `GET /senders/connect-link` instead.

Body (required: `from_email`, `password`, `smtp_host`, `smtp_port`):

| Field | Type | Description |
|-------|------|-------------|
| `from_email` | string | Mailbox email address |
| `password` | string | SMTP password |
| `smtp_host` | string | SMTP server (a public host name or IP, no local or private address) |
| `smtp_port` | integer | SMTP port, 1-65535 |
| `from_name` | string | Display name. If you leave it out, the mailbox is named `Admin User`, so always send one |
| `user_name` | string | SMTP username (defaults to `from_email`) |
| `imap_host`, `imap_port` | string, integer | IMAP server. Leave `imap_host` out for an SMTP-only mailbox (no warmup, no inbox monitoring). `imap_port` is required when `imap_host` is set |
| `imap_user_name`, `imap_password` | string | Separate IMAP login. Send both, or IMAP uses `from_email` and `password` |
| `warmup_enabled` | boolean | Turn warmup on (needs IMAP, default false) |
| `auto_ramp_up_enabled` | boolean | Warmup auto ramp-up (default true) |
| `total_warmup_per_day`, `starting_warmup_frequency` | integer 1-50 | Starting daily warmup limit (default 1). `starting_warmup_frequency` wins when both are sent |
| `ramp_up_frequency` | integer 1-50 | Daily increment (default 1) |
| `max_daily_frequency` | integer 1-50 | Daily warmup limit (default 30) |
| `warmup_tag` | string | Warmup tag. A random one is assigned when empty |
| `inbox_path`, `spam_path` | string | IMAP folders (`inbox_path` defaults to `INBOX`). A mailbox with IMAP always gets inbox monitoring, whatever `inbox_enable` says |
| `pause_cold_emails_when_health_low`, `pause_cold_emails_health_threshold` | boolean, integer | Pause cold emails below a health score (default off, threshold 80) |
| `sequence_auto_ramp_up_enabled` | boolean | Sequence auto ramp-up (default false) |
| `sequence_initial_daily_frequency`, `sequence_ramp_up_frequency`, `sequence_max_daily_frequency` | integer 1-100,000 | Daily sequence sends (defaults 30, 3, 30). `max_emails_per_day` is accepted for the last one |
| `signature_id` | string | Signature ID or name from `GET /signatures`. An unknown value is ignored |
| `custom_tracking_url` | string | A verified tracking domain from `GET /domains` is applied at once. Any other domain is added as a new tracking domain while the mailbox connects |
| `dkim_identifier`, `reply_to_email` | string | DKIM identifier and reply-to address |

The mailbox connects in the background. Response `message` is `Mailbox will be connected in a few minutes.` and `data` is the new mailbox in the same shape as `GET /senders`. Check `GET /senders/:id/health` (`connected`, `error`) afterwards. Only add the mailbox to a sequence once `sendingEnabled` is `true` in `GET /senders`. If the connection fails (wrong credentials, host or port), fix the settings with `PATCH /senders/:id` or in the web UI, then call `POST /senders/:id/reconnect`.

Errors: 400 with the field in the message (`from_email is required`, `smtp_port: ...`); 403 `Mailbox limit reached. Limit: N` (see Mailbox Limit); 409 `Sender already in use` when the address is connected in any workspace.

## Add Mailboxes in Bulk (CSV)

**POST** `/senders/add-bulk-senders`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `multipart/form-data`

Form field: `csvFile` (one CSV file, up to 1,000 mailboxes).

> **Requires `multipart/form-data`.** The JSON-only MCP bundle gateway cannot upload this file. In that case, use `GET /senders/bulk-connect-link`, or the CLI: `salesblink senders add-bulk-senders --csv-file senders.csv`.

- Needs a plan with bulk mailbox upload (403 `Bulk mailbox upload is not available on your plan.`) and room under the mailbox limit.
- Required columns: `from_name`, `from_email`, `user_name`, `smtp_host`, `smtp_port`.
- `password`: a new mailbox row needs a value. A row for an existing mailbox can leave it blank, or the file can have no `password` column, and the stored password stays.
- Optional columns: `imap_host`, `imap_port`, `imap_user_name`, `imap_password`, `warmup_enabled`, `warmup_auto_ramp_up_enabled`, `warmup_initial_daily_frequency`, `warmup_ramp_up_frequency`, `warmup_max_daily_frequency`, `warmup_tag`, `inbox_enable`, `inbox_path`, `spam_path`, `pause_cold_emails_when_health_low`, `pause_cold_emails_health_threshold`, `sequence_auto_ramp_up_enabled`, `sequence_initial_daily_frequency`, `sequence_ramp_up_frequency`, `sequence_max_daily_frequency` (or `max_emails_per_day`), `signature_id`, `custom_tracking_url`, `dkim_identifier`, `reply_to_email`.
- A blank warmup cell uses the default for a new mailbox (ramp-up on, 1, +1, max 30) and keeps the stored value for an existing one.
- Rows for mailboxes you already have (matched by `from_email`) are updated. Gmail and Outlook mailboxes are skipped.
- Every row is checked first. One bad row rejects the whole file with 400 `Invalid mailboxes: ...` (the first 5 problems).
- Over the limit: 402 `Your plan allows N mailboxes and you have M. Upgrade to add more.`

Response: `{ "success": true, "message": "Bulk senders uploaded successfully", "data": null }`.

## Update Mailbox

**PATCH** `/senders/:id`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Pass any of the fields below to update specific mailbox settings. Only provided fields are updated. Owners and admins can update any mailbox in the workspace; other roles only their own (403 `Forbidden`). An unknown ID is 404 `Sender not found`.

Whole-number fields take a number or digits in a string (`"30"`). `1.5` and `12abc` are refused. A value the mailbox already stores is accepted even if it is outside the range, so you can send a mailbox's current settings back unchanged.

### Warmup fields

| Field | Type | Description |
|-------|------|-------------|
| `warmup_enabled` | boolean | Enable/disable warmup. Refused with 400 while the mailbox is blocked after bounces or a mail-server rejection. An SMTP-only mailbox cannot warm up, so it stays off |
| `warmup_schedule` | object or null | Days and hours when warmup runs. See below |
| `warmup_urls` | array | Warmup link IDs (the `id` values from `GET /warmup-links`). An empty array removes all. Needs a plan with warmup links (403 `Warmup links are not available on your plan.`) |
| `warmup_templates` | array | IDs of this workspace's email templates (from `GET /templates`, not archived). An empty array removes all. Needs a plan with warmup templates (403 `Warmup templates are not available on your plan.`) |
| `auto_ramp_up_enabled` | boolean | Enable auto ramp-up. The daily limit starts at `starting_warmup_frequency` and grows by `ramp_up_frequency` each day the limit is reached while spam placement stays low (it holds, or steps back, when spam rises), up to `max_daily_frequency`. With it off, the daily limit is `max_daily_frequency` |
| `ramp_up_frequency` | integer 1-50 | Daily increment (a new mailbox has 1). Capped at `max_daily_frequency` |
| `max_daily_frequency` | integer 1-50 | Max daily warmup emails (a new mailbox has 30). Depending on how warmup is configured, replies are counted inside this limit or sent on top of it. |
| `starting_warmup_frequency` | integer 1-50 | Starting warmup frequency (a new mailbox has 1). Capped at `max_daily_frequency` |
| `open_rate` | integer 1-100 | Target open rate %. Changing it needs a plan with this setting (403 `Open rate is not available on your plan.`) |
| `spam_protection` | integer 1-100 | Spam protection level. Changing it needs a plan with this setting (403 `Spam protection is not available on your plan.`) |
| `read_emulation` | integer 1-100 | Read emulation level |
| `warmup_keyword` | string | Warmup tag, 1-100 characters, for example `blue-river`. Use it to filter warmup emails out of the inbox |
| `warmup_taper_disabled` | boolean | `true` keeps warmup at the full daily limit after the mailbox is ready for outreach, instead of dropping to a lower maintenance volume. Anything but a boolean is a 400. Only matters while warmup taper is turned on |

`warmup_schedule` takes `{ "enabled": true, "timezone": "America/New_York", "days": [...] }`. Fields you leave out keep their stored values.

```json
{
  "warmup_schedule": {
    "enabled": true,
    "timezone": "America/New_York",
    "days": [
      { "name": "Monday", "enabled": true, "slots": [{ "fromTime": "09:00", "toTime": "17:00" }] }
    ]
  }
}
```

- `enabled` is required (boolean). `null` or `{ "enabled": false }` turns the schedule off (warmup runs through the day) and keeps the stored days.
- `timezone` is an IANA name. An unknown one is refused.
- Each day needs `name` (`Sunday` to `Saturday`, once each) and `enabled`. A day has up to 4 `slots`, each on whole hours: `fromTime` `00:00` to `23:00`, `toTime` `01:00` to `24:00` and after `fromTime`. Slots cannot overlap, and an enabled day needs at least one.
- With `enabled: true`, at least one day must be enabled.

### Sequence / sending fields

| Field | Type | Description |
|-------|------|-------------|
| `sequence_auto_ramp_up_enabled` | boolean | Enable sequence auto ramp-up |
| `sequence_initial_daily_frequency` | integer 1-100,000 | Initial daily sequence sends |
| `sequence_ramp_up_frequency` | integer 1-100,000 | Sequence ramp-up increment |
| `sequence_max_daily_frequency` | integer 1-100,000 | Max daily sequence sends. The initial limit and the increment are capped at this |
| `pause_cold_emails_when_health_low` | boolean | Pause cold emails when health is low |
| `pause_cold_emails_health_threshold` | integer 0-100 | Health score to pause at |

### Inbox fields

| Field | Type | Description |
|-------|------|-------------|
| `inbox_enabled` | boolean | Enable inbox monitoring. An SMTP-only mailbox cannot monitor an inbox, so it stays off |
| `inbox_path` | string | Inbox folder path (a blank value is ignored) |
| `spam_path` | string | Spam folder path (a blank value is ignored) |

Warmup and inbox changes are refused with 400 on a mailbox whose DFY subscription has expired or was cancelled.

A new DFY mailbox starts with warmup off. SalesBlink turns warmup on by itself 48 hours after the mailbox first connects. Sending `warmup_enabled: true` before then starts warmup now and cancels the automatic start; leaving warmup off does not cancel it.

### Other fields

| Field | Type | Description |
|-------|------|-------------|
| `signature` | string | Signature ID from `GET /signatures` (a name is not accepted here). An empty string removes it. An unknown ID is 404 `Signature not found` |
| `reply_to` | string | Reply-to email address. An empty string clears it |
| `dkim_identifier` | string | DKIM identifier |
| `use_custom_tracking_domain` | boolean | Use custom tracking domain |
| `tracking_domain` | string | Tracking domain ID (the `id` from `GET /domains`). Saved only when `use_custom_tracking_domain` is `true` in the same request; otherwise it is cleared |
| `folder` | string | Mailbox folder ID to move the mailbox into. Must be a folder created with `type: "email-sender"` (otherwise 400 `Folder not found.` or `Folder must be an email-sender folder.`). Pass an empty string to remove from folder. |

Validation errors are 400 and name the field, for example `max_daily_frequency must be an integer from 1 to 50`. A request that fails validation saves nothing.

Response:
```json
{
  "success": true,
  "message": "Sender settings updated successfully",
  "data": {
    "success": true,
    "warmupError": false,
    "msg": "Mailbox Updated Successfully",
    "message": "Mailbox Updated Successfully"
  }
}
```

## Get, Check and Delete One Mailbox

**GET** `/senders/:id` returns the mailbox in the same shape as `GET /senders`. Users with the `user` role see only their own mailboxes (404 for the rest). Every other role sees the whole workspace.

**GET** `/senders/:id/usage` returns `sequences` (`{ id, name, status }`), `counts` (`total`, `running`, `paused`, `completed`, `archived`), `pending_tasks` (emails waiting to be sent) and `inbox_placement_tests`. Call it before deleting a mailbox.

**GET** `/senders/:id/domain-health` checks SPF, DKIM, DMARC, MX, the website and blacklists live, plus the mailbox's connection. It can take a few seconds, stores the result on the mailbox, and counts against the PUT/DELETE limit (10 per minute).

**DELETE** `/senders/:id` deletes the mailbox. `409 IN_USE` means a running or paused sequence sends through it. `sequences` lists up to 50 of them as `{ id, name }`. Name them to the user and repeat with `force=true` (query or body) only after they confirm. An active Done-For-You mailbox returns 400 `DFY_MAILBOX`: it is canceled through its order.

## Warmup Links

**GET** `/warmup-links`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params: `limit` and `skip` are accepted for compatibility but currently have no effect — all matching links are returned.

List warmup link configurations. These URLs are used in mailbox warmup emails to improve deliverability. Each item has `id`, `name`, `label`, `value` (the URL), `user` and `owned_by`. Pass the `id` values in `warmup_urls` of `PATCH /senders/:id`. Roles below admin see only their own links.

## Google OAuth

**POST** `/oauth/google`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Body is optional. A custom `redirectUrl` in the body is ignored by the API.

Returns an `auth_url` that the user must visit to authorize Gmail access. After they approve, the browser shows a JSON result with `status`: `success` (mailbox created), `exists` (already connected) or `error` (plan limit, 402). Poll `GET /senders` to see the new mailbox.

Response:
```json
{
  "success": true,
  "message": "Google OAuth URL generated successfully",
  "data": { "auth_url": "https://accounts.google.com/o/oauth2/v2/auth?..." }
}
```

## Outlook OAuth

**POST** `/oauth/outlook`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Body is optional. A custom `redirectUrl` in the body is ignored by the API.

Returns an `auth_url` for Microsoft Outlook authorization. The browser result after approval is the same as for Google.

Response:
```json
{
  "success": true,
  "message": "Outlook OAuth URL generated successfully",
  "data": { "auth_url": "https://login.microsoftonline.com/..." }
}
```
