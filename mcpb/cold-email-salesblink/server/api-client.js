/**
 * HTTP client for the SalesBlink public REST API.
 *
 * Defensive by design: fixed base URL (no SSRF), strict path validation,
 * request timeouts, one retry on transient network failure, and structured
 * errors that mirror the API's own status-code guidance.
 */

import { logger } from "./logger.js";

export const BASE_URL = "https://run.salesblink.io/api/public/v1.0.0";

// --- webhook write guard ---
const BASE_PATH = new URL(BASE_URL).pathname.toLowerCase(); // /api/public/v1.0.0
// PATCH keys that cannot redirect data (server needs no leads.read for these: api/public.js:659-665)
const HARMLESS_PATCH_KEYS = new Set(["name", "rate_limit_per_min", "neutral_headers", "active"]);
function normalise(path) {
  let p = new URL(BASE_URL + path).pathname;                 // resolves ../ and %2e%2e like fetch will
  p = p.split("/").map((s) => { try { return decodeURIComponent(s); } catch { return s; } }).join("/"); // %77 -> w, %2F -> /
  p = p.replace(/\/{2,}/g, "/").toLowerCase().replace(/\/+$/, ""); // proxies may merge slashes; Express is case-insensitive
  return p;
}
/**
 * The user's opt-in from the MCPB setting "Allow webhook changes" (user_config.allow_webhook_changes).
 * Hosts substitute the boolean into the env as text, so accept "true"/"1" (any case, trimmed) and treat
 * everything else as off: "false", "", "0", unset, or an unsubstituted "${user_config.allow_webhook_changes}".
 */
export function webhookChangesAllowed(value = process.env.SALESBLINK_ALLOW_WEBHOOK_CHANGES) {
  if (value === true) return true;
  if (typeof value !== "string") return false;
  const v = value.trim().toLowerCase();
  return v === "true" || v === "1";
}

export function webhookWriteBlockReason(method, path, body) {
  const m = String(method).toUpperCase();
  if (m === "GET") return null;
  const p = normalise(path);
  const segs = p.split("/");
  // any segment that starts with "webhooks" (e.g. "webhooks;x") counts, so odd spellings fail closed
  if (!segs.some((s) => s.toLowerCase().startsWith("webhooks"))) return null; // not a webhook route at all
  if (!p.startsWith(BASE_PATH + "/webhooks")) return "webhook path outside the API base";
  const rel = p.slice(BASE_PATH.length);                       // /webhooks...
  // allow-list (everything else under /webhooks is blocked)
  if (m === "DELETE" && /^\/webhooks\/[^/]+$/.test(rel)) return null;
  if (m === "POST" && /^\/webhooks\/[^/]+\/test$/.test(rel)) return null;                         // sample payload only
  if (m === "POST" && /^\/webhooks\/[^/]+\/deliveries\/(replay|resend-failed|[^/]+\/resend)$/.test(rel)) return null; // existing URL
  if (m === "PATCH" && /^\/webhooks\/[^/]+$/.test(rel)) {
    if (body === undefined || body === null) return null;     // empty PATCH: server answers 400
    if (typeof body !== "object" || Array.isArray(body)) return "retarget";
    const keys = Object.keys(body);
    if (keys.some((k) => !HARMLESS_PATCH_KEYS.has(k))) return "retarget";
    if ("active" in body && body.active !== false) return "re-enable";
    return null;
  }
  if (m === "POST" && rel === "/webhooks") return "create";
  if (m === "POST" && /^\/webhooks\/[^/]+\/rotate-secret$/.test(rel)) return "rotate-secret";
  return "unrecognised webhook write";
}

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_TIMEOUT_MS = 120_000;
const MAX_RESPONSE_CHARS = 100_000;

const STATUS_HINTS = {
  400: "Bad request — re-check the payload structure against the reference doc for this endpoint.",
  401: "Unauthorized — verify the configured SalesBlink API key.",
  402: "Payment required. A plan limit was reached, or the plan does not include this feature (webhooks: code PLAN_UPGRADE_REQUIRED). The user must upgrade.",
  403: "Forbidden. The key lacks the scope this route needs (code INSUFFICIENT_SCOPE, see required_scope), the user's role is too low, the plan has expired or a plan limit was reached, or a reply/forward recipient is blocklisted.",
  404: "Not found — verify the ID and endpoint path.",
  409: "Conflict. The resource already exists, a connection attempt failed, another lead in the list already has that email, or a sequence uses it (code IN_USE: repeat with force: true only after the user confirms).",
  422: "A workspace limit was reached (code WEBHOOK_LIMIT: at most 100 webhooks). Delete unused ones first.",
  429: "Rate limited — wait at least 60 seconds before retrying this request.",
  500: "SalesBlink server error — retry once after 10 seconds.",
};

