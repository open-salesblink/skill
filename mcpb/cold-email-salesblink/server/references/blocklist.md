# Blocklist / Unsubscribe Management

Manage account-level unsubscribes and blocklisted emails/domains.

The blocklist belongs to the user who owns the API key, inside that key's workspace. Each user has their own entries, and a sequence checks the blocklist of the user who owns it.

## Endpoints

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/unsubscribe` | GET | `unsubscribes.read` | List blocked emails and domains |
| `/unsubscribe` | POST | `unsubscribes.write` | Add emails/domains to the blocklist |
| `/unsubscribe/remove` | POST | `unsubscribes.write` | Remove emails/domains from the blocklist |
| `/unsubscribe/:id` | DELETE | `unsubscribes.write` | Remove a single blocklist entry by ID |
| `/unsubscribe` | DELETE | `unsubscribes.write` | Delete all of your blocklist entries |
| `/unsubscribe/check` | GET | `unsubscribes.read` | Check if an email or domain is on the blocklist |
| `/unsubscribe/remove/preview` | POST | `unsubscribes.read` | Show what `/unsubscribe/remove` would delete, without deleting |
| `/unsubscribe/:id/delete-preview` | GET | `unsubscribes.read` | Show what `DELETE /unsubscribe/:id` would delete, without deleting |

The two preview routes take the same input as the call they preview and answer `{ success, message, data: { dry_run: true, entries: [...] } }`. The MCP connector uses them for its confirmation step.

## List Blocklist

**GET** `/unsubscribe`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params:

| Param | Type | Description |
|-------|------|-------------|
| `limit` | integer | Maximum number of results (default: 50, capped at 100) |
| `skip` | integer | Offset for pagination. It must be a multiple of `limit` (e.g. with `limit=50` use `skip=0`, `50`, `100`, …); non-multiples are rejected with a 400 error |
| `search` | string | Entries that contain this text |
| `type` | string | Filter by entry type: `email` or `domain` |
| `updated_since` | string | Only entries changed at or after this time: ISO 8601 or epoch milliseconds |
| `created_since` | string | Only entries created at or after this time: same formats |

Response: `{ success, message, data, count, skip, limit }`. `count` is the number of entries that match, across all pages. Each item in `data` is `{ id, email, type, created_at, updated_at }`, where `email` holds an address or a bare domain and `type` says which.

With `updated_since` or `created_since`, entries come oldest change first, so you can page through them to sync. Removed entries are not reported.

## Add to Blocklist

**POST** `/unsubscribe`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "emails": ["unwanted@example.com", "competitor.com"]
}
```

| Field | Type | Req | Description |
|-------|------|-----|-------------|
| `emails` | string[] | ✅ | Array of emails or domains to block (max 500 per request). A single `email` string also works |

Response: `{ success, message, data: { added, existing, invalid } }`. The counts say what was stored:

- `added`: new entries.
- `existing`: entries you already had.
- `invalid`: values that are neither an email address nor a domain. They are skipped and do not fail the call.

Entries are stored in a canonical form. A `mailto:` prefix, surrounding quotes and a leading `@` on a domain are tolerated. International addresses and domains are accepted. Blocking an address or domain also covers its other spellings (different case, Unicode or punycode `xn--` domain).

## Remove from Blocklist

**POST** `/unsubscribe/remove`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "emails": ["unwanted@example.com", "competitor.com"]
}
```

| Field | Type | Req | Description |
|-------|------|-----|-------------|
| `emails` | string[] | ✅ | Array of emails or domains to unblock (max 500, each a string of at most 320 characters). A single `email` string also works |

Response: `{ success, message, data: { deleted_count } }`. A value that is not on the blocklist adds nothing to `deleted_count` and is not an error.

> **MCP connector callers** are stricter. They can remove only one entry per request, and only entries added by hand. Any other entry, such as an unsubscribe, a bounce or an entry added with an API key, answers 409 with `code: "BLOCKLIST_ENTRY_PROTECTED"`. The account holder removes those in the SalesBlink app.

## Delete Blocklist Entry by ID

**DELETE** `/unsubscribe/:id`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

`:id` is the entry `id` from `GET /unsubscribe`. Response: `{ success, message, data: { id } }`. An unknown or malformed id answers 404 `Unsubscribe entry not found`. Owner and admin keys can delete any entry in the workspace. Other roles can delete only their own.

## Delete All Blocklist Entries

**DELETE** `/unsubscribe`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

> Only when the user explicitly asks to clear the whole blocklist: tell them the count from `GET /unsubscribe` first. Removed entries can be emailed again. This removes every entry the key's user has in this workspace. It answers `data: { deleted_count }` and is not available through the MCP connector (403).

## Check Blocklist

**GET** `/unsubscribe/check?email=foo@example.com`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params:

| Param | Type | Description |
|-------|------|-------------|
| `email` | string | Email address or domain to check (required; 400 `email is required` without it) |

Response: `{ success, message, data: { exists, entry } }`. `entry` is `{ id, email, type, created_at }`, or `null` when `exists` is `false`.

The check looks for an entry equal to the value you pass. It does not test an address against blocked domains: `foo@example.com` is not reported as blocked because `example.com` is on the list. Pass the domain itself (`example.com`) to check a domain entry. Sequences do apply domain entries when they send.
