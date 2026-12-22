# SalesBlink Cold Email — MCP Bundle (MCPB)

Run cold email sequences and full sales outreach on autopilot via the [SalesBlink](https://salesblink.io) public REST API, packaged as an [MCP Bundle](https://github.com/anthropics/mcpb) (`.mcpb`) for one-click installation in MCPB-compatible hosts (e.g. Claude for macOS/Windows).

This bundle is built from the SalesBlink agent skill in [`open-salesblink/skill`](https://github.com/open-salesblink/skill). Prefer installing the skill directly? See the repo README for `npx skills`, Claude Code, OpenClaw, and Hermes install options.

**[⬇ Download the latest cold-email-salesblink.mcpb](https://github.com/open-salesblink/skill/releases/latest/download/cold-email-salesblink.mcpb)** — open the file in your host and enter your `SALESBLINK_API_KEY` when prompted.

## What it does

The bundle runs a local Node.js MCP server (stdio transport) that acts as a hardened gateway to `https://run.salesblink.io/api/public/v1.0.0`:

- **Campaigns** — build multi-step email sequences, launch, pause, resume, clone, archive
- **Leads** — create lists, bulk-import contacts (500/request), move and update leads
- **Templates** — merge variables (`{{first_name}}`), spintax, attachments
- **Mailboxes** — Gmail/Outlook OAuth, SMTP/IMAP one at a time via the API (bulk CSV through the SalesBlink web UI), health and warmup settings
- **Inbox** — reply threads, replies, forwards, outcome classification
- **Analytics** — sent/opens/clicks/replies, overall/daily/lead-level/mailbox stats
- **Deliverability** — inbox placement tests across providers
- **Workspace** — users, workspaces, folders, domains, signatures, billing, API keys
- **Webhooks** — read outbound webhooks, delivery logs, stats and history; pause, test, resend and replay. Creating, retargeting or re-enabling a webhook and rotating its secret need the **Allow webhook changes** setting (see below)

The complete SalesBlink API reference (endpoints, payload shapes, gotchas) ships inside the bundle as readable docs, so the assistant can self-guide through any of the 90+ endpoints.

## Tools

| Tool | Purpose |
| ---- | ------- |
| `salesblink_get` | Make a read-only GET request: `path`, `query` |
| `salesblink_mutate` | Make a write request: `method` (POST/PATCH/PUT/DELETE), `path`, `query`, `body` |
| `salesblink_signup` | Get the public SalesBlink sign-up link where a new user can create an account |
| `salesblink_list_reference_docs` | List bundled API doc topics |
| `salesblink_get_reference_doc` | Read exact endpoints/payloads/gotchas for one domain |
| `salesblink_check_auth` | Verify the configured API key (`GET /account/verify`) |

Typical flow: `salesblink_get_reference_doc("overview")` → `salesblink_get_reference_doc("sequences")` → `salesblink_mutate({ method: "POST", path: "/sequences", body: {...} })`.

## Configuration

Set during installation (defined in `manifest.json` `user_config`):

- **SalesBlink API Key** (`SALESBLINK_API_KEY`, sensitive, optional) — get one at <https://run.salesblink.io/account/integration/api>, or use `salesblink_signup` to get the sign-up link. Without a key, only `salesblink_signup` and the doc tools work.
- **Log Level** (`SALESBLINK_MCPB_LOG_LEVEL`, optional, default `info`) — `debug` | `info` | `warn` | `error`. Logs go to **stderr only**; stdout is reserved for the MCP protocol.

- **Allow webhook changes** (`SALESBLINK_ALLOW_WEBHOOK_CHANGES`, optional, default off) — lets the assistant create, retarget or re-enable outbound webhooks and rotate their secrets. See [Webhooks](#webhooks).

Additional optional env var: `SALESBLINK_TIMEOUT_MS` (request timeout, default `30000`, max `120000`).

## Privacy Policy

This extension connects to the SalesBlink public API at `https://run.salesblink.io/api/public/v1.0.0` and the SalesBlink marketing site. The only user data it transmits is:

- The SalesBlink API key you provide during installation (sent in the `Authorization` header).
- The API paths, query parameters, and JSON bodies you choose to send through the tools.

No other local files, browser data, or third-party services are accessed. Logs are written to **stderr only** and the API key is redacted from them. SalesBlink's privacy policy is available at <https://salesblink.io/privacy-policy>.

## Security

- API key is passed only via environment variable, sent only to `run.salesblink.io`, and redacted from logs.
- The base URL is hardcoded; tool `path` arguments are validated to be relative paths (absolute URLs are rejected), so requests cannot be redirected to other hosts.
- Requests time out after 30s (configurable); one automatic retry on transient network failure; structured errors on 4xx/5xx with actionable hints.
- Responses are capped (~100 KB) to protect the host's context window.
- Webhook calls that can send lead data to a new URL are blocked unless you turn on **Allow webhook changes** (see [Webhooks](#webhooks)).

## Webhooks

A webhook sends lead data (lead fields, reply text, email bodies) to an outside URL for every future event. An assistant that reads untrusted email content could be tricked into creating one, so by default this bundle refuses, before anything is sent to SalesBlink:

- `POST /webhooks` (create)
- `PATCH /webhooks/:id` with anything other than `name`, `rate_limit_per_min`, `neutral_headers` or `active: false` (retarget or re-enable)
- `POST /webhooks/:id/rotate-secret` (a new secret in the conversation)
- any other webhook write the bundle doesn't recognise

Reading webhooks, deliveries, stats and history, pausing, renaming, deleting, testing, resending and replaying are not blocked; the bundled docs tell the assistant to ask you first.

To allow the blocked calls, turn on **Allow webhook changes** in this extension's settings in your host (Claude Desktop: Settings → Extensions). The setting reaches the server as `SALESBLINK_ALLOW_WEBHOOK_CHANGES`; only `true` or `1` turns it on. If you run the server yourself (see [Manual usage](#manual-non-bundle-usage)), add `"SALESBLINK_ALLOW_WEBHOOK_CHANGES": "true"` to its `env`. You can also manage webhooks in the SalesBlink app (Settings → Webhooks) or with the SalesBlink CLI. The SalesBlink API key still needs the `webhooks.write` and `leads.read` scopes, and the plan must include webhooks.

## Rate limits (SalesBlink API)

- GET: 30/min · POST/PATCH: 15/min · PUT/DELETE: 10/min · GET /signup-link: 250/day per IP
- Webhook test: 5/min per workspace · webhook replay and resend-failed: 1/min per webhook (shared)
- On `429`, wait at least 60 seconds before retrying; the server returns this hint in the error payload.

## Build from source

```bash
cd mcpb/cold-email-salesblink
npm install --omit=dev          # installs + bundles node_modules
npm test                        # webhook guard unit test + stdio protocol smoke test (no API key needed)
npx @anthropic-ai/mcpb validate .   # validate manifest.json against the spec
npx @anthropic-ai/mcpb pack .       # produce cold-email-salesblink.mcpb
```

Then open `cold-email-salesblink.mcpb` with your MCPB-compatible host to install.

## Manual (non-bundle) usage

Any MCP client can run the server directly:

```json
{
  "mcpServers": {
    "salesblink": {
      "command": "node",
      "args": ["/path/to/mcpb/cold-email-salesblink/server/index.js"],
      "env": { "SALESBLINK_API_KEY": "key-****" }
    }
  }
}
```

## License

MIT — © FUTUREBLINK Inc. See the repository root `LICENSE` file.
