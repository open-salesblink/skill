# Account Config — Domains & Signatures

## Endpoints

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/account/verify` | GET | `workspaces.read` | Verify API key and return account info |
| `/domains` | GET | `domains.read` | List custom tracking domains (both verified and unverified with DNS setup instructions) |
| `/signatures` | GET | `senders.read` | List email signatures |
| `/signatures` | POST | `senders.write` | Create a signature |
| `/signatures/:id` | PATCH | `senders.write` | Change a signature's name, HTML or default flag |
| `/signatures/:id` | DELETE | `senders.write` | Delete a signature |
| `/account/usage` | GET | `usage.read` | Plan limits, usage and credits |

## Verify Account

**GET** `/account/verify`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Returns account info and confirms the API key is valid:

```json
{
  "success": true,
  "message": "API key and account verified successfully",
  "data": {
    "user": { "id": "...", "name": "Alex Rivera", "email": "alex@mycompany.com" },
    "account": { "id": "...", "name": "Acme Outreach", "plan": "...", "owner_email": "alex@mycompany.com" },
    "api_key": { "name": "My key" },
    "workspace": "...",
    "permission": "owner"
  }
}
```

`workspace` is the ID of the workspace the key belongs to. `permission` is the key user's role in it. `api_key` is `null` when the request is not made with an API key.

## Domains

**GET** `/domains`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query Parameters:
- `owned_by` (optional string): Filter by the owner's user ID, not email (owners and admins only). Also accepts `ownedby`, `userID`, `uid`, or `user`. Other roles always get only their own domains.

List custom tracking domains for the account. Both verified and unverified domains are returned. `type` is `click-tracker`, `meet-link` or `white-label`.

### Verification Status & Tag
- **Verified domains**: have `verified: true`, `status: "verified"`, `tag: "verified"`, and `instructions: null`.
- **Unverified domains**: have `verified: false`, `status: "not verified"`, `tag: "not verified"`, and include DNS setup `instructions` (`record_type`, `host`, `value`, `message`) to guide DNS configuration.

### DNS Instructions Details
- **Root/Apex domains** (e.g. `example.com`): require an `A` record with Host `@` pointing to `178.105.15.117`.
- **Subdomains** (e.g. `track.example.com`): require a `CNAME` record with Host (e.g. `track`) pointing to `cname.salesblink.io` (for click-tracker), `meet.salesblink.io` (for meet-link), or `run.salesblink.io` (for white-label).

### Response Example

```json
{
  "success": true,
  "message": "Custom domains retrieved successfully",
  "data": [
    {
      "id": "64f1a2b3c4d5e6f7a8b9c0d1",
      "_id": "64f1a2b3c4d5e6f7a8b9c0d1",
      "domain": "track.mycompany.com",
      "type": "click-tracker",
      "verified": false,
      "status": "not verified",
      "tag": "not verified",
      "instructions": {
        "record_type": "CNAME",
        "host": "track",
        "value": "cname.salesblink.io",
        "message": "Add a CNAME record for \"track.mycompany.com\" with Host \"track\" pointing to \"cname.salesblink.io\". Note: It can take up to 24 hours for DNS changes to propagate."
      },
      "uid": "user_123",
      "owned_by": "alex@mycompany.com",
      "created_at": "2026-11-10T09:12:44.000Z",
      "last_updated": "2026-11-10T09:12:44.000Z"
    },
    {
      "id": "64f1a2b3c4d5e6f7a8b9c0d2",
      "_id": "64f1a2b3c4d5e6f7a8b9c0d2",
      "domain": "clicks.mycompany.com",
      "type": "click-tracker",
      "verified": true,
      "status": "verified",
      "tag": "verified",
      "instructions": null,
      "uid": "user_123",
      "owned_by": "alex@mycompany.com",
      "created_at": "2026-10-02T14:03:10.000Z",
      "last_updated": "2026-10-02T14:21:55.000Z"
    }
  ]
}
```

## Signatures

**GET** `/signatures`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

List email signatures. Each item has `id`, `name`, `user`, `owned_by` (the owner's email), `content` (the HTML) and `default`. Roles below admin see only their own signatures.

> Use the signature ID, or its name, as `signature_id` in `POST /senders/add-sender` and in the CSV upload. `PATCH /senders/:id` takes the ID only, in `signature`.

Note: For GET domains, GET signatures, and GET warmup-links, owners and admins can use `owned_by`, `ownedby`, `userID`, `uid`, or `user` to filter by user. The value is the user ID, not the email.

### Create, Update and Delete Signatures

**POST** `/signatures` with `{ "name": "Main", "content": "<p>Alex</p>" }` returns `201` with the signature in `data`. The key's user owns it.

**PATCH** `/signatures/:id` takes `name`, `content` and `default` (`true` makes it the default signature). Send at least one.

**DELETE** `/signatures/:id` deletes it.

- `name` is up to 200 characters and `content` up to 100 KB. Scripts and unsafe markup are removed from the HTML.
- Roles other than owner and admin can change only their own signatures.
- Errors: 400 `VALIDATION_FAILED`, 404 when the signature is not found.

## Account Usage

**GET** `/account/usage`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Returns the plan, its limits, how much is used and the remaining credits: `plan`, `expired`, `mailboxes`, `warmup_mailboxes`, `users`, `contacts`, `emails_per_month`, `email_verifications`, `email_searches`, `workspaces`, `inbox_placement_tests` and `extra_credits`. It works on an expired plan too and returns no billing or card data.

`contacts.used` is counted only on the Trial plan. On other plans it is always 0, so add up `contacts_count` from `GET /lists` instead.
