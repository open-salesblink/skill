# Organization — Users & Workspaces

## Users

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/users` | GET | `workspaces.read` | List the users in the workspace |
| `/users` | POST | `users.write` | Invite a user |
| `/users/:id` | PATCH | `users.write` | Update a user's name or role |
| `/users/:id` | DELETE | `users.write` | Remove a member from the workspace |
| `/invites` | GET | `workspaces.read` | List invites that are not accepted yet |
| `/invites/:id` | DELETE | `users.write` | Cancel a pending invite |

### Roles

| Role | Access |
|------|--------|
| `owner` | Full access, including billing and deleting the workspace. Can't be invited or assigned. |
| `admin` | Manages the workspace: users, billing, mailboxes and every sequence. |
| `developer` | Sees everyone's sequences and lists in the dashboard. Can use integrations and view API keys. |
| `user` | Works on their own mailboxes, lists and sequences. No workspace settings. |
| `client` | For agency clients. Sees the outreach, but not settings or integrations. |

Through the API, owners and admins see every user's records on most endpoints (lists, sequences, folders and so on). Every other role sees only its own. `GET /account/verify` returns your role in the key's workspace as `permission`.

### List Users

**GET** `/users`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Returns every user in the workspace, for any role. `limit` and `skip` are ignored. Each item has `id`, `name`, `email` and `account`, plus an internal `_id`. `account` lists the user's workspace memberships (`id`, `permission`, ...). The entry whose `id` is your workspace holds that user's role in `permission`.

### Create User

**POST** `/users`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "email": "newmember@company.com",
  "role": "user"
}
```

| Field | Type | Req | Description |
|-------|------|-----|-------------|
| `email` | string | ✅ | Email address of the new user. Must be a valid address. |
| `role` | string | | `"client"`, `"user"`, `"admin"`, or `"developer"`. Default: `"user"`. `"owner"` can't be assigned. |
| `url` | string | | Only an `exp://` app link is used. Any other value is ignored and the invite email links to the SalesBlink sign-up page. |

This sends an invitation email. The person becomes a user once they sign up from that link. Inviting an address that already has a pending invite resends the email and returns the existing invite.

Response (`200`):
```json
{
  "success": true,
  "message": "Invite sent",
  "data": [
    {
      "id": "aB3dE5fG7hJ9kL1m",
      "email": "newmember@company.com",
      "role": "user",
      "date_sent": "2026-12-01T10:00:00.000Z"
    }
  ]
}
```

Errors:

| Status | Message |
|--------|---------|
| 400 | `email is required and must be a string` |
| 400 | `email must be a valid email address` |
| 400 | `role must be one of: client, user, admin, developer` |
| 403 | `Only owners and admins can add users` |
| 403 | `User limit reached. Limit: N` (every user seat on the plan is taken) |
| 500 | `User already exists.` |
| 500 | `10 invites are pending already, delete a pending invite to add another one.` |
| 500 | `User limit reached. Limit: N` (users and pending invites together fill the plan) |

### Update User

**PATCH** `/users/:id` (UUID)

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{
  "name": "Updated Name",
  "role": "admin"
}
```

| Field | Type | Description |
|-------|------|-------------|
| `name` | string | New display name. Trimmed, can't be blank. |
| `role` | string | One of: `client`, `user`, `admin`, `developer` |

> Send `name` and `role` in separate requests. When both are in one request, only the role is saved, although the response echoes the name.

Who can change what:
- Only owners and admins can edit another user. Anyone can edit their own name.
- Nobody changes their own role, and `owner` can't be assigned.
- An admin can't downgrade another admin, and only an owner can edit an owner.
- The email address can't be changed here. A different `email` in the body returns `400`.

A refused change returns the message `You do not have permission to perform this action. Please contact the account owner`. The status is `403` when a user without the `owner` or `admin` role edits someone else, and `500` for the role rules above. The user must belong to the key's workspace, or the call fails with `500` and `Profile does not exist`.

Response (`200`). `data` echoes what was saved: `name`, and `role` only when the role changed. It does not include `id` or `email`.
```json
{
  "success": true,
  "message": "User updated successfully",
  "data": { "name": "Updated Name", "role": "admin" }
}
```

### Remove User

**DELETE** `/users/:id`

Only owners and admins can do this. Nobody can remove themselves or the workspace owner, and an admin can't remove another admin.

> **This deletes data.** The member's mailboxes in this workspace are deleted and their API keys for it stop working at once. Tell the user before you call it.

`409 IN_USE` means a running or paused sequence sends through one of the member's mailboxes. `sequences` lists up to 50 of them as `{ id, name }`. Name them to the user and repeat with `force=true` (query or body) only after they confirm. `400 DFY_MAILBOX` means the member has an active done-for-you mailbox; `force` doesn't skip it, so the user cancels that mailbox through its order first. Other errors: 400 for an invalid ID or your own, 403 `FORBIDDEN`, 404 when the user is not found.

### Pending Invites

**GET** `/invites` returns `data` as an array of `{ id, email, role, date_sent }`. **DELETE** `/invites/:id` cancels one (404 if it is not found). Both are for owners and admins only (403 `FORBIDDEN` otherwise).

---

## Workspaces

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/workspaces` | GET | `workspaces.read` | List the workspaces you belong to |
| `/workspaces` | POST | `workspaces.write` | Create a new workspace |
| `/workspaces/:id` | PATCH | `workspaces.write` | Rename a workspace |

