# Analytics

Cross-campaign and account-level analytics endpoints.

## Endpoints

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/analytics/overall` | GET | `activity.read` | Overall stats across all sequences |
| `/analytics/daily` | GET | `activity.read` | Day-wise overall stats |
| `/analytics/lead-stats` | GET | `activity.read` | Lead-level stats |
| `/analytics/mailbox-stats` | GET | `activity.read` | Overall mailbox stats |

Without `from` and `to`, each endpoint covers the last 30 days. Every response repeats the range it used as `from` and `to` (milliseconds). The counts are events, not unique leads: `sent` counts sent emails, and `opens` and `clicks` count every open and click.

## Overall Analytics

**GET** `/analytics/overall`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params:

| Param | Type | Description |
|-------|------|-------------|
| `from` | integer | Start date timestamp (milliseconds) |
| `to` | integer | End date timestamp (milliseconds) |

Returns `data` with `sent`, `opens`, `clicks`, `replies`, `bounces` and `unsubscribes` across all sequences, plus four percentages rounded to two decimals:

| Field | Calculation |
|-------|-------------|
| `delivery_rate` | (`sent` - `bounces`) / `sent` |
| `open_rate` | `opens` / `sent` |
| `click_rate` | `clicks` / `opens` |
| `reply_rate` | `replies` / `sent` |

A rate is `0` when its divisor is `0`.

## Daily Analytics

**GET** `/analytics/daily`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params:

| Param | Type | Description |
|-------|------|-------------|
| `from` | integer | Start date timestamp (milliseconds) |
| `to` | integer | End date timestamp (milliseconds) |
| `timezone` | string | IANA timezone (e.g. `America/New_York`). Default `UTC`. An unknown name falls back to `UTC` without an error |

Returns `data` as one row per day, oldest first: `date` (`YYYY-MM-DD` in `timezone`) plus `sent`, `opens`, `clicks`, `replies`, `bounces` and `unsubscribes`. Days with no activity are left out. Daily rows carry no rates.

## Lead Stats

**GET** `/analytics/lead-stats`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params:

| Param | Type | Description |
|-------|------|-------------|
| `from` | integer | Start date timestamp (milliseconds) |
| `to` | integer | End date timestamp (milliseconds) |
| `limit` | integer | Maximum number of results (default: 100, max: 500) |
| `skip` | integer | Offset for pagination |

Returns `data` as one row per lead, most sent first: `email`, the six counts above, and `last_activity` (timestamp in milliseconds of the newest event, `null` if the lead only has scheduled emails). The envelope also has `total` (all leads with activity in the range), `count` (rows returned), `skip` and `limit`.

## Mailbox Stats

**GET** `/analytics/mailbox-stats`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params:

| Param | Type | Description |
|-------|------|-------------|
| `from` | integer | Start date timestamp (milliseconds) |
| `to` | integer | End date timestamp (milliseconds) |
| `limit` | integer | Maximum number of results (default: 100, max: 500) |
| `skip` | integer | Offset for pagination |

Returns `data` as one row per mailbox, most sent first: `sender_id`, `sender` (`id`, `email`, `name`, `sending_enabled`), the six counts and `last_activity`, with the same envelope as Lead Stats. A mailbox that was removed keeps its `id`, and `email`, `name` and `sending_enabled` are `null`.
