// Clerk JWT verification for Convex. Set CLERK_JWT_ISSUER_DOMAIN in the
// Convex dashboard (Clerk -> JWT templates -> "convex" template issuer).
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN,
      applicationID: "convex",
    },
  ],
};