> **Owner only.** The key's user must be the owner of the key's workspace. Other roles get 403: `Only workspace owners can view workspaces`, `Only workspace owners can create workspaces` or `Only workspace owners can update workspaces`.

### List Workspaces

**GET** `/workspaces`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Returns every workspace the key's user belongs to, with their role in each:

```json
{
  "success": true,
  "message": "Workspaces retrieved successfully",
  "data": [
    { "id": "3f6c1a52-8d1e-4b0a-9c55-2d7f0e8a1b44", "name": "Sales Team", "permission": "owner" }
  ]
}
```

### Create Workspace

**POST** `/workspaces`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{ "name": "Sales Team" }
```

| Field | Type | Req | Description |
|-------|------|-----|-------------|
| `name` | string | ✅ | Workspace name, 4 to 100 characters after trimming |

> **Note:** The API returns HTTP `201 Created`, not `200 OK`. `data` is the full record of the new workspace (use its `id`). It takes the plan details of your main workspace, and you become its owner.

Workspaces need an active paid plan and count against the plan's workspace limit:

| Status | Message |
|--------|---------|
| 400 | `name is required and must be at least 4 characters` |
| 400 | `The workspace name must be 4 to 100 characters long.` |
| 402 | `You have reached your max workspace creation limit.` |
| 402 | `Creating workspaces needs an active paid plan. Upgrade your plan to add workspaces.` |
| 403 | `Your plan has expired. Please upgrade to continue.` |

A free or expired plan usually gets the 403 first, because every route checks the plan before it runs. Either way it can't create a workspace.

### Update Workspace

**PATCH** `/workspaces/:id` (UUID)

Headers:
- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:
```json
{ "name": "New Workspace Name" }
```

| Field | Type | Req | Description |
|-------|------|-----|-------------|
| `name` | string | ✅ | New workspace name, 4 to 100 characters after trimming |

`:id` can be any workspace where the key's user is an owner or admin, not only the key's own. Otherwise the call returns `403` with `You do not have permission to rename this workspace.` On success the response is `200` with `message` `Workspace updated successfully`.

---

## Login Link

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/login-link` | GET | `login_link` | Get a single-use sign-in link for the key's user |

**GET** `/login-link`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params:
- `redirect_url` (optional): where the person lands after signing in. Use a path (`/outreach/mailboxes`) or a full URL on `https://run.salesblink.io`. A path without a leading slash gets one. Anything else (another origin, a `//` URL, a backslash) is replaced with `/magic`, so check `destination` in the response.
- `expiry_minutes` (optional): how long the link works. Default `5`, minimum `1`, maximum `30`.

Response:
```json
{
  "success": true,
  "message": "Login link generated successfully",
  "data": {
    "login_link": "https://run.salesblink.io/magic?code=sc_...&redirect=%2Foutreach%2Fmailboxes",
    "destination": "/outreach/mailboxes",
    "expiry_minutes": 5
  }
}
```

`destination` is left out when you don't pass `redirect_url`. The link works once. Opening it asks the person to confirm with Continue, and that click uses it up. Anyone who opens it first signs in as that user, so don't log it or post it in a shared channel.
