# Lists

## Endpoints

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/lists` | GET | `lists.read` | Retrieve all lists (see query params below) |
| `/lists/:id` | GET | `lists.read` | Get a specific list by UUID. Returns a single object `{ ... }` |
| `/lists/:id/leads` | GET | `lists.read` | Get leads in a list (filters and response are in contacts.md) |
| `/lists` | POST | `lists.write` | Create a new list |
| `/lists/:id` | PATCH | `lists.write` | Update a list |
| `/lists/:id/archive` | PUT | `lists.write` | Archive or unarchive a list |

## List All Lists

**GET** `/lists`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params:

| Param | Type | Description |
|-------|------|-------------|
| `limit` | integer | Lists per page (default and max 100) |
| `skip` | integer | A **page number**, not an offset: the server skips `skip` x `limit` lists, so `limit=100&skip=1` is the second page of 100 |
| `search` | string | Filter by list name |
| `folder` | string | Only lists in this general folder (UUID) |
| `starred` | boolean | `true` for starred lists only. Send it only as `true`: any value counts as true |
| `archived` | boolean | `true` for archived lists only. Send it only as `true`: any value counts as true. Without it, archived lists are left out |
| `sortBy` | string | `name`, `last_modified` (default, newest first) or `contacts_count` |
| `sortType` | string | `ASC` or `DESC` (used with `sortBy`) |
| `owned_by` | string | Only lists owned by this user ID. Owner and admin keys only; other roles always see their own lists |

Each list in the response also carries `activeSequences`: the sequences that use it (paused ones included).

## Get List by ID

**GET** `/lists/:id` (UUID)

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

> **Note:** The API returns a single list object `{ ... }` for this endpoint, inside `data`: `{ success, message, data: { id, name, contacts_count, archived_contacts, valid_contacts, invalid_contacts, risky_contacts, verification_required, last_modified, sequences, owned_by, fields, verification_status } }`. An unknown list answers 404 `List not found`.

`verify_at_send` is `true` when leads are verified right before their first email is sent; `verification_status` is `running` for such a list until sending is under way, and that is normal. `verification_status` is one of `not_required` (the list has no verification), `running`, `paused` (leads are waiting and the workspace is out of verification credits), `done` or `no_leads`.

> **List responses include `fields`**: an array of the list's columns (from its Complete View) in snake_case, e.g. `["first_name", "last_name", "email", "lead_score"]`. This applies to `GET /lists`, `GET /lists/:id`, and `POST /lists` responses. A new list starts with `email`, `first_name`, `last_name`, `phone` and `company_name`.

## Get Leads

**GET** `/lists/:id/leads?limit=100&skip=0`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params: `limit` (max 100), `skip` (a multiple of `limit`). The leads endpoint also takes `search`, `archived`, `starred`, `sequence` and `status` filters. See contacts.md for those and for the response.

> **Note:** `data.total` in the response is the number of leads that match the filters across all pages, not the size of the current page.

## Create List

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

Required fields marked with ✅:

| Field | Type | Req | Description |
|-------|------|-----|-------------|
| `name` | string | ✅ | List name |
| `folder` | string | | General folder ID (UUID). Must be a folder created without a `type` (a folder of type `email-sender` is refused with 400). |
| `starred` | boolean | | Star the list (default: false) |
| `verification` | boolean | | Enable email verification ⚠️ **IRREVERSIBLE** |
| `archive_invalid` | boolean | | Auto-archive invalid emails ⚠️ **IRREVERSIBLE** |
| `archive_risky` | boolean | | Auto-archive risky emails ⚠️ **IRREVERSIBLE** |
| `verify_at_send` | boolean | | Verify each lead right before its first email instead of at import. Needs `verification: true`; set at creation only (a PATCH with it answers 400) |
| `source` | string | | Where the list's leads come from: `csv_upload`, `crm_import`, `lead_database`, `form_signup`, `existing_customer` or `event_attendee` |
| `source_reference` | string | | Names the file, CRM, lead database export, form or event (max 500 characters) |

An API key can leave `source` and `source_reference` out. Calls through the MCP connector must send both, or they get a 400.

A field that is not the right type answers 400 (`name is required and must be a string`, `starred must be a boolean`, and so on).

## Update List

**PATCH** `/lists/:id` (UUID)

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "name": "Q2 Prospects Restructured",
  "folder": "folder_uuid",
  "starred": true,
  "archive_invalid": true
}
```

| Field | Type | Description |
|-------|------|-------------|
| `name` | string | New name |
| `folder` | string | Move list to a general folder (a folder created without a `type`, not a folder of type `email-sender`) |
| `starred` | boolean | Star or unstar |
| `duplicate_removal` | boolean | Remove duplicates from this list |
| `duplicate_removal_other_list` | boolean | Remove contacts in other lists |
| `duplicate_removal_team_list` | boolean | Remove contacts in team members' lists |
| `verification` | boolean | Enable verification ⚠️ **IRREVERSIBLE** |
| `archive_invalid` | boolean | Archive invalid emails ⚠️ **IRREVERSIBLE** |
| `archive_risky` | boolean | Archive risky emails ⚠️ **IRREVERSIBLE** |

> Use `PUT /lists/:id/archive` for archiving, not this endpoint. An `archived` value in the body is ignored.

Turning `verification` on also flags every lead already in the list for verification. Sending `false` for a setting that is already on answers 400 (`verification cannot be turned off once enabled`). Response: `{ success, message }`. An unknown list answers 404 `List not found`, and a list owned by another member answers 403 `Forbidden` (owner and admin keys reach every list).

## Archive List

**PUT** `/lists/:id/archive`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{ "archived": true }
```

Set `"archived": false` to unarchive. `archived` defaults to `true` when the body leaves it out. Response: `{ success, message }` with `List archived` or `List unarchived`.

A list that a sequence uses (any status, archived sequences included) is not archived at once. The call answers 409 and lists the sequences:

```json
{
  "success": false,
  "code": "IN_USE",
  "message": "This list is used in 1 sequence: \"Q1 outreach\". If you archive it, those steps stop working until you choose another one.",
  "sequences": [{ "id": "sequence-uuid", "name": "Q1 outreach" }]
}
```

Show this to the user. If they confirm, repeat the call with `"force": true` in the body (or `?force=true`):

```json
{ "archived": true, "force": true }
```

Unarchiving never asks. `sequences` holds up to 50 entries.
