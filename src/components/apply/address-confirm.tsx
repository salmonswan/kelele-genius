"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { auth } from "@/lib/firebase/client";

/**
 * Whether the signed-in account's email address has been confirmed.
 *
 * Asked of Firebase afresh each time, and again whenever the window comes
 * back into focus, because the mark is set somewhere else: by the server
 * when an invite is redeemed, or in another tab when the person clicks the
 * link. When it is found set, the sign-in token is renewed, since the
 * database rules read the mark from the token.
 */
export function useAddressConfirmed(uid: string | null, enabled: boolean) {
  const q = useQuery<boolean>({
    queryKey: ["address-confirmed", uid ?? "none"],
    queryFn: async () => {
      const user = auth.currentUser;
      if (!user) return false;
      await user.reload();
      if (!auth.currentUser?.emailVerified) return false;
      await auth.currentUser.getIdToken(true);
      return true;
    },
    enabled: enabled && !!uid,
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  return {
    confirmed: q.data === true,
    // Unknown until the first answer. A person is not told to confirm an
    // address that may already be confirmed.
    checking: enabled && q.isPending,
    failed: !!q.error,
    recheck: () => q.refetch(),
  };
}

/** The line at the top of a first application whose address is not confirmed yet. */
export function AddressConfirmBanner({
  email,
  onRecheck,
}: {
  email: string;
  onRecheck: () => Promise<unknown>;
}) {
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  async function send() {
    setSending(true);
    setNote(null);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error("Your session has expired. Sign in again.");
      const res = await fetch("/api/auth/confirm-address", {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.error("[confirm] could not send the link", res.status, data);
        throw new Error(typeof data.error === "string" ? data.error : `Request failed (${res.status}).`);
      }
      if (data.already) {
        await onRecheck();
        return;
      }
      setNote({ tone: "ok", text: `We sent a link to ${email}. Open it, then come back here.` });
    } catch (err) {
      setNote({ tone: "bad", text: err instanceof Error ? err.message : "The link could not be sent." });
    } finally {
      setSending(false);
    }
  }

  async function recheck() {
    setChecking(true);
    setNote(null);
    try {
      await onRecheck();
      if (!auth.currentUser?.emailVerified) {
        setNote({ tone: "bad", text: "Not confirmed yet. Open the link in the email we sent, then try again." });
      } else {
        toast.success("Your email address is confirmed.");
      }
    } catch (err) {
      console.error("[confirm] could not check", err);
      setNote({ tone: "bad", text: "Could not check just now. Try again in a moment." });
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="mb-5 rounded-xl border border-kelele-orange/30 bg-kelele-orange-glow p-4">
      <div className="flex items-center gap-2 text-kelele-orange">
        <MailCheck size={18} />
        <h2 className="font-heading font-bold text-base">Confirm your email address to submit</h2>
      </div>
      <p className="mt-1.5 text-[13px] text-kelele-dark">
        We will write to you at <strong>{email}</strong> about your application. Confirm it is yours first. You can
        fill in the form meanwhile.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={send}
          disabled={sending}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-kelele-pink text-white text-sm font-semibold hover:bg-kelele-pink-dark disabled:opacity-60"
        >
          {sending && <Loader2 size={15} className="animate-spin" />}
          Send me the link
        </button>
        <button
          type="button"
          onClick={recheck}
          disabled={checking}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] border border-kelele-gray-border bg-white text-sm font-semibold hover:bg-kelele-gray-light disabled:opacity-60"
        >
          {checking && <Loader2 size={15} className="animate-spin" />}
          I have confirmed it
        </button>
      </div>
      {note && (
        <p role={note.tone === "bad" ? "alert" : "status"} className={"mt-2 text-[13px] font-medium " + (note.tone === "bad" ? "text-kelele-red" : "text-kelele-green")}>
          {note.text}
        </p>
      )}
    </div>
  );
}
