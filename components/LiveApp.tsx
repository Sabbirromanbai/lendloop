"use client";
import { useEffect } from "react";
import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import LendLoopApp from "./LendLoopApp";
import type { LendLoopActions, LendLoopData } from "@/lib/types";

/** Live implementation: Clerk identity + Convex queries/mutations. */
export default function LiveApp() {
  const { isSignedIn } = useAuth();
  const ensureUser = useMutation(api.users.ensureUser);
  useEffect(() => { if (isSignedIn) { void ensureUser({}); } }, [isSignedIn, ensureUser]);

  const meRaw = useQuery(api.users.me, isSignedIn ? {} : "skip");
  const toolsRaw = useQuery(api.tools.listPublic, {});
  const myToolsRaw = useQuery(api.tools.myListings, isSignedIn ? {} : "skip");
  const myReqRaw = useQuery(api.requests.myRequests, isSignedIn ? {} : "skip");
  const incomingRaw = useQuery(api.requests.incomingRequests, isSignedIn ? {} : "skip");
  const isAdmin = meRaw?.role === "admin";
  const usersRaw = useQuery(api.users.listUsers, isAdmin ? {} : "skip");
  const loansRaw = useQuery(api.requests.allLoans, isAdmin ? {} : "skip");

  const createTool = useMutation(api.tools.createTool);
  const removeTool = useMutation(api.tools.removeTool);
  const createRequest = useMutation(api.requests.createRequest);
  const decide = useMutation(api.requests.decideRequest);
  const markReturned = useMutation(api.requests.markReturned);
  const setTrusted = useMutation(api.users.setTrustedLender);

  const mapTool = (t: any) => ({
    id: t._id, ownerId: t.ownerId, ownerName: t.ownerName ?? meRaw?.name ?? "Neighbour",
    ownerTrusted: t.ownerTrusted ?? false, title: t.title, description: t.description,
    category: t.category, condition: t.condition, status: t.status,
  });
  const mapReq = (r: any) => ({
    id: r._id, toolId: r.toolId, toolTitle: r.toolTitle, borrowerId: r.borrowerId,
    borrowerName: r.borrowerName, ownerId: r.ownerId, ownerName: r.ownerName,
    message: r.message, status: r.status, dueDate: r.dueDate, overdue: r.overdue,
  });

  const data: LendLoopData = {
    demo: false,
    me: meRaw ? { id: meRaw._id, name: meRaw.name, email: meRaw.email, role: meRaw.role, trustedLender: meRaw.trustedLender } : null,
    tools: (toolsRaw ?? []).map(mapTool),
    myTools: (myToolsRaw ?? []).map(mapTool),
    myRequests: (myReqRaw ?? []).map(mapReq),
    incoming: (incomingRaw ?? []).map(mapReq),
    allLoans: (loansRaw ?? []).map(mapReq),
    users: (usersRaw ?? []).map((u: any) => ({ id: u._id, name: u.name, email: u.email, role: u.role, trustedLender: u.trustedLender })),
  };
  const actions: LendLoopActions = {
    createTool: async (t) => { await createTool(t); },
    removeTool: async (id) => { await removeTool({ toolId: id }); },
    createRequest: async (toolId, message, days) => { await createRequest({ toolId, message, days }); },
    decide: async (id, decision) => { await decide({ requestId: id, decision }); },
    markReturned: async (id) => { await markReturned({ requestId: id }); },
    setTrusted: async (userId, trusted) => { await setTrusted({ userId, trusted }); },
  };
  return (
    <LendLoopApp
      data={data}
      actions={actions}
      authSlot={isSignedIn ? <UserButton /> : <SignInButton mode="modal"><button className="primary">Sign in</button></SignInButton>}
    />
  );
}
