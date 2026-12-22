/**
 * Unit test for the MCPB webhook write guard (server/api-client.js).
 * By default the bundle refuses the webhook calls that can send lead data to a new
 * place (create, retarget, re-enable, rotate-secret). The user can allow them with
 * the "Allow webhook changes" setting (SALESBLINK_ALLOW_WEBHOOK_CHANGES).
 *
 * Usage: node test/webhook-guard.mjs
 */

import { webhookWriteBlockReason as reason, webhookChangesAllowed as allowed } from "../server/api-client.js";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) {
    passed++;
    console.log(`PASS  ${name}`);
  } else {
    failed++;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const OUTSIDE = "webhook path outside the API base";
const UNKNOWN = "unrecognised webhook write";
// [method, path, body, expected reason or null (allowed)]
const cases = [
  // blocked: create (with path tricks)
  ["POST", "/webhooks", { url: "https://hooks.example.com" }, "create"],
  ["POST", "/Webhooks/", {}, "create"],
  ["POST", "/lists/../webhooks", {}, "create"],
  ["POST", "/lists/%2e%2e/webhooks", {}, "create"],
  ["POST", "/webhooks?x=1", {}, "create"],
  ["POST", "/%77ebhooks", {}, "create"],
  ["POST", "/lists/..//webhooks", {}, "create"],
  ["POST", "/webhooks;x", {}, "unrecognised webhook write"],
  ["POST", "/webhooksx/abc", {}, "unrecognised webhook write"],
  // blocked: retarget / re-enable
  ["PATCH", "/webhooks/abc", { active: true }, "re-enable"],
  ["PATCH", "/webhooks/x", { active: "true" }, "re-enable"],
  ["PATCH", "/webhooks/abc", { url: "https://hooks.example.com/other" }, "retarget"],
  ["PATCH", "/WEBHOOKS/abc/", { events: ["*"] }, "retarget"],
  ["PATCH", "/webhooks/abc", { scope: "account" }, "retarget"],
  ["PATCH", "/webhooks/abc", { payload_options: { omit_email_body: false } }, "retarget"],
  ["PATCH", "/webhooks/abc", { headers: [{ name: "X-Key", value: "v" }] }, "retarget"],
  ["PATCH", "/webhooks/x", [{ url: "a" }], "retarget"],
  ["PATCH", "/webhooks/x", "str", "retarget"],
  // blocked: rotate-secret
  ["POST", "/webhooks/abc/rotate-secret", undefined, "rotate-secret"],
  ["POST", "/webhooks/x/%72otate-secret", undefined, "rotate-secret"],
  ["POST", "/webhooks%2Fx%2Frotate-secret", undefined, "rotate-secret"],
  // blocked: anything unknown under /webhooks (fail closed)
  ["POST", "/x//..//webhooks", {}, OUTSIDE],
  ["POST", "/lists/webhooks", {}, OUTSIDE],
  ["PUT", "/webhooks/x", { url: "a" }, UNKNOWN],
  ["POST", "/webhooks/x/reveal-secret", {}, UNKNOWN],
  // allowed
  ["GET", "/webhooks", undefined, null],
  ["POST", "/lists", {}, null],
  ["PATCH", "/webhooks/abc", { active: false }, null],
  ["PATCH", "/webhooks/abc", { name: "n", rate_limit_per_min: 10, neutral_headers: true }, null],
  ["DELETE", "/webhooks/abc", undefined, null],
  ["POST", "/webhooks/abc/test", { event: "email.sent" }, null],
  ["POST", "/webhooks/x/deliveries/d1/resend", {}, null],
  ["POST", "/webhooks/x/deliveries/resend-failed", {}, null],
  ["POST", "/webhooks/abc/deliveries/replay", {}, null],
];
for (const [m, p, b, want] of cases) {
  const got = reason(m, p, b);
  check(`${m} ${p} ${JSON.stringify(b) ?? ""} -> ${want ?? "allowed"}`, got === want, `got ${got}`);
}

// the opt-in arrives as text from the host's user_config substitution
for (const [value, want] of [
  ["true", true],
  ["TRUE", true],
  [" true ", true],
  ["1", true],
  [true, true],
  ["false", false],
  ["FALSE", false],
  ["0", false],
  ["", false],
  ["yes", false],
  [undefined, false],
  [null, false],
  [false, false],
  ["${user_config.allow_webhook_changes}", false],
]) {
  check(`allow_webhook_changes ${JSON.stringify(value)} -> ${want}`, allowed(value) === want);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
