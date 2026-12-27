# LendLoop — Neighbourhood Tool Library

A full-stack take-home: neighbours list tools, request to borrow them, owners
approve/decline, loans are returned on time with gentle automated reminders.

**Stack:** Next.js (App Router) + TypeScript · Clerk auth · Convex backend ·
n8n automation. Built backend-first: schema, RBAC and integration contracts
were designed before the UI.

> **Demo mode:** with no keys configured the app runs fully in the browser
> with seeded data and a demo-user switcher (user / owner / admin), mirroring
> the same business rules. Add Clerk + Convex keys for the live backend.

## Run locally

```bash
npm install
npm run dev          # http://localhost:3000 (demo mode)
npm test             # security/RBAC/HMAC/idempotency checks
npm run typecheck
npm run build
```

### Live mode (Clerk + Convex)

1. Create a Clerk app; enable the **Convex JWT template** in Clerk.
2. `npx convex dev` — creates a deployment and generates `convex/_generated`.
3. Copy `.env.example` to `.env.local` and fill:
   `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`,
   `NEXT_PUBLIC_CONVEX_URL`.
4. In the **Convex dashboard** set env vars:
   `CLERK_JWT_ISSUER_DOMAIN` (Clerk issuer URL),
   `ADMIN_EMAILS` (comma-separated; these users become admin on first sign-in),
   `N8N_WEBHOOK_SECRET` (long random string, shared only with n8n).
5. Restart `npm run dev`. Sign in — your user row is created automatically.

## Architecture

```
Browser (Next.js) ── Clerk session JWT ──▶ Convex (queries/mutations)
                                              │  server-enforced RBAC
                                              │  schema: users/tools/
                                              │  borrowRequests/webhookEvents
n8n ◀── signed webhook (status) ──────────────┤
n8n ── signed POST /n8n/overdue-loans ───────▶│  convex/http.ts
n8n ── signed POST /n8n/reminder-ack ────────▶│  idempotent write-back
```

### Backend design

- **Tables:** `users` (clerkId, role, trustedLender), `tools`
  (owner, category, status available/on_loan/removed), `borrowRequests`
  (borrower, owner, status pending/approved/declined/returned, dueDate),
  `webhookEvents` (idempotency ledger for n8n write-backs).
- **RBAC is server-enforced.** The client never sends a role. Every mutation
  resolves the Clerk identity (`ctx.auth`), loads the user row, and checks
  the stored role (`convex/lib/auth.ts`). Admin-only: user list,
  trusted-lender, role changes, all-loans, tool moderation.
- **Negative rules** (all enforced in Convex, mirrored in demo mode):
  cannot borrow your own tool; borrower cannot approve/decline their own
  request; only owner/admin decides; one pending request per borrower/tool;
  loan length 1–30 days; tool cannot be removed while on loan; admins cannot
  demote themselves.
- **Public catalogue** is read-only and never exposes removed tools or
  private user fields — only owner display name + trusted badge.
- **Validation:** category allowlist, trimmed length caps on all text inputs,
  typed Convex validators on every argument.

### n8n workflows (`n8n/`)

Import the three JSON files into n8n, then:

1. Create an **SMTP credential** and replace the placeholder credential ids.
2. Set n8n env: `LENDLOOP_WEBHOOK_SECRET` (same value as Convex),
   `CONVEX_SITE_URL` (your `https://<deployment>.convex.site`),
   `LENDLOOP_ADMIN_EMAIL`.
3. Import the error workflow first; paste its id into the other two
   workflows' `errorWorkflow` setting.

- **Workflow 1 — request-status notifications:** Convex → n8n webhook.
  Verifies `x-lendloop-signature` (HMAC-SHA256 over the raw body,
  timing-safe compare), emails the borrower. Email node retries 3×.
- **Workflow 2 — daily overdue reminders:** 09:00 schedule → signed
  `POST /n8n/overdue-loans` → email each borrower → signed idempotent
  `POST /n8n/reminder-ack` write-back. Event ids are
  `reminder-<requestId>-<date>`, so retries never double-remind or
  double-record. HTTP nodes retry 3× with backoff.
- **Error workflow:** any failure emails the admin with workflow + error.

Secrets live only in Convex env + n8n env/credentials — never in this repo
(verified by `npm test`).

## Security & data minimisation

- Role/ownership checks on the server for every mutation; UI hiding is only
  cosmetic.
- Webhooks authenticated with HMAC-SHA256 + timing-safe comparison;
  unsigned/tampered calls get `401`.
- Idempotent write-backs via the `webhookEvents` ledger.
- n8n payloads carry only what a notification needs (name, email, tool
  title, status/due date) — no addresses, no full user records.
- No secrets committed; `.env*` gitignored; `.env.example` has placeholders.

### Healthcare note

Fluence trains mental-health clinicians, so the same habits matter there:
least-privilege access (RBAC), audit-friendly event ledgers, minimised data
in third-party automation, signed webhooks, and secrets kept out of code.
In a clinical product I would additionally require encryption at rest,
access logging, data-retention limits, and a BAA-covered vendor review
before any patient data touched a workflow tool like n8n.

## Production notes / next steps

- Deploy Next.js to Vercel/Cloudflare; Convex + Clerk are hosted.
- Add image uploads (Convex file storage), ratings after return, and a
  Convex cron as a fallback if n8n is down.
- Rate-limit public queries and add pagination as the catalogue grows.
- Move the status-notification trigger into a Convex action so it fires
  transactionally with the decision mutation.

## Project structure

```
app/            Next.js App Router entry + global styles
components/     LendLoopApp (shared UI), DemoApp, LiveApp, Providers
lib/            shared types + demo seed/rules mirror
convex/         schema, auth/RBAC, users/tools/requests, http webhooks
n8n/            importable workflow JSON (2 + error workflow)
tests/          security test suite (node --test)
```
