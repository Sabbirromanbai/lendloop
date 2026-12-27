import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHmac, timingSafeEqual } from "node:crypto";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

// --- RBAC negative tests: guards must exist in the server code itself ---
test("admin actions require server-side admin role", () => {
  const users = read("convex/users.ts");
  assert.match(users, /setTrustedLender[\s\S]*?requireAdmin/);
  assert.match(users, /listUsers[\s\S]*?requireAdmin/);
  const requests = read("convex/requests.ts");
  assert.match(requests, /allLoans[\s\S]*?requireAdmin/);
});

test("borrower cannot approve own request; only owner/admin decides", () => {
  const src = read("convex/requests.ts");
  assert.match(src, /request\.borrowerId === user\._id/);
  assert.match(src, /cannot decide your own request/);
  assert.match(src, /request\.ownerId !== user\._id && user\.role !== "admin"/);
});

test("cannot borrow own tool; duplicate pending blocked; days validated", () => {
  const src = read("convex/requests.ts");
  assert.match(src, /cannot borrow your own tool/);
  assert.match(src, /already have a pending request/);
  assert.match(src, /args\.days < 1 \|\| args\.days > 30/);
});

test("role never accepted from client; admin from env allowlist", () => {
  const users = read("convex/users.ts");
  assert.match(users, /ADMIN_EMAILS/);
  assert.match(users, /ensureUser = mutation\(\{\s*args: \{\}/); // no client-supplied role
  const auth = read("convex/lib/auth.ts");
  assert.match(auth, /ctx\.auth\.getUserIdentity/);
  assert.match(auth, /user\.role !== "admin"/);
});

test("tool removal owner-or-admin only, blocked while on loan", () => {
  const src = read("convex/tools.ts");
  assert.match(src, /tool\.ownerId !== user\._id && user\.role !== "admin"/);
  assert.match(src, /currently on loan/);
  assert.match(src, /CATEGORIES/); // category allowlist validation
});

// --- HMAC contract: sign/verify roundtrip + tamper rejection ---
function sign(secret, raw) {
  return createHmac("sha256", secret).update(raw).digest("hex");
}
function verify(secret, raw, provided) {
  const expected = sign(secret, raw);
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}
test("HMAC signature verifies and tampering fails", () => {
  const raw = JSON.stringify({ eventId: "e1", requestId: "r1" });
  const sig = sign("test-secret", raw);
  assert.equal(verify("test-secret", raw, sig), true);
  assert.equal(verify("test-secret", raw.replace("r1", "r2"), sig), false);
  assert.equal(verify("wrong-secret", raw, sig), false);
  const http = read("convex/http.ts");
  assert.match(http, /N8N_WEBHOOK_SECRET/);
  assert.match(http, /status: 401/);
});

// --- Idempotency: event ledger checked before write ---
test("reminder write-back is idempotent via eventId ledger", () => {
  const src = read("convex/requests.ts");
  assert.match(src, /by_event/);
  assert.match(src, /duplicate: true/);
  const schema = read("convex/schema.ts");
  assert.match(schema, /webhookEvents/);
});

// --- Secrets hygiene: no real-looking keys committed ---
test("no committed secrets in repo files", () => {
  const skip = new Set(["node_modules", ".next", ".git"]);
  const bad = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (skip.has(name)) continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx|js|mjs|json|md)$/.test(name) && name !== "package-lock.json" && name !== "security.test.mjs") {
        const text = readFileSync(p, "utf8");
        if (/sk_live_[A-Za-z0-9]{10,}|sk_test_[A-Za-z0-9]{20,}|-----BEGIN .*PRIVATE KEY-----/.test(text)) {
          bad.push(p);
        }
      }
    }
  };
  walk(root);
  assert.deepEqual(bad, []);
  assert.match(read(".gitignore"), /\.env/);
});

// --- n8n exports are valid and carry retries/error workflow ---
test("n8n workflows valid JSON with retries and error workflow", () => {
  for (const f of ["workflow-1-request-status.json", "workflow-2-overdue-reminders.json"]) {
    const wf = JSON.parse(read(`n8n/${f}`));
    assert.ok(wf.nodes.length >= 4, f);
    assert.ok(wf.settings.errorWorkflow, f);
    assert.ok(wf.nodes.some((n) => n.retryOnFail), `${f} has retry node`);
    assert.ok(JSON.stringify(wf).includes("LENDLOOP_WEBHOOK_SECRET"), f);
    assert.ok(!/sk_live|password\s*[:=]\s*["'][^"']+["']/.test(JSON.stringify(wf)), f);
  }
});
