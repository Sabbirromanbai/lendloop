import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

/**
 * n8n integration contracts (backend-first design).
 *
 * Auth: every call carries `x-lendloop-signature: sha256=<hex>` =
 * HMAC-SHA256(rawBody, N8N_WEBHOOK_SECRET). Secret lives only in Convex env
 * + n8n credentials — never in the repo or the browser.
 *
 * 1) POST /n8n/overdue-loans   (n8n daily schedule -> Convex)
 *    Body: {"eventId":"..."}  Returns overdue loans (minimised fields).
 * 2) POST /n8n/reminder-ack    (n8n -> Convex write-back)
 *    Body: {"eventId":"...","requestId":"..."}  Idempotent via eventId.
 *
 * Request-status notifications (Workflow 1) flow the other way: Convex ->
 * n8n webhook, signed the same way; see n8n/workflow-1-request-status.json.
 */
async function verifySignature(req: Request, rawBody: string): Promise<boolean> {
  const secret = process.env.N8N_WEBHOOK_SECRET;
  if (!secret) return false;
  const header = req.headers.get("x-lendloop-signature") ?? "";
  const provided = header.replace(/^sha256=/, "");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const expected = [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  if (provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

const http = httpRouter();

http.route({
  path: "/n8n/overdue-loans",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const raw = await req.text();
    if (!(await verifySignature(req, raw))) {
      return new Response(JSON.stringify({ error: "bad signature" }), { status: 401 });
    }
    const loans = await ctx.runQuery(internal.requests.overdueLoans, {});
    return new Response(JSON.stringify({ loans }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }),
});

http.route({
  path: "/n8n/reminder-ack",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const raw = await req.text();
    if (!(await verifySignature(req, raw))) {
      return new Response(JSON.stringify({ error: "bad signature" }), { status: 401 });
    }
    let body: { eventId?: string; requestId?: string };
    try { body = JSON.parse(raw); } catch {
      return new Response(JSON.stringify({ error: "invalid json" }), { status: 400 });
    }
    if (!body.eventId || !body.requestId) {
      return new Response(JSON.stringify({ error: "eventId and requestId required" }), { status: 400 });
    }
    const result = await ctx.runMutation(internal.requests.recordReminder, {
      eventId: body.eventId,
      requestId: body.requestId as never,
    });
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }),
});

export default http;
