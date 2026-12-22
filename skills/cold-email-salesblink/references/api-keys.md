# API Key Management

## Endpoints

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/keys` | GET | `keys.read` | List all API keys for the workspace |
| `/keys/create-link` | GET | `login_link` | Get a magic login link to the API keys page in the SalesBlink web UI |
| `/keys/:id/refresh-link` | GET | `login_link` | Get a magic login link to the API keys page to replace a key |
| `/keys/:id` | DELETE | `keys.write` | Delete an API key |

## Key Scopes

Every route in this API needs one scope, and each reference file lists it in the `Scope` column of its endpoint table. A key's scope list decides which routes it can call.

- `*` grants every route. Keys created in the dashboard get `*`.
- A key with no scope list (created before scopes existed) is treated as `*`, so it keeps working.
- `<resource>.write` also grants `<resource>.read`. For example, `lists.write` can call the routes that need `lists.read`.
- `login_link` covers every route that returns a magic sign-in link: `/login-link`, `/keys/create-link`, `/keys/:id/refresh-link`, `/billing/*-link`, `/dfy/*-link` and `/senders/connect-link` (and `bulk-connect-link`). `GET /senders` adds its connect link only for keys with this scope. A link opens a full web session, so a narrow key never gets one unless it has this scope.
- Webhooks: creating a webhook, re-enabling it, or changing where or what it sends needs `leads.read` (or `leads.write`) as well as `webhooks.write`, because a webhook sends lead data to an outside URL. For monitoring only, `webhooks.read` is enough. See the webhooks reference.
- A key without the scope a route needs gets `403`:

```json
{
  "success": false,
  "message": "This API key does not have the \"lists.write\" scope.",
  "code": "INSUFFICIENT_SCOPE",
  "required_scope": "lists.write"
}
```

| Scope | Grants |
|-------|--------|
| `workspaces.read` | Read the account, its workspaces and users (`GET /account/verify` too) |
| `workspaces.write` | Create and update workspaces |
| `users.write` | Invite, update and remove users, and cancel invites |
| `usage.read` | Read the plan's limits, usage and credits (`GET /account/usage`) |
| `lists.read` / `lists.write` | Read lists and their leads / create, update and archive lists |
| `leads.read` / `leads.write` | Read leads by ID or email, and lead activity / add, update, move, archive, remove and unsubscribe leads, one at a time or in bulk |
| `templates.read` / `templates.write` | Read templates / create, update and archive templates |
| `sequences.read` / `sequences.write` | Read sequences, their leads, messages, stats and exports / create, update, clone, archive, start and pause sequences |
| `inbox.read` / `inbox.write` | Read inbox messages, threads and reply tags / reply, forward, cancel scheduled replies, update conversations and manage reply tags |
| `tasks.read` / `tasks.write` | Read manual tasks and emails waiting for approval / complete tasks and approve emails |
| `senders.read` / `senders.write` | Read mailboxes, their health, warmup stats, usage, domain health, signatures and warmup links / add, update, reconnect and delete mailboxes, fetch their messages, and create, edit and delete signatures |
| `activity.read` | Read sent, open, click and reply activity, reports and analytics |
| `folders.read` / `folders.write` | Read folders / create, rename and delete folders |
| `inbox_placement.read` / `inbox_placement.write` | Read inbox placement tests / create, pause and delete them |
| `domains.read` | Read and search custom domains |
| `unsubscribes.read` / `unsubscribes.write` | Read and check the unsubscribe list / add to and remove from it |
| `keys.read` / `keys.write` | List API keys (masked) / delete API keys |
| `dfy.read` | Read Done-For-You orders |
| `webhooks.read` / `webhooks.write` | Read outbound webhooks, their event catalog and delivery logs (delivery payloads also need `leads.read`) / create, update, delete and test outbound webhooks, rotate their secrets and resend deliveries. Creating a webhook, re-enabling it, or changing where or what it sends also needs `leads.read` |
| `login_link` | Get magic sign-in links (login, API keys, billing, mailbox connect, DFY orders) |

The scopes of a key can't be changed through this API.

To see what a key can do, call `GET /keys` (needs `keys.read`). Each key in the response has a `scope` array, and keys created before scopes existed have no `scope` field. `GET /account/verify` does not return scopes: its `api_key` object has only the key's `name`.

## Get API Keys

**GET** `/keys`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Returns every API key in the workspace, including revoked ones (`active: false`). The key value is masked. The full key is shown only once, when it is created in the dashboard.

Response:
```json
{
  "success": true,
  "message": "API keys retrieved successfully",
  "data": [
    {
      "_id": "6740f0c2a1b2c3d4e5f60718",
      "id": "0c9d7a14-52f1-4d0b-8a3e-6b1f2c3d4e5f",
      "name": "Claude agent",
      "key": "key.****.9f3",
      "scope": ["*"],
      "active": true,
      "date_created": "2026-11-20T09:00:00.000Z",
      "first_used_at": "2026-11-20T09:05:00.000Z",
      "account_id": "3f6c1a52-8d1e-4b0a-9c55-2d7f0e8a1b44",
      "user_id": "b7e2c9a0-1d34-4f5a-8b6c-9d0e1f2a3b4c",
      "owned_by": "owner@company.com"
    }
  ]
}
```

`first_used_at` is missing until the key makes its first call. `owned_by` is the email of the key's user.

## Get API Key Creation Link

**GET** `/keys/create-link`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

> **Important**: Creating an API key through this API gateway is no longer supported. **GET** `/keys/create-link` returns a magic login link to the API keys page in the SalesBlink web UI (`/account/integration/api`). The link works once and expires after 5 minutes.

```json
{
  "success": true,
  "message": "Please manage API keys through the SalesBlink web UI.",
  "data": {
    "login_link": "https://run.salesblink.io/magic?code=sc_...&redirect=%2Faccount%2Fintegration%2Fapi",
    "destination": "/account/integration/api",
    "purpose": "manage_api_keys"
  }
}
```

## Get API Key Refresh Link

**GET** `/keys/:id/refresh-link`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

> **Important**: Refreshing an API key through this API gateway is no longer supported. **GET** `/keys/:id/refresh-link` returns the same kind of link to the API keys page. It does not check `:id`. The page has no one-click refresh: create a new key, update your integration, then revoke or delete the old key.

```json
{
  "success": true,
  "message": "Please refresh API keys through the SalesBlink web UI.",
  "data": {
    "login_link": "https://run.salesblink.io/magic?code=sc_...&redirect=%2Faccount%2Fintegration%2Fapi",
    "destination": "/account/integration/api",
    "purpose": "manage_api_keys"
  }
}
```

## Delete API Key

**DELETE** `/keys/:id`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Deletes the specified API key. It returns `200` with `API key deleted` even when `:id` matches no key in the workspace. A deleted key stops working.

> [!IMPORTANT]
> - You cannot delete the API key you are currently using. The call returns `400`: `You cannot delete the API key you are currently using. At least one key is required. Refresh it instead.`
> - At least one active API key must remain. If only one is left, the call returns `400`: `At least one API key is required. You can refresh this key instead.` To replace your only key, create a new one first (see `/keys/create-link`), then delete the old one with the new key.