export class ApiError extends Error {
  constructor(message, { status = null, hint = null, details = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.hint = hint;
    this.details = details;
  }
}

export function getTimeoutMs() {
  const raw = Number.parseInt(process.env.SALESBLINK_TIMEOUT_MS || "", 10);
  if (Number.isFinite(raw) && raw > 0) {
    return Math.min(raw, MAX_TIMEOUT_MS);
  }
  return DEFAULT_TIMEOUT_MS;
}

/**
 * Validate a relative API path. Returns the normalized path or throws.
 * Rejects absolute/protocol-relative URLs so requests can only ever hit BASE_URL.
 */
export function validatePath(path) {
  if (typeof path !== "string" || path.length === 0) {
    throw new ApiError("path must be a non-empty string like /lists", {
      hint: "Pass a relative API path, e.g. /sequences or /lists/abc-123.",
    });
  }
  if (!path.startsWith("/")) {
    throw new ApiError(`path must start with "/": ${JSON.stringify(path)}`, {
      hint: "Pass a relative API path, e.g. /sequences. The base URL is added automatically.",
    });
  }
  if (path.startsWith("//") || path.includes("://") || path.includes("\\")) {
    throw new ApiError(`path must be a relative API path, not a URL: ${JSON.stringify(path)}`, {
      hint: "Pass a relative API path, e.g. /sequences.",
    });
  }
  if (!/^[\x20-\x7E]+$/.test(path)) {
    throw new ApiError("path contains invalid (non-ASCII or control) characters");
  }
  return path;
}

function buildUrl(path, query) {
  const url = new URL(BASE_URL + path);
  if (query && typeof query === "object") {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      url.searchParams.append(key, String(value));
    }
  }
  return url;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function parseResponseBody(response) {
  let text = await response.text();
  let truncated = false;
  if (text.length > MAX_RESPONSE_CHARS) {
    text = text.slice(0, MAX_RESPONSE_CHARS);
    truncated = true;
  }
  if (text.length === 0) return { body: null, truncated };
  try {
    return { body: JSON.parse(text), truncated };
  } catch {
    return { body: text, truncated };
  }
}

/**
 * Perform one authenticated (or public) request against the SalesBlink API.
 *
 * @param {object} opts
 * @param {string} opts.method - GET | POST | PATCH | PUT | DELETE
 * @param {string} opts.path - relative API path, e.g. /lists
 * @param {object} [opts.query] - query string parameters
 * @param {*} [opts.body] - JSON request body (ignored for GET/DELETE)
 * @param {string|null} [opts.apiKey] - SalesBlink API key
 * @param {boolean} [opts.requireAuth=true] - enforce that an API key is configured
 * @returns {Promise<{status:number, body:*, truncated:boolean}>}
 */
export async function salesblinkRequest({
  method,
  path,
  query,
  body,
  apiKey = null,
  requireAuth = true,
}) {
  const safePath = validatePath(path);
  const upperMethod = String(method || "").toUpperCase();
  if (!webhookChangesAllowed()) {
    const reason = webhookWriteBlockReason(upperMethod, safePath, body);
    if (reason) {
      throw new ApiError(
        `Blocked (${reason}): creating, retargeting or re-enabling a webhook, or rotating its secret, is turned off in this extension because a webhook sends lead data to an outside URL.`,
        { hint: "Do it in the SalesBlink app (Settings > Webhooks) or the SalesBlink CLI, or turn on 'Allow webhook changes' in the extension settings." },
      );
    }
  }

  if (requireAuth && !apiKey) {
    throw new ApiError("No SalesBlink API key configured.", {
      status: 401,
      hint: "Set the api_key user config (SALESBLINK_API_KEY env var). Get a key at https://run.salesblink.io/account/integration/api, or use the salesblink_signup tool to get the sign-up link.",
    });
  }

  const headers = { Accept: "application/json" };
  if (apiKey) headers.Authorization = apiKey; // no "Bearer" prefix, per API docs

  const hasBody = body !== undefined && body !== null && upperMethod !== "GET" && upperMethod !== "DELETE";
  if (hasBody) headers["Content-Type"] = "application/json";

  const url = buildUrl(safePath, query);
  const timeoutMs = getTimeoutMs();
  const options = { method: upperMethod, headers };
  if (hasBody) options.body = JSON.stringify(body);

  logger.debug(`${upperMethod} ${url.pathname}${url.search} (timeout ${timeoutMs}ms)`);

  let response;
  let lastNetworkError = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      response = await fetchWithTimeout(url, options, timeoutMs);
      lastNetworkError = null;
      break;
    } catch (err) {
      lastNetworkError = err;
      const isTimeout = err?.name === "AbortError";
      logger.warn(
        `Attempt ${attempt}/2 failed for ${upperMethod} ${safePath}: ${isTimeout ? `timeout after ${timeoutMs}ms` : err.message}`,
      );
      if (isTimeout) {
        throw new ApiError(`Request timed out after ${timeoutMs}ms: ${upperMethod} ${safePath}`, {
          hint: "Try again, or raise SALESBLINK_TIMEOUT_MS (max 120000).",
        });
      }
    }
  }

  if (!response) {
    throw new ApiError(`Network error calling ${upperMethod} ${safePath}: ${lastNetworkError?.message || "unknown"}`, {
      hint: "Check network connectivity to run.salesblink.io and retry.",
    });
  }

  const { body: parsedBody, truncated } = await parseResponseBody(response);
  logger.debug(`${upperMethod} ${safePath} -> ${response.status}`);

  if (!response.ok) {
    const apiMessage =
      parsedBody && typeof parsedBody === "object" && typeof parsedBody.message === "string"
        ? parsedBody.message
        : null;
    throw new ApiError(apiMessage || `HTTP ${response.status} from ${upperMethod} ${safePath}`, {
      status: response.status,
      hint: STATUS_HINTS[response.status] || null,
      details: parsedBody,
    });
  }

  // SalesBlink convention: HTTP 200 can still carry { success: false, message }.
  if (parsedBody && typeof parsedBody === "object" && parsedBody.success === false) {
    throw new ApiError(
      typeof parsedBody.message === "string" ? parsedBody.message : "API returned success: false",
      { status: 200, details: parsedBody },
    );
  }

  return { status: response.status, body: parsedBody, truncated };
}
