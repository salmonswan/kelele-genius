"use client";

import { useEffect, useRef, useState } from "react";
import { collection, doc, getDoc, onSnapshot, orderBy, query, Timestamp } from "firebase/firestore";
import { toast } from "sonner";
import { Copy, Loader2 } from "lucide-react";
import { auth, db } from "@/lib/firebase/client";
import { displayState, type InviteDisplayState, type InviteStatus } from "@/lib/invites/decide";
import { FieldLabel } from "@/components/ui/field-label";

interface InviteRow {
  id: string;
  email: string;
  // A status Firestore did not write as one of the three known values is
  // still shown, as "Unknown", rather than an empty unstyled badge.
  status: InviteStatus | "unknown";
  createdAt: Date | null;
  expiresAt: Date;
  usedBy: string | null;
  usedAt: Date | null;
}

type RowDisplayState = InviteDisplayState | "unknown";

const STATE_LABEL: Record<RowDisplayState, string> = {
  waiting: "Waiting",
  used: "Used",
  expired: "Expired",
  cancelled: "Cancelled",
  unknown: "Unknown",
};

const STATE_CLASS: Record<RowDisplayState, string> = {
  waiting: "bg-kelele-orange-glow text-kelele-orange",
  used: "bg-kelele-green-glow text-kelele-green",
  expired: "bg-kelele-gray-light text-kelele-gray-mid",
  cancelled: "bg-kelele-gray-light text-kelele-gray-mid",
  unknown: "bg-kelele-gray-light text-kelele-gray-mid",
};

function rowStatus(v: unknown): InviteStatus | "unknown" {
  return v === "waiting" || v === "used" || v === "cancelled" ? v : "unknown";
}

function rowState(row: InviteRow, now: Date): RowDisplayState {
  if (row.status === "unknown") return "unknown";
  return displayState({ status: row.status, expiresAt: row.expiresAt }, now);
}

function toDate(v: unknown): Date | null {
  return v instanceof Timestamp ? v.toDate() : null;
}

function kampala(d: Date | null): string {
  return d
    ? d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Kampala" })
    : "";
}

