// Minimal local stubs so `tsc` passes before first `npx convex dev`.
// Running Convex codegen replaces this folder with real generated types.
import { actionGeneric, httpActionGeneric, mutationGeneric, queryGeneric } from "convex/server";

export type QueryCtx = {
  auth: { getUserIdentity: () => Promise<any> };
  db: any;
};
export type MutationCtx = QueryCtx & { scheduler: any };
export type ActionCtx = QueryCtx & {
  runQuery: (ref: any, args: any) => Promise<any>;
  runMutation: (ref: any, args: any) => Promise<any>;
};

type Handler<Ctx> = (ctx: Ctx, args: any) => Promise<any> | any;
const wrap = (fn: any) => (def: { args: any; handler: Handler<any> }) => fn(def);

export const query = wrap(queryGeneric);
export const mutation = wrap(mutationGeneric);
export const action = wrap(actionGeneric);
export const internalQuery = wrap(queryGeneric);
export const internalMutation = wrap(mutationGeneric);
export const internalAction = wrap(actionGeneric);
export const httpAction = (handler: (ctx: ActionCtx, req: Request) => Promise<Response>) =>
  httpActionGeneric(handler as never);
