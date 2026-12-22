# Folders

SalesBlink has two kinds of folders:

- **General folders**: used for lists, templates, and sequences.
- **Mailbox folders** (folder type `email-sender`): used only for mailboxes.

Only include `type` when creating a mailbox folder. For general folders (lists, templates, sequences), do not include the `type` field.

## Endpoints

| Endpoint   | Method | Scope | Description     |
| ---------- | ------ | ----- | --------------- |
| `/folders` | GET | `folders.read` | List folders. Supports `type` filter: `all`, `general`, or `email-sender` |
| `/folders` | POST | `folders.write` | Create a folder. Returns its `id`, `name` and `type` |
| `/folders/:id` | PATCH | `folders.write` | Rename a folder |
| `/folders/:id` | DELETE | `folders.write` | Delete a folder |

## Get Folders

**GET** `/folders`

Headers:

- `Authorization`: `SALESBLINK_API_KEY`

Query params: `limit` (default and max 100), `skip` (number of folders to skip), `search` (part of the folder name), `type`

| `type` value | Result |
| ------------ | ------ |
| `all` | All folders (default if omitted) |
| `general` | General folders only |
| `email-sender` | Mailbox folders only |

Any other `type` is 400 `Invalid folder type filter. Use "all", "general", or "email-sender".`

The list holds the folders created by the API key's user in this workspace. Each item has `id`, `name`, `user_id` and `account_id`. Only mailbox folders have `type: "email-sender"`.

## Create Folder

**POST** `/folders`

Headers:

- `Authorization`: `SALESBLINK_API_KEY`
- `Content-Type`: `application/json`

Body:

```json
{
  "name": "Q1 Campaigns"
}
```

For a mailbox folder:

```json
{
  "name": "Warm Mailboxes",
  "type": "email-sender"
}
```

| Field  | Type   | Req | Description                                               |
| ------ | ------ | --- | --------------------------------------------------------- |
| `name` | string | ✅  | Folder name. Must not be blank or already used by another folder in the workspace (400 `Please Enter a valid folder name` or `Folder name already exists`) |
| `type` | string |     | Only include this field when creating a mailbox folder. For general folders, do not include this field. |

> **Response:** `{ success, message, data: { id, name, type } }`. `type` is `email-sender` for a mailbox folder and `null` for a general folder.

> Only `"email-sender"` is accepted as a `type` value (the old alias `"sender"` also works and is saved as `"email-sender"`). Any other value is rejected with 400.

> A missing or non-string `name` returns HTTP 200 with `success: false` and `Folder creation failed`. Check `success`, not only the status code.

## Rename Folder

**PATCH** `/folders/:id` with `{ "name": "New name" }` (up to 100 characters, unique in the workspace)

Response: `{ success, message, data: { id, name, type } }`. Errors: 400 for an invalid name or `Folder name already exists`, 404 `Folder not found`.

## Delete Folder

**DELETE** `/folders/:id`

`409 IN_USE` means a sequence sends through this mailbox folder. `sequences` lists up to 50 of them as `{ id, name }`. Name them to the user and repeat with `force=true` (query or body) only after they confirm. The response's `data.affected_sequences` lists the sequences that used it. Unknown folder: 404.

## Folder assignment rules

- Lists, templates, and sequences can only be placed in **general folders** (folders created without a `type`). Pass `folder` when you create one (`POST /lists`, `POST /templates`, `POST /sequences`), or use `PATCH /lists/:id`, `PATCH /templates/:id` or `PATCH /sequences/:id` with `folder` to move one into a general folder (or pass an empty string to remove it from its folder).
- Mailboxes can only be placed in **mailbox folders** (folders created with `type: "email-sender"`). Use `PATCH /senders/:id` with `folder` to move a mailbox into a mailbox folder (or pass an empty string to remove it from its folder).
- The `senders` string of a sequence can also hold mailbox folder IDs, and only those.
- A folder ID that does not exist or that you cannot use is 400 `Folder not found.`. A general folder where a mailbox folder is needed is 400 `Folder must be an email-sender folder.`, and the reverse is 400 `Lists cannot be placed in an email-sender folder. Use a general folder instead.` Owners and admins can use any folder of the workspace; other roles only their own.
