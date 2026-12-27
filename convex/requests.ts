import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin, requireUser } from "./lib/auth";

const DAY = 24 * 60 * 60 * 1000;

async function enrich(ctx: any, requests: any[]) {
  return await Promise.all(
    requests.map(async (r: any) => {
      const tool = await ctx.db.get(r.toolId);
      const borrower = await ctx.db.get(r.borrowerId);
      const owner = await ctx.db.get(r.ownerId);
      return {
        ...r,
        toolTitle: tool?.title ?? "(removed tool)",
        borrowerName: borrower?.name ?? "Neighbour",
        ownerName: owner?.name ?? "Neighbour",
        overdue: r.status === "approved" && r.dueDate < Date.now(),
      };
    }),
  );
}

/**
 * Create a borrow request.
 * Negative rules enforced server-side:
 * - cannot borrow your own tool
 * - tool must be available
 * - one pending request per borrower per tool (duplicate guard)
 * - due date must be 1..30 days out
 */
export const createRequest = mutation({
  args: { toolId: v.id("tools"), message: v.string(), days: v.number() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.status === "removed") throw new Error("NOT_FOUND: tool");
    if (tool.ownerId === user._id) throw new Error("FORBIDDEN: cannot borrow your own tool");
    if (tool.status !== "available") throw new Error("CONFLICT: tool is not available");
    if (!Number.isInteger(args.days) || args.days < 1 || args.days > 30) {
      throw new Error("VALIDATION: days must be 1-30");
    }
    const message = args.message.trim().slice(0, 300);
    const mine = await ctx.db
      .query("borrowRequests")
      .withIndex("by_borrower", (q: any) => q.eq("borrowerId", user._id))
      .collect();
    if (mine.some((r: any) => r.toolId === args.toolId && r.status === "pending")) {
      throw new Error("CONFLICT: you already have a pending request for this tool");
    }
    return await ctx.db.insert("borrowRequests", {
      toolId: args.toolId,
      borrowerId: user._id,
      ownerId: tool.ownerId,
      message,
      status: "pending",
      dueDate: Date.now() + args.days * DAY,
      createdAt: Date.now(),
    });
  },
});

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const rows = await ctx.db
      .query("borrowRequests")
      .withIndex("by_borrower", (q: any) => q.eq("borrowerId", user._id))
      .collect();
    return await enrich(ctx, rows);
  },
});

export const incomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const rows = await ctx.db
      .query("borrowRequests")
      .withIndex("by_owner", (q: any) => q.eq("ownerId", user._id))
      .collect();
    return await enrich(ctx, rows);
  },
});

/**
 * Approve/decline. Only the tool owner (or an admin) may decide, and never
 * the borrower — so nobody can approve their own request.
 */
export const decideRequest = mutation({
  args: {
    requestId: v.id("borrowRequests"),
    decision: v.union(v.literal("approved"), v.literal("declined")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const request = await ctx.db.get(args.requestId);
    if (!request) throw new Error("NOT_FOUND: request");
    if (request.borrowerId === user._id) {
      throw new Error("FORBIDDEN: cannot decide your own request");
    }
    if (request.ownerId !== user._id && user.role !== "admin") {
      throw new Error("FORBIDDEN: only the tool owner or an admin can decide");
    }
    if (request.status !== "pending") throw new Error("CONFLICT: already decided");
    await ctx.db.patch(args.requestId, {
      status: args.decision,
      decidedAt: Date.now(),
    });
    if (args.decision === "approved") {
      await ctx.db.patch(request.toolId, { status: "on_loan" });
    }
    // n8n Workflow 1 is triggered from the client-facing status change via
    // the signed webhook contract documented in n8n/README (see http.ts).
    return { status: args.decision };
  },
});

/** Mark returned: owner, borrower, or admin. Frees the tool. */
export const markReturned = mutation({
  args: { requestId: v.id("borrowRequests") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const request = await ctx.db.get(args.requestId);
    if (!request) throw new Error("NOT_FOUND: request");
    const allowed =
      request.ownerId === user._id ||
      request.borrowerId === user._id ||
      user.role === "admin";
    if (!allowed) throw new Error("FORBIDDEN: not part of this loan");
    if (request.status !== "approved") throw new Error("CONFLICT: loan is not active");
    await ctx.db.patch(args.requestId, { status: "returned", returnedAt: Date.now() });
    await ctx.db.patch(request.toolId, { status: "available" });
  },
});

/** Admin only: all loans across the neighbourhood. */
export const allLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const rows = await ctx.db.query("borrowRequests").collect();
    return await enrich(ctx, rows);
  },
});

/** Internal: overdue approved loans for the n8n daily reminder workflow. */
export const overdueLoans = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("borrowRequests")
      .withIndex("by_status", (q: any) => q.eq("status", "approved"))
      .collect();
    const overdue = rows.filter((r: any) => r.dueDate < Date.now());
    return await Promise.all(
      overdue.map(async (r: any) => {
        const tool = await ctx.db.get(r.toolId);
        const borrower = await ctx.db.get(r.borrowerId);
        // Data minimisation: only what a reminder needs. No addresses,
        // no full user records leave Convex.
        return {
          requestId: r._id,
          toolTitle: tool?.title ?? "tool",
          borrowerEmail: borrower?.email ?? "",
          borrowerName: borrower?.name ?? "Neighbour",
          dueDate: r.dueDate,
        };
      }),
    );
  },
});

/**
 * Internal idempotent write-back from n8n: records the event once.
 * Returns { duplicate: true } on retry so n8n can stop safely.
 */
export const recordReminder = internalMutation({
  args: { eventId: v.string(), requestId: v.id("borrowRequests") },
  handler: async (ctx, args) => {
    const seen = await ctx.db
      .query("webhookEvents")
      .withIndex("by_event", (q: any) => q.eq("eventId", args.eventId))
      .unique();
    if (seen) return { duplicate: true };
    await ctx.db.insert("webhookEvents", {
      eventId: args.eventId,
      type: "overdue_reminder_sent",
      requestId: args.requestId,
      receivedAt: Date.now(),
    });
    await ctx.db.patch(args.requestId, { lastReminderAt: Date.now() });
    return { duplicate: false };
  },
});
