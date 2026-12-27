// Stub replaced by Convex codegen. See server.ts note.
export const api: any = new Proxy({}, { get: (_t, p) => new Proxy({}, { get: (_t2, p2) => `${String(p)}:${String(p2)}` }) });
export const internal: any = api;
