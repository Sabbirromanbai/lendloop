"use client";
import { useMemo, useState } from "react";
import {
  BadgeCheck, CalendarClock, Check, Hammer, HandHeart, Inbox, LayoutGrid,
  PackageOpen, Plus, RotateCcw, ShieldCheck, Sparkles, Trash2, X,
} from "lucide-react";
import { CATEGORIES, type LendLoopActions, type LendLoopData } from "@/lib/types";

const fmtDate = (ts: number) =>
  new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export default function LendLoopApp({
  data, actions, authSlot,
}: {
  data: LendLoopData;
  actions: LendLoopActions;
  authSlot?: React.ReactNode;
}) {
  const [category, setCategory] = useState("All");
  const [tab, setTab] = useState<"browse" | "mine" | "requests" | "admin">("browse");
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({ title: "", description: "", category: "Power tools", condition: "Good" });
  const [borrow, setBorrow] = useState<{ toolId: string; message: string; days: number } | null>(null);

  const tools = useMemo(
    () => data.tools.filter((t) => category === "All" || t.category === category),
    [data.tools, category],
  );
  const pendingIncoming = data.incoming.filter((r) => r.status === "pending").length;
  const isAdmin = data.me?.role === "admin";

  async function run(fn: () => Promise<void>, ok: string) {
    try { await fn(); setNotice(ok); }
    catch (e) { setNotice(e instanceof Error ? e.message : "Something went wrong"); }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand"><span className="brandMark"><HandHeart size={22} /></span> LendLoop</div>
        <nav className="tabs" aria-label="Main">
          <button className={tab === "browse" ? "on" : ""} onClick={() => setTab("browse")}><LayoutGrid size={16} /> Browse</button>
          <button className={tab === "mine" ? "on" : ""} onClick={() => setTab("mine")}><PackageOpen size={16} /> My listings</button>
          <button className={tab === "requests" ? "on" : ""} onClick={() => setTab("requests")}>
            <Inbox size={16} /> Requests{pendingIncoming > 0 && <span className="pill">{pendingIncoming}</span>}
          </button>
          {isAdmin && (
            <button className={tab === "admin" ? "on" : ""} onClick={() => setTab("admin")}><ShieldCheck size={16} /> Admin</button>
          )}
        </nav>
        <div className="authBox">
          {data.demo && data.me && (
            <label className="demoSwitch">
              Demo as
              <select
                value={data.me.id}
                onChange={(e) => actions.switchDemoUser?.(e.target.value)}
                aria-label="Switch demo user"
              >
                {data.users.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                ))}
              </select>
            </label>
          )}
          {authSlot}
          {data.me && <span className="meChip">{data.me.name} · {data.me.role}</span>}
        </div>
      </header>

      {data.demo && (
        <p className="demoBanner">
          <Sparkles size={15} /> Demo mode — no Clerk/Convex keys configured, so data lives in your
          browser session. Add keys (see README) for the live backend. Try switching demo users above
          to see owner, borrower and admin views.
        </p>
      )}
      {notice && <p className="notice" role="status">{notice}<button onClick={() => setNotice(null)} aria-label="Dismiss"><X size={14} /></button></p>}

      {tab === "browse" && (
        <>
          <section className="hero">
            <div>
              <p className="eyebrow">Neighbourhood tool library</p>
              <h1>Borrow the drill.<br />Return the favour.</h1>
              <p className="lede">
                LendLoop helps neighbours lend tools safely — clear requests, due dates,
                gentle reminders, and trusted lenders verified by admins.
              </p>
              <div className="heroStats">
                <span><strong>{data.tools.filter((t) => t.status === "available").length}</strong> available now</span>
                <span><strong>{data.tools.length}</strong> tools listed</span>
                <span><strong>{data.users.filter((u) => u.trustedLender).length}</strong> trusted lenders</span>
              </div>
            </div>
            <div className="heroCard" aria-hidden>
              <Hammer size={44} />
              <p>“I needed a ladder for one afternoon. Rahim lent his, I returned it with mangoes.”</p>
              <small>— how LendLoop is meant to feel</small>
            </div>
          </section>

          <section className="steps" aria-label="How it works">
            <div className="step"><span className="stepNum">1</span><div><strong>Find a tool nearby</strong><span>Browse what neighbours are lending, filtered by category.</span></div></div>
            <div className="step"><span className="stepNum">2</span><div><strong>Request and agree</strong><span>Pick your days. The owner approves or declines — no guesswork.</span></div></div>
            <div className="step"><span className="stepNum">3</span><div><strong>Return on time</strong><span>Due dates and gentle reminders keep every loan on track.</span></div></div>
          </section>

          <div className="sectionHead">
            <h2>Available near you</h2>
            <p>{tools.length} of {data.tools.length} tools shown</p>
          </div>
          <div className="chips" role="tablist" aria-label="Categories">
            {CATEGORIES.map((c) => (
              <button key={c} className={category === c ? "chip on" : "chip"} onClick={() => setCategory(c)}>{c}</button>
            ))}
          </div>

          <section className="grid">
            {tools.map((t) => (
              <article key={t.id} className="card">
                <div className="cardTop">
                  <span className="cat">{t.category}</span>
                  <span className={t.status === "available" ? "status ok" : "status busy"}>
                    {t.status === "available" ? "Available" : "On loan"}
                  </span>
                </div>
                <h3>{t.title}</h3>
                <p>{t.description}</p>
                <p className="meta">
                  {t.ownerName}
                  {t.ownerTrusted && <span className="trusted"><BadgeCheck size={14} /> Trusted lender</span>}
                  · Condition: {t.condition}
                </p>
                {data.me && t.ownerId !== data.me.id && t.status === "available" && (
                  borrow?.toolId === t.id ? (
                    <form
                      className="borrowForm"
                      onSubmit={(e) => {
                        e.preventDefault();
                        run(() => actions.createRequest(t.id, borrow.message, borrow.days), "Request sent to the owner.");
                        setBorrow(null);
                      }}
                    >
                      <input
                        placeholder="Message to owner (optional)"
                        value={borrow.message}
                        onChange={(e) => setBorrow({ ...borrow, message: e.target.value })}
                      />
                      <label>Days
                        <input
                          type="number" min={1} max={30} value={borrow.days}
                          onChange={(e) => setBorrow({ ...borrow, days: Number(e.target.value) })}
                        />
                      </label>
                      <button className="primary" type="submit">Send request</button>
                      <button type="button" onClick={() => setBorrow(null)}>Cancel</button>
                    </form>
                  ) : (
                    <button className="primary" onClick={() => setBorrow({ toolId: t.id, message: "", days: 3 })}>
                      Request to borrow
                    </button>
                  )
                )}
                {data.me && t.ownerId === data.me.id && <p className="meta">This is your listing.</p>}
                {!data.me && <p className="meta">Sign in to request this tool.</p>}
              </article>
            ))}
            {tools.length === 0 && <p className="empty">No tools in this category yet — be the first to list one.</p>}
          </section>
        </>
      )}

      {tab === "mine" && (
        <section className="panel">
          <h2>My listings</h2>
          {!data.me && <p>Sign in to list a tool.</p>}
          {data.me && (
            <>
              <form
                className="listForm"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(() => actions.createTool(form), "Tool listed. Neighbours can now request it.");
                  setForm({ title: "", description: "", category: "Power tools", condition: "Good" });
                }}
              >
                <input required maxLength={80} placeholder="Tool title, e.g. Cordless drill" value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })} />
                <input required maxLength={500} placeholder="Short description" value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })} />
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.filter((c) => c !== "All").map((c) => <option key={c}>{c}</option>)}
                </select>
                <input required maxLength={60} placeholder="Condition" value={form.condition}
                  onChange={(e) => setForm({ ...form, condition: e.target.value })} />
                <button className="primary" type="submit"><Plus size={16} /> List tool</button>
              </form>
              <ul className="rows">
                {data.myTools.map((t) => (
                  <li key={t.id}>
                    <div><strong>{t.title}</strong><small>{t.category} · {t.status.replace("_", " ")}</small></div>
                    <button
                      className="danger" disabled={t.status === "on_loan"}
                      title={t.status === "on_loan" ? "Cannot remove while on loan" : "Remove listing"}
                      onClick={() => run(() => actions.removeTool(t.id), "Listing removed.")}
                    ><Trash2 size={15} /> Remove</button>
                  </li>
                ))}
                {data.myTools.length === 0 && <li className="empty">You have not listed anything yet.</li>}
              </ul>
            </>
          )}
        </section>
      )}

      {tab === "requests" && (
        <section className="panel">
          <h2>Incoming requests</h2>
          <ul className="rows">
            {data.incoming.map((r) => (
              <li key={r.id}>
                <div>
                  <strong>{r.toolTitle}</strong>
                  <small>{r.borrowerName} · due {fmtDate(r.dueDate)} · {r.status}{r.overdue ? " · OVERDUE" : ""}</small>
                  {r.message && <small>“{r.message}”</small>}
                </div>
                <div className="rowActions">
                  {r.status === "pending" && (
                    <>
                      <button className="primary" onClick={() => run(() => actions.decide(r.id, "approved"), "Approved. Borrower notified via n8n workflow.")}><Check size={15} /> Approve</button>
                      <button onClick={() => run(() => actions.decide(r.id, "declined"), "Declined. Borrower notified.")}><X size={15} /> Decline</button>
                    </>
                  )}
                  {r.status === "approved" && (
                    <button className="primary" onClick={() => run(() => actions.markReturned(r.id), "Marked returned. Tool is available again.")}>
                      <RotateCcw size={15} /> Mark returned
                    </button>
                  )}
                </div>
              </li>
            ))}
            {data.incoming.length === 0 && <li className="empty">No one has requested your tools yet.</li>}
          </ul>

          <h2>My borrow requests</h2>
          <ul className="rows">
            {data.myRequests.map((r) => (
              <li key={r.id}>
                <div>
                  <strong>{r.toolTitle}</strong>
                  <small>from {r.ownerName} · due {fmtDate(r.dueDate)} · {r.status}{r.overdue ? " · OVERDUE — please return" : ""}</small>
                </div>
                {r.status === "approved" && (
                  <button className="primary" onClick={() => run(() => actions.markReturned(r.id), "Returned. Thank you!")}>
                    <RotateCcw size={15} /> I returned it
                  </button>
                )}
              </li>
            ))}
            {data.myRequests.length === 0 && <li className="empty">You have not borrowed anything yet.</li>}
          </ul>
        </section>
      )}

      {tab === "admin" && isAdmin && (
        <section className="panel">
          <h2><ShieldCheck size={20} /> Admin</h2>
          <h3>Trusted lenders</h3>
          <ul className="rows">
            {data.users.map((u) => (
              <li key={u.id}>
                <div><strong>{u.name}</strong><small>{u.email} · {u.role}</small></div>
                <button onClick={() => run(() => actions.setTrusted(u.id, !u.trustedLender), u.trustedLender ? "Trusted badge removed." : "Marked as trusted lender.")}>
                  {u.trustedLender ? "Remove trusted" : "Mark trusted"}
                </button>
              </li>
            ))}
          </ul>
          <h3>All tools (moderation)</h3>
          <ul className="rows">
            {data.tools.map((t) => (
              <li key={t.id}>
                <div><strong>{t.title}</strong><small>{t.ownerName} · {t.status.replace("_", " ")}</small></div>
                <button className="danger" disabled={t.status === "on_loan"}
                  onClick={() => run(() => actions.removeTool(t.id), "Tool removed by admin.")}>
                  <Trash2 size={15} /> Remove
                </button>
              </li>
            ))}
          </ul>
          <h3><CalendarClock size={18} /> All loans</h3>
          <ul className="rows">
            {data.allLoans.map((r) => (
              <li key={r.id}>
                <div>
                  <strong>{r.toolTitle}</strong>
                  <small>{r.borrowerName} ← {r.ownerName} · due {fmtDate(r.dueDate)} · {r.status}{r.overdue ? " · OVERDUE" : ""}</small>
                </div>
              </li>
            ))}
            {data.allLoans.length === 0 && <li className="empty">No loans yet.</li>}
          </ul>
        </section>
      )}

      <footer className="footer">
        LendLoop — built with Next.js, Clerk, Convex and n8n. Backend rules are enforced
        server-side; the UI only reflects them.
      </footer>
    </main>
  );
}
