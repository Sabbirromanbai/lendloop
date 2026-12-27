import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";

type Ctx = QueryCtx | MutationCtx;

/** Resolve the signed-in user from the Clerk JWT. Throws if anonymous. */
export async function requireUser(ctx: Ctx): Promise<Doc<"users">> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("UNAUTHENTICATED: sign in required");
  const user = await ctx.db
    .query("users")
    .withIndex("by_clerk", (q: any) => q.eq("clerkId", identity.subject))
    .unique();
  if (!user) throw new Error("USER_NOT_SYNCED: call users.ensureUser first");
  return user;
}

/** Server-enforced RBAC: role comes from the DB row, never from args. */
export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") throw new Error("FORBIDDEN: admin role required");
  return user;
}
