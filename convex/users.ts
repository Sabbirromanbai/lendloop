import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin, requireUser } from "./lib/auth";

/**
 * Create/sync the Convex user row from the Clerk identity.
 * First user listed in ADMIN_EMAILS (Convex env) becomes admin; everyone
 * else starts as "user". Role is never accepted from the client.
 */
export const ensureUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("UNAUTHENTICATED");
    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q: any) => q.eq("clerkId", identity.subject))
      .unique();
    if (existing) return existing._id;
    const email = (identity.email ?? "").toLowerCase();
    const admins = (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      email,
      name: identity.name ?? email.split("@")[0] ?? "Neighbour",
      role: admins.includes(email) ? "admin" : "user",
      trustedLender: false,
      createdAt: Date.now(),
    });
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    return await ctx.db
      .query("users")
      .withIndex("by_clerk", (q: any) => q.eq("clerkId", identity.subject))
      .unique();
  },
});

/** Admin only: list users for the trusted-lender panel. */
export const listUsers = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.db.query("users").collect();
  },
});

/** Admin only: mark/unmark a trusted lender. */
export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await ctx.db.patch(args.userId, { trustedLender: args.trusted });
  },
});

/** Admin only: promote/demote. Admins cannot demote themselves (lockout guard). */
export const setRole = mutation({
  args: { userId: v.id("users"), role: v.union(v.literal("admin"), v.literal("user")) },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    if (admin._id === args.userId && args.role !== "admin") {
      throw new Error("FORBIDDEN: cannot demote yourself");
    }
    await ctx.db.patch(args.userId, { role: args.role });
  },
});
