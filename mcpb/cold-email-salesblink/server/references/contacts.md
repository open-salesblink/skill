# Contacts & Leads

## Endpoints

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/lists/:id/leads` | GET | `lists.read` | Get leads in a list (paginated, supports `sequence` + `status` filters) |
| `/contacts` | POST | `leads.write` | Add up to 500 leads to a list |
| `/contacts/remove` | POST | `leads.write` | Remove one lead, or up to 500, from a list by email |
| `/contacts/archive` | PUT | `leads.write` | Archive or unarchive up to 500 leads by ID |
| `/leads?email=` | GET | `leads.read` | Find a lead by email across every list you can see |
| `/leads/:id` | GET | `leads.read` | Get one lead with its list and its status in each sequence |
| `/leads/:id` | PATCH | `leads.write` | Update lead fields |
| `/leads/:id/move` | PUT | `leads.write` | Move a lead to a different list |
| `/contacts/:id/archive` | PUT | `leads.write` | Archive or unarchive a lead |
| `/leads/activity` | GET | `leads.read` | Get activity history for a lead by email query parameter |
| `/leads/:id/activity` | GET | `leads.read` | Get activity history for a lead by ID |
| `/leads/:id/unsubscribe` | POST | `leads.write` | Globally unsubscribe a lead from all sequences |

Every `:id` above is the lead's `id` (a UUID), as returned by `GET /lists/:id/leads`. A lead that belongs to another workspace answers 404, the same as a missing one.

## Email addresses

Every entry point checks addresses with the same rule: this API, CSV import, the dashboard and the integrations. The address is stored in one canonical form, so `JOSÉ@Example.com` and `josé@example.com` are the same lead.

- The part before `@` is lowercased and Unicode-normalised. The domain is stored in its Unicode form (`müller.de`, not `xn--mller-kva.de`).
- International addresses such as `josé@müller.de` are valid.
- These are rejected: spaces, quoted names (`"john"@x.com`), display names (`John <john@x.com>`), hidden characters, emoji or symbols, a dot at the start or end of the name or two dots in a row, and names that mix Latin letters with look-alike Cyrillic or Greek letters.
- Sending to a name with non-ASCII characters needs a mailbox whose provider supports international addresses. Otherwise the step fails with "This mailbox's provider can't send to international addresses."

## Find a Lead

**GET** `/leads?email=lead@example.com` (URL-encode the address)

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params: `email` (required, otherwise 400), `limit` (default and max 100), `skip`

Response: `{ success, message, data: [...], total }`. The same person in several lists returns one entry per list. `data` is empty when nothing matches.

**GET** `/leads/:id` returns one lead in `data`, or 404 `Lead not found`.

Each lead has its fields, `list` (`{ id, name }`) and `sequences` (its status in each sequence). Owner and admin keys find any lead in the workspace; every other role only the leads it owns.

## Get Lead Activity by ID

**GET** `/leads/:id/activity`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params: `sequence_id`, `from`, `to` (Unix ms), `limit` (default 100, max 500), `skip`

Response: `{ success, data: [...], lead, count, skip, limit }`. Newest events come first. Each event has `id`, `time`, `type`, `message`, `sequence_id`, `sequence_name`, `sender` (the mailbox used), `email`, `node`, `link` and `body`. `lead` is `{ id, email, first_name, last_name, company_name }`. An unknown lead answers 404 `Lead not found`.

## Get Lead Activity by Email

**GET** `/leads/activity?email=lead@example.com`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params: `email` (required; without it the call answers 404 `Lead not found`), `sequence_id`, `from`, `to` (Unix ms), `limit` (default 100, max 500), `skip`

> Use this endpoint when you have the lead's email address but not the internal lead ID. Response shape is the same as `/leads/:id/activity`.

## Globally Unsubscribe Lead

**POST** `/leads/:id/unsubscribe`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json` (only when you send a body)

Adds the lead's email to the blocklist (see blocklist.md) and cancels its pending steps in every sequence.

Optional body:
```json
{ "domain": true }
```

With `"domain": true` the lead's whole business domain is blocked instead of the single address. A free or disposable domain (such as gmail.com) is refused with 400: "Free and disposable email domains can't be blocked. Block the email instead." A `domain` value that is not a boolean is a 400 `domain must be true or false.`

Response: `{ success, message, data: { lead_id, email } }`.

## Get Leads

