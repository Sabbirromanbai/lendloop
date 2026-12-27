import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * LendLoop backend design (backend-first).
 *
 * Trust boundary: the client never sends a role. Every mutation resolves the
 * Clerk identity server-side (ctx.auth), loads the user row, and checks the
 * role stored in Convex. Admin-only and owner-only actions re-check here, so
 * a tampered client cannot escalate privileges.
 */
export default defineSchema({
  users: defineTable({
    clerkId: v.string(), // Clerk subject (sub) — the only client-linked id
    email: v.string(),
    name: v.string(),
    role: v.union(v.literal("admin"), v.literal("user")),
    trustedLender: v.boolean(),
    createdAt: v.number(),
  }).index("by_clerk", ["clerkId"]),

  tools: defineTable({
    ownerId: v.id("users"),
    title: v.string(),
    description: v.string(),
    category: v.string(),
    condition: v.string(),
    status: v.union(
      v.literal("available"),
      v.literal("on_loan"),
      v.literal("removed"),
    ),
    createdAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_status", ["status"])
    .index("by_category", ["category"]),

  borrowRequests: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    ownerId: v.id("users"), // denormalised for owner inbox queries
    message: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("declined"),
      v.literal("returned"),
    ),
    dueDate: v.number(),
    createdAt: v.number(),
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
    lastReminderAt: v.optional(v.number()),
  })
    .index("by_borrower", ["borrowerId"])
    .index("by_owner", ["ownerId"])
    .index("by_tool", ["toolId"])
    .index("by_status", ["status"]),

  // Idempotency ledger for n8n write-backs: one row per external event id.
  // A retried webhook finds its eventId here and becomes a no-op.
  webhookEvents: defineTable({
    eventId: v.string(),
    type: v.string(),
    requestId: v.optional(v.id("borrowRequests")),
    receivedAt: v.number(),
  }).index("by_event", ["eventId"]),
});
