import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin, requireUser } from "./lib/auth";

export const CATEGORIES = [
  "Power tools", "Garden", "Kitchen", "Cleaning", "Outdoor", "Events", "Other",
] as const;

function clean(value: string, field: string, max: number): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`VALIDATION: ${field} is required`);
  if (trimmed.length > max) throw new Error(`VALIDATION: ${field} too long`);
  return trimmed;
}

/** Public, read-only catalogue. No auth needed; removed tools never leak. */
export const listPublic = query({
  args: { category: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const tools = await ctx.db.query("tools").collect();
    const visible = tools.filter((t: any) => t.status !== "removed");
    const filtered = args.category && args.category !== "All"
      ? visible.filter((t: any) => t.category === args.category)
      : visible;
    return await Promise.all(
      filtered.map(async (t: any) => {
        const owner = await ctx.db.get(t.ownerId);
        return {
          ...t,
          ownerName: owner?.name ?? "Neighbour",
          ownerTrusted: owner?.trustedLender ?? false,
        };
      }),
    );
  },
});

export const myListings = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return await ctx.db
      .query("tools")
      .withIndex("by_owner", (q: any) => q.eq("ownerId", user._id))
      .collect();
  },
});

export const createTool = mutation({
  args: {
    title: v.string(),
    description: v.string(),
    category: v.string(),
    condition: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    if (!(CATEGORIES as readonly string[]).includes(args.category)) {
      throw new Error("VALIDATION: unknown category");
    }
    return await ctx.db.insert("tools", {
      ownerId: user._id,
      title: clean(args.title, "title", 80),
      description: clean(args.description, "description", 500),
      category: args.category,
      condition: clean(args.condition, "condition", 60),
      status: "available",
      createdAt: Date.now(),
    });
  },
});

/** Owner can remove own listing; admin can remove any (moderation). */
export const removeTool = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new Error("NOT_FOUND: tool");
    if (tool.ownerId !== user._id && user.role !== "admin") {
      throw new Error("FORBIDDEN: only the owner or an admin can remove this");
    }
    if (tool.status === "on_loan") {
      throw new Error("CONFLICT: tool is currently on loan");
    }
    await ctx.db.patch(args.toolId, { status: "removed" });
  },
});

/** Admin only: every tool including removed, for moderation. */
export const adminListTools = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.db.query("tools").collect();
  },
});