**GET** `/lists/:id/leads?limit=100&skip=0`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params: `limit` (default and max 100), `skip` (an offset that must be a multiple of `limit`, otherwise 400), `search` (matches the email address), `archived` (default: active leads only; `true` for archived only, `all` for both), `starred` (`true` for starred leads only), `sort` (`asc`/`desc`), `sequence`, `status`, `updated_since`, `created_since` (ISO 8601 or epoch milliseconds, otherwise 400). A removed lead is not reported by `updated_since`.

Response: `{ success, message, data: { contacts: [...], total } }`. `total` counts every lead that matches the filters, across all pages. Each lead has an `id`, an `email` and one key per list field.

> `sort` is accepted, but it does not reorder results today. Leads always come back in the order they were added.

The `status` filter (`not_contacted`, `contacted`, `opened`, `clicked`, `replied`, `bounced`, `unsubscribed`) works with or without `sequence`. Without it, the status matches across all sequences (e.g. `replied` = replied in any sequence); `not_contacted` matches leads with no activity in any sequence. Without `sequence`, omit `status` (or use `all`) to return the full list. With `sequence` and no `status`, only leads that have stats in that sequence come back, so add `status=all` for the whole list.

## Add Contacts

**POST** `/contacts`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "list_id": "a1b2c3d4-e5f6-7890-abcd-abcdef123456",
  "contacts": [
    {
      "email": "john@example.com",
      "first_name": "John",
      "last_name": "Doe",
      "phone": "+1234567890",
      "company_name": "Acme Inc",
      "job_title": "VP Sales",
      "custom_field": "any value"
    }
  ],
  "remove_duplicates": true,
  "source": "crm_import",
  "source_reference": "HubSpot list 4512"
}
```

| Field | Type | Req | Description |
|-------|------|-----|-------------|
| `list_id` | string | ✅ | List UUID to add leads to |
| `contacts` | object[] | ✅ | Array of lead objects (**max 500 per request**) |
| `remove_duplicates` | boolean | | Remove duplicate emails after insert |
| `source` | string | | Where the leads came from: `csv_upload`, `crm_import`, `lead_database` (an export from a lead database), `form_signup`, `existing_customer` or `event_attendee` |
| `source_reference` | string | | Names the file, CRM, lead database export, form or event (max 500 characters) |

`source` and `source_reference` are stored on new leads. An API key can leave both out, and a pair with an invalid value is ignored. Calls through the MCP connector must send both, or they get a 400. A lead that already exists keeps its original source.

Each contact object:

| Field | Type | Req | Description |
|-------|------|-----|-------------|
| `email` | string | ✅ | Lead's email address |
| `first_name` | string | | First name |
| `last_name` | string | | Last name |
| `phone` | string | | Phone number |
| `company_name` | string | | Company name |
| `job_title` | string | | Job title |
| `starred` | boolean | | Mark/unmark the contact as starred. This is a contact setting, not a data field/column. |
| _(any key)_ | string | | Custom fields are supported |

> **Field naming**: All field names **must be snake_case** (`first_name`, `last_name`, `email`, `company_name`, `lead_score`). Requests with non-snake_case field names are rejected with a 400 error. New custom fields are automatically added to the list's columns. The `starred` boolean is a contact setting and is NOT added as a list column. Use `PUT /contacts/:id/archive` to archive/unarchive contacts.

What the call does:

- **Response**: `{ "success": true }`. It carries no counts.
- **One lead per email**: a list holds one lead per email address. An email that is already in the list updates that lead (only non-empty values are written, and `starred` and verification state stay as they were). Repeated emails inside one request merge into one lead: the first row wins and later rows fill blanks.
- **Rows without a valid email are skipped** with no error (see Email addresses). If no row is valid, the call answers 400 `No valid contacts found.`
- **Other errors**: 404 `List not found`; 403 `Unauthorized` for a list owned by another member (owner and admin keys reach every list); 400 `Contacts cannot exceed 500.`; 400 for a non-snake_case field name or a non-boolean `starred`; 400 `Invalid value for "<field>": must be text, not a list or an object.` when a standard field holds a list or an object; 500 `Could not add the leads. Please try again.` when the save fails (retrying is safe: leads already stored keep the same id, so there are no duplicates).
- **Google Sheet lists**: a list linked to a Google Sheet answers 400. Add the leads in the sheet instead.
- **Sequences**: leads added to a list that a running Evergreen sequence uses are scheduled into it automatically, in the background, shortly after the call returns. Paused, draft, archived and one-time sequences take no new leads. If the list has duplicate removal on, scheduling waits for that pass.

## Remove Contact

**POST** `/contacts/remove`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "list_id": "a1b2c3d4-e5f6-7890-abcd-abcdef123456",
  "email": "john@example.com"
}
```

