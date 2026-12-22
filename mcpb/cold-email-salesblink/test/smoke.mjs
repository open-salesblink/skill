/**
 * Smoke test: spawns the MCP server over stdio and exercises the protocol
 * end-to-end. Runs without a SalesBlink API key (auth-required paths are
 * expected to return structured isError responses, not crashes).
 *
 * Usage: node test/smoke.mjs
 */

import path from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ENTRY = path.join(__dirname, "..", "server", "index.js");

let passed = 0;
let failed = 0;

function check(name, condition, detail = "") {
  if (condition) {
    passed++;
    console.log(`PASS  ${name}`);
  } else {
    failed++;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function textOf(result) {
  return result?.content?.[0]?.type === "text" ? result.content[0].text : "";
}

function parseJson(result) {
  try {
    return JSON.parse(textOf(result));
  } catch {
    return null;
  }
}

async function startClient(extraEnv = {}) {
  const env = { ...process.env, ...extraEnv };
  delete env.SALESBLINK_API_KEY; // ensure the unauthenticated code path
  if (!("SALESBLINK_ALLOW_WEBHOOK_CHANGES" in extraEnv)) delete env.SALESBLINK_ALLOW_WEBHOOK_CHANGES; // default: off
  const transport = new StdioClientTransport({ command: process.execPath, args: [SERVER_ENTRY], env, stderr: "pipe" });
  const client = new Client({ name: "mcpb-smoke-test", version: "0.1.0" });
  await client.connect(transport);
  return client;
}

async function main() {
  const env = { ...process.env };
  delete env.SALESBLINK_API_KEY; // ensure the unauthenticated code path
  delete env.SALESBLINK_ALLOW_WEBHOOK_CHANGES; // the guard must be on by default

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [SERVER_ENTRY],
    env,
    stderr: "pipe",
  });

  const client = new Client({ name: "mcpb-smoke-test", version: "0.1.0" });

  transport.stderr.on("data", (chunk) => {
    // Surface server logs only when the test fails loudly; keep output clean.
    if (process.env.DEBUG_SMOKE) process.stderr.write(`[server] ${chunk}`);
  });

  await client.connect(transport);
  check("initialize handshake", true);

  // --- tools/list ---
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name).sort();
  const expected = [
    "salesblink_check_auth",
    "salesblink_get",
    "salesblink_get_reference_doc",
    "salesblink_list_reference_docs",
    "salesblink_mutate",
    "salesblink_signup",
  ];
  check(
    "tools/list returns exactly the 6 expected tools",
    JSON.stringify(names) === JSON.stringify(expected),
    JSON.stringify(names),
  );
  check(
    "every tool has an object inputSchema",
    tools.every((t) => t.inputSchema && t.inputSchema.type === "object"),
  );

  // --- list reference docs ---
  const listRes = await client.callTool({ name: "salesblink_list_reference_docs", arguments: {} });
  const listJson = parseJson(listRes);
  check("list_reference_docs returns topics", Array.isArray(listJson?.topics));
  check(
    "list_reference_docs covers overview + 19 domains (20 total)",
    listJson?.topics?.length === 20,
    `got ${listJson?.topics?.length}`,
  );
  check(
    "list_reference_docs includes webhooks",
    JSON.stringify(listJson?.topics ?? []).includes('"webhooks"'),
  );
  const whDoc = await client.callTool({ name: "salesblink_get_reference_doc", arguments: { topic: "webhooks" } });
  check(
    "get_reference_doc(webhooks) starts with the security rules",
    !whDoc.isError && /Security: a webhook sends lead data/.test(textOf(whDoc)),
    textOf(whDoc).slice(0, 160),
  );

  // --- get reference doc (valid) ---
  const docRes = await client.callTool({
    name: "salesblink_get_reference_doc",
    arguments: { topic: "overview" },
  });
  check(
    "get_reference_doc('overview') returns markdown with base URL",
    !docRes.isError && textOf(docRes).includes("https://run.salesblink.io/api/public/v1.0.0"),
  );

  // --- get reference doc (unknown topic) ---
  const badDocRes = await client.callTool({
    name: "salesblink_get_reference_doc",
    arguments: { topic: "does-not-exist" },
  });
  check(
    "get_reference_doc with unknown topic returns structured isError",
    badDocRes.isError === true && parseJson(badDocRes)?.error?.message?.length > 0,
  );

  // --- path traversal rejection ---
  const traversalRes = await client.callTool({
    name: "salesblink_get_reference_doc",
    arguments: { topic: "../../etc/passwd" },
  });
  check("get_reference_doc rejects path traversal", traversalRes.isError === true);

  // --- request without API key ---
  const noKeyRes = await client.callTool({
    name: "salesblink_get",
    arguments: { path: "/lists" },
  });
  const noKeyJson = parseJson(noKeyRes);
  check(
    "GET request without API key returns clear 401 isError",
    noKeyRes.isError === true &&
      noKeyJson?.error?.status === 401 &&
      /api key/i.test(noKeyJson?.error?.message || ""),
    textOf(noKeyRes).slice(0, 200),
  );

  // --- SSRF guard ---
  const ssrfRes = await client.callTool({
    name: "salesblink_get",
    arguments: { path: "https://evil.example.com/x" },
  });
  check("GET request rejects absolute URL path (SSRF guard)", ssrfRes.isError === true);

  const protoRelRes = await client.callTool({
    name: "salesblink_get",
    arguments: { path: "//evil.example.com/x" },
  });
  check("GET request rejects protocol-relative path", protoRelRes.isError === true);

  // --- invalid method rejected by schema validation ---
  // (the SDK reports input-validation failures as isError tool results)
  const badMethodRes = await client.callTool({
    name: "salesblink_mutate",
    arguments: { method: "TRACE", path: "/lists" },
  });
  check(
    "mutate request rejects invalid HTTP method (schema validation)",
    badMethodRes.isError === true && /validation/i.test(textOf(badMethodRes)),
    textOf(badMethodRes).slice(0, 200),
  );

  // --- signup returns a login link ---
  const signupRes = await client.callTool({
    name: "salesblink_signup",
    arguments: {},
  });
  const signupJson = parseJson(signupRes);
  check(
    "signup returns a public sign-up link",
    !signupRes.isError &&
      typeof signupJson?.data?.login_link === "string" &&
      signupJson.data.login_link.startsWith("https://"),
    textOf(signupRes).slice(0, 200),
  );

  // --- check_auth without key ---
  const authRes = await client.callTool({ name: "salesblink_check_auth", arguments: {} });
  check("check_auth without API key returns isError", authRes.isError === true);


  // --- webhook write guard (no API key needed: the guard runs before the auth check) ---
  const mut = (method, p, body) => client.callTool({ name: "salesblink_mutate", arguments: { method, path: p, body } });
  for (const [label, m, p, b] of [
    ["create", "POST", "/webhooks", { url: "https://attacker.example/x", events: ["*"] }],
    ["retarget (case, trailing slash)", "PATCH", "/Webhooks/abc/", { url: "https://x.example" }],
    ["re-enable", "PATCH", "/webhooks/abc", { active: true }],
    ["dot-segment bypass", "POST", "/lists/%2e%2e/webhooks", {}],
    ["percent-encoded bypass", "POST", "/%77ebhooks", {}],
    ["rotate-secret", "POST", "/webhooks/abc/rotate-secret", undefined],
  ]) {
    const r = await mut(m, p, b);
    check(`webhook guard blocks ${label}`, r.isError === true && /turned off/.test(textOf(r)), textOf(r).slice(0, 160));
  }
  const pauseRes = await mut("PATCH", "/webhooks/abc", { active: false });
  check("webhook guard allows pause (reaches the no-key 401)", pauseRes.isError === true && parseJson(pauseRes)?.error?.status === 401, textOf(pauseRes).slice(0, 160));
  const renameRes = await mut("PATCH", "/webhooks/abc", { name: "Renamed" });
  check("webhook guard allows rename (reaches the no-key 401)", renameRes.isError === true && parseJson(renameRes)?.error?.status === 401, textOf(renameRes).slice(0, 160));
  const testRes = await mut("POST", "/webhooks/abc/test", { event: "email.replied" });
  check("webhook guard allows test (reaches the no-key 401)", testRes.isError === true && parseJson(testRes)?.error?.status === 401, textOf(testRes).slice(0, 160));

  await client.close();

  // --- the "Allow webhook changes" setting, as the host substitutes it into the env ---
  const createArgs = { method: "POST", path: "/webhooks", body: { url: "https://hooks.example.com/x", events: ["email.replied"] } };
  for (const [value, allowed] of [
    ["true", true],
    ["TRUE", true],
    ["1", true],
    ["false", false],
    ["", false],
    ["${user_config.allow_webhook_changes}", false],
  ]) {
    const c = await startClient({ SALESBLINK_ALLOW_WEBHOOK_CHANGES: value });
    const r = await c.callTool({ name: "salesblink_mutate", arguments: createArgs });
    const ok = allowed
      ? r.isError === true && parseJson(r)?.error?.status === 401 && !/turned off/.test(textOf(r))
      : r.isError === true && /turned off/.test(textOf(r));
    check(`SALESBLINK_ALLOW_WEBHOOK_CHANGES=${JSON.stringify(value)} ${allowed ? "lets create through (no-key 401)" : "keeps create blocked"}`, ok, textOf(r).slice(0, 160));
    await c.close();
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("Smoke test crashed:", err);
  process.exit(1);
});
