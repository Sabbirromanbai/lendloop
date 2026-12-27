"use client";
import { useMemo, useState } from "react";
import LendLoopApp from "./LendLoopApp";
import { seedDemo, type DemoState } from "@/lib/demo";
import type { BorrowRequest, LendLoopActions, LendLoopData } from "@/lib/types";

/** Demo implementation of the same rules the Convex backend enforces. */
export default function DemoApp() {
  const [state, setState] = useState<DemoState>(() => seedDemo());
  const me = state.users.find((u) => u.id === state.currentUserId) ?? null;

  const data: LendLoopData = useMemo(() => ({
    me,
    demo: true,
    users: state.users,
    tools: state.tools.filter((t) => t.status !== "removed"),
    myTools: state.tools.filter((t) => t.ownerId === me?.id && t.status !== "removed"),
    myRequests: state.requests.filter((r) => r.borrowerId === me?.id),
    incoming: state.requests.filter((r) => r.ownerId === me?.id),
    allLoans: me?.role === "admin" ? state.requests : [],
  }), [state, me]);

  const fail = (msg: string) => { throw new Error(msg); };
  const actions: LendLoopActions = {
    switchDemoUser: (id) => setState((s) => ({ ...s, currentUserId: id })),
    createTool: async (t) => {
      if (!me) fail("Sign in required");
      if (!t.title.trim() || !t.description.trim()) fail("Title and description are required");
      setState((s) => ({ ...s, tools: [...s.tools, {
        id: `t-${Date.now()}`, ownerId: me!.id, ownerName: me!.name, ownerTrusted: me!.trustedLender,
        ...t, status: "available" as const,
      }] }));
    },
    removeTool: async (id) => {
      const tool = state.tools.find((t) => t.id === id);
      if (!tool) fail("Tool not found");
      if (tool!.ownerId !== me?.id && me?.role !== "admin") fail("FORBIDDEN: only owner or admin can remove");
      if (tool!.status === "on_loan") fail("Cannot remove while on loan");
      setState((s) => ({ ...s, tools: s.tools.map((t) => t.id === id ? { ...t, status: "removed" as const } : t) }));
    },
    createRequest: async (toolId, message, days) => {
      const tool = state.tools.find((t) => t.id === toolId);
      if (!me || !tool) fail("Sign in required");
      if (tool!.ownerId === me!.id) fail("FORBIDDEN: cannot borrow your own tool");
      if (tool!.status !== "available") fail("Tool is not available");
      if (days < 1 || days > 30) fail("Days must be 1-30");
      if (state.requests.some((r) => r.toolId === toolId && r.borrowerId === me!.id && r.status === "pending")) {
        fail("You already have a pending request for this tool");
      }
      const req: BorrowRequest = {
        id: `r-${Date.now()}`, toolId, toolTitle: tool!.title,
        borrowerId: me!.id, borrowerName: me!.name,
        ownerId: tool!.ownerId, ownerName: tool!.ownerName,
        message: message.trim().slice(0, 300), status: "pending",
        dueDate: Date.now() + days * 86400000, overdue: false,
      };
      setState((s) => ({ ...s, requests: [...s.requests, req] }));
    },
    decide: async (id, decision) => {
      const r = state.requests.find((x) => x.id === id);
      if (!r) fail("Request not found");
      if (r!.borrowerId === me?.id) fail("FORBIDDEN: cannot decide your own request");
      if (r!.ownerId !== me?.id && me?.role !== "admin") fail("FORBIDDEN: only owner or admin can decide");
      if (r!.status !== "pending") fail("Already decided");
      setState((s) => ({
        ...s,
        requests: s.requests.map((x) => x.id === id ? { ...x, status: decision } : x),
        tools: decision === "approved"
          ? s.tools.map((t) => t.id === r!.toolId ? { ...t, status: "on_loan" as const } : t)
          : s.tools,
      }));
    },
    markReturned: async (id) => {
      const r = state.requests.find((x) => x.id === id);
      if (!r) fail("Request not found");
      if (![r!.ownerId, r!.borrowerId].includes(me?.id ?? "") && me?.role !== "admin") fail("FORBIDDEN: not part of this loan");
      if (r!.status !== "approved") fail("Loan is not active");
      setState((s) => ({
        ...s,
        requests: s.requests.map((x) => x.id === id ? { ...x, status: "returned" as const, overdue: false } : x),
        tools: s.tools.map((t) => t.id === r!.toolId ? { ...t, status: "available" as const } : t),
      }));
    },
    setTrusted: async (userId, trusted) => {
      if (me?.role !== "admin") fail("FORBIDDEN: admin role required");
      setState((s) => ({
        ...s,
        users: s.users.map((u) => u.id === userId ? { ...u, trustedLender: trusted } : u),
        tools: s.tools.map((t) => t.ownerId === userId ? { ...t, ownerTrusted: trusted } : t),
      }));
    },
  };
  return <LendLoopApp data={data} actions={actions} />;
}