async function callInviteApi(path: string, body?: unknown) {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error("Your session has expired. Sign in again.");
  const res = await fetch(path, {
    method: "POST",
    headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[invites] ${path} failed ${res.status}`, data);
    throw new Error(typeof data.error === "string" ? data.error : `Request failed (${res.status}).`);
  }
  return data;
}

export function InvitesPanel() {
  const [rows, setRows] = useState<InviteRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [justSent, setJustSent] = useState<{ email: string; code: string } | null>(null);
  const [usedByLabel, setUsedByLabel] = useState<Record<string, string>>({});
  const fetchedUsedBy = useRef<Set<string>>(new Set());
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const q = query(collection(db, "invites"), orderBy("createdAt", "desc"));
    return onSnapshot(
      q,
      (snap) => {
        setRows(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              email: typeof x.email === "string" ? x.email : "",
              status: rowStatus(x.status),
              createdAt: toDate(x.createdAt),
              expiresAt: toDate(x.expiresAt) ?? new Date(0),
              usedBy: typeof x.usedBy === "string" ? x.usedBy : null,
              usedAt: toDate(x.usedAt),
            };
          }),
        );
        setLoading(false);
        setLoadError(null);
      },
      (err) => {
        console.error("[invites] list failed", err);
        setLoadError("Could not load invites. Refresh the page to try again.");
        setLoading(false);
      },
    );
  }, []);

  // Expiry is worked out from the current time, not stored, so a row must
  // recheck it even when nothing else changes. Otherwise a row sitting open
  // in the background keeps showing "Waiting" with Resend/Cancel long after
  // the server would refuse that code.
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  // The uid the invite was used by is not something an admin can read at a
  // glance, so look up the account's name or email once per uid and fall
  // back to the raw uid if that read fails.
  useEffect(() => {
    for (const row of rows) {
      if (row.status !== "used" || !row.usedBy) continue;
      const uid = row.usedBy;
      if (fetchedUsedBy.current.has(uid)) continue;
      fetchedUsedBy.current.add(uid);
      (async () => {
        try {
          const snap = await getDoc(doc(db, "users", uid));
          const data = snap.data();
          const name = typeof data?.name === "string" ? data.name.trim() : "";
          const userEmail = typeof data?.email === "string" ? data.email.trim() : "";
          setUsedByLabel((prev) => ({ ...prev, [uid]: name || userEmail || uid }));
        } catch (err) {
          console.error(`[invites] could not look up user ${uid}`, err);
          setUsedByLabel((prev) => ({ ...prev, [uid]: uid }));
        }
      })();
    }
  }, [rows]);

  function setBusy(id: string, busy: boolean) {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      toast.error("Enter an email address.");
      return;
    }
    setSending(true);
    try {
      const data = await callInviteApi("/api/invites", { email: trimmed });
      setJustSent({ email: trimmed, code: data.code });
      setEmail("");
      toast.success(`Invite sent to ${trimmed}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The invite could not be sent.");
    } finally {
      setSending(false);
    }
  }

  async function cancel(id: string) {
    setBusy(id, true);
    try {
      await callInviteApi(`/api/invites/${id}/cancel`);
      toast.success("Invite cancelled.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel the invite.");
    } finally {
      setBusy(id, false);
    }
  }

  async function resend(row: InviteRow) {
    setBusy(row.id, true);
    try {
      const data = await callInviteApi(`/api/invites/${row.id}/resend`);
      setJustSent({ email: row.email, code: data.code });
      if (data.old === "failed") {
        toast.error(`New invite sent to ${row.email}, but the old code could not be cancelled. Cancel it by hand.`);
      } else {
        toast.success(`New invite sent to ${row.email}. The old code no longer works.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not resend the invite.");
    } finally {
      setBusy(row.id, false);
    }
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Code copied.");
    } catch (err) {
      console.error("[invites] copy failed", err);
      toast.error("Could not copy. Select the code and copy it by hand.");
    }
  }

  return (
    <div>
      <form onSubmit={send} className="max-w-[480px] bg-white rounded-xl border border-kelele-gray-border p-5">
        <FieldLabel htmlFor="invite-email">Creator email</FieldLabel>
        <div className="mt-1.5 flex gap-2">
          <input
            id="invite-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="flex-1 rounded-[10px] border border-kelele-gray-border px-3 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={sending}
            className="px-4 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark disabled:opacity-60 flex items-center gap-2"
          >
            {sending && <Loader2 size={16} className="animate-spin" />}
            Send invite
          </button>
        </div>
        {justSent && (
          <div className="mt-4 p-3 rounded-lg bg-kelele-pink-glow text-sm text-kelele-pink-dark">
            <p>
              Code for {justSent.email}. It is shown only now. Copy it if you want to send it another way too.
            </p>
            <div className="mt-2 flex items-center gap-3">
              <span className="font-mono font-bold text-lg tracking-widest">{justSent.code}</span>
              <button
                type="button"
                onClick={() => copyCode(justSent.code)}
                className="flex items-center gap-1 font-semibold hover:underline"
              >
                <Copy size={14} /> Copy code
              </button>
            </div>
          </div>
        )}
      </form>

      <div className="mt-6 bg-white rounded-xl border border-kelele-gray-border overflow-hidden">
        {loading ? (
          <div className="py-16 flex justify-center">
            <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin" />
          </div>
        ) : loadError ? (
          <div className="py-12 text-center text-sm text-kelele-red">{loadError}</div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-kelele-gray-mid">No invites sent yet.</div>
        ) : (
          rows.map((row, i) => {
            const state = rowState(row, now);
            const busy = busyIds.has(row.id);
            const usedBy = row.usedBy ? (usedByLabel[row.usedBy] ?? row.usedBy) : "";
            return (
              <div
                key={row.id}
                className={
                  "flex flex-wrap items-center gap-3 px-5 py-4 " +
                  (i > 0 ? "border-t border-kelele-gray-border" : "")
                }
              >
                <div className="flex-1 min-w-[200px]">
                  <div className="text-sm font-semibold text-kelele-dark">{row.email}</div>
                  <div className="text-xs text-kelele-gray-mid">
                    Sent {kampala(row.createdAt)}
                    {state === "waiting" && `. Expires ${kampala(row.expiresAt)}`}
                    {state === "used" && `. Used ${kampala(row.usedAt)} by ${usedBy}`}
                  </div>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${STATE_CLASS[state]}`}>
                  {STATE_LABEL[state]}
                </span>
                {(state === "waiting" || state === "expired") && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => resend(row)}
                    className="text-sm font-semibold text-kelele-pink hover:underline disabled:opacity-60"
                  >
                    Resend
                  </button>
                )}
                {state === "waiting" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => cancel(row.id)}
                    className="text-sm font-semibold text-kelele-gray-mid hover:underline disabled:opacity-60"
                  >
                    Cancel
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