| Field | Type | Req | Description |
|-------|------|-----|-------------|
| `list_id` | string | ✅ | List UUID |
| `email` | string | | Email address of one lead to remove (differences in case or Unicode form still find the lead) |
| `emails` | string[] | | 1 to 500 addresses to remove in one call. Send either `email` or `emails`, not both |

This deletes the lead and its pending steps. To keep the lead and only stop it, use `PUT /contacts/:id/archive`. Response: `{ "success": true }`. A missing list or lead answers 404 (`List not found`, `Contact not found`).

The `emails` form also returns `data: { removed, not_found }`: how many leads were deleted, and the addresses that were not in the list.

## Update Lead

**PATCH** `/leads/:id` (UUID)

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "first_name": "Updated",
  "last_name": "Name",
  "job_title": "CTO",
  "starred": true
}
```

Any standard or custom contact fields can be updated. All field names **must be snake_case**; requests with non-snake_case field names are rejected with a 400 error. These system fields are **ignored** if you send them (no error), so they cannot be modified: `_id`, `id`, `list_id`, `account_id`, `user_id`, `accuracy`, `provider`, `custom_fields`, `removed_sequences`, `verification_required`, `archive_invalid_contacts`, `archive_risky_contacts`, `processing`, `completed`, `completedAt`, `last_modified`, `created_date`, `verification_blocked`, `didOpen`, `didClick`, `didReply`, `contactStats`, `retryCount`, `esg_name`, `archived`, `deleted`, `processing_started_at`, `verify_unavailable_since`, `verify_retry_after`, `avatar_url`, `owned_by`, `date_created`, `import_source`. If nothing else is left in the body, the call answers 400 `No valid fields provided for update`.

Use the dedicated `starred` boolean property to mark/unmark the lead as starred; `starred` is a contact setting and is NOT added as a list column. Use `PUT /contacts/:id/archive` to archive/unarchive contacts.

Unlike `POST /contacts`, this call does not add a new custom field to the list's columns.

If you update `email`, it must pass the email rule (see Email addresses) and is stored in its canonical form. An invalid address answers 400 `email must be a valid email address string`. An address that another lead in the same list already has answers 409 `Another lead in this list already has this email`.

Response: `{ success, message, data }`, where `data` echoes the fields you changed. An unknown lead answers 404 `Lead not found`.

## Move Lead

**PUT** `/leads/:id/move` (UUID)

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{ "list_id": "destination_list_uuid" }
```

| Field | Type | Req | Description |
|-------|------|-----|-------------|
| `list_id` | string | ✅ | Destination list UUID |

Response: `{ success, message }` with `Lead moved successfully`. The move works like the sequence "move to list" step:

- A destination list with verification on flags the lead for verification. A lead that is already verified keeps its score and is not charged again.
- The destination list's duplicate removal runs again.
- The lead is scheduled into the running Evergreen sequences that use the destination list. If the destination list has duplicate removal or verification on, scheduling waits for those.

Errors: 400 `list_id is required (destination list UUID)`; 400 `Lead is already in this list`; 404 `Lead not found`; 404 `Destination list not found`; 409 `The destination list already has a lead with this email`. On a 409 nothing moves and no counts change.

## Archive Contact

**PUT** `/contacts/:id/archive`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{ "archived": true }
```

`archived` defaults to `true`. Archiving also deletes the lead's pending steps. Response: `{ success, message }` with `Contact archived` or `Contact unarchived`. An unknown lead answers 404 `Contact not found`.

> **The `:id` is the lead's `id` (UUID)**, the same as every other lead endpoint. The MongoDB `_id` does not work here and answers 404.

## Archive Contacts in Bulk

**PUT** `/contacts/archive`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{ "ids": ["lead-uuid-1", "lead-uuid-2"], "archived": true }
```

Takes 1 to 500 lead IDs. `archived` defaults to `true`; send `false` to unarchive. Archiving deletes the leads' pending steps. Response: `{ success, message, data: { archived, not_found } }`, where `archived` is the number of leads changed. IDs you can't change are listed in `not_found`.
