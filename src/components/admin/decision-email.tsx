"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Mail, Send, X } from "lucide-react";
import { toast } from "sonner";
import { auth } from "@/lib/firebase/client";
import { checkOutgoing, composeFeedback, type DecisionKind } from "@/lib/mail/decision";
import { FieldLabel } from "@/components/ui/field-label";
import { useDialogFocus } from "@/lib/ui/use-dialog-focus";

// The "What's missing" lines from the Genius Evaluation page, word for word.
export const MISSING_OPTIONS = [
  "We'd need to see more work samples (minimum 3 pieces)",
  "Your samples don't clearly demonstrate the skill you claimed",
  "We'd like to see more recent work (ideally from the last 2 years)",
  "The work isn't quite at the quality level we're verifying for yet",
];

export interface EmailRequest {
  creatorId: string;
  creatorName: string;
  kind: DecisionKind;
  // The review notes written for the applicant. They become the feedback.
  notes: string;
}

const TITLES: Record<DecisionKind, string> = {
  decision_verified: "Email: you are verified",
  decision_emerging: "Email: you are listed as emerging",
  decision_not_yet: "Email: not yet",
  decision_rejected: "Email: not listed",
  visibility_published: "Email: your profile is live",
  visibility_hidden: "Email: your profile was taken down",
};

// Where an empty reason would read as a mistake, the draft carries a marker
// that has to be replaced before it can be sent.
const NEEDS_A_REASON: DecisionKind[] = ["decision_not_yet", "decision_rejected"];

async function callMailApi(path: string, body: unknown) {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error("Your session has expired. Sign in again.");
  const res = await fetch(path, {
    method: "POST",
    headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[mail] ${path} failed ${res.status}`, data);
    throw new Error(typeof data.error === "string" ? data.error : `Request failed (${res.status}).`);
  }
  return data;
}

interface Draft {
  to: string;
  subject: string;
  body: string;
  unknown: string[];
}

/**
 * The email an applicant gets about a decision, shown to the admin before it
 * goes. Nothing about a decision is sent by itself: the admin reads the
 * text, changes what needs changing, and presses Send. Closing the window
 * sends nothing, and the review panel then says the email was not sent.
 */
export function DecisionEmailBox({
  request,
  onClose,
}: {
  request: EmailRequest;
  onClose: () => void;
}) {
  const withLists = request.kind === "decision_not_yet";
  const panel = useRef<HTMLDivElement>(null);
  useDialogFocus(panel);
  const [missing, setMissing] = useState<string[]>([]);
  const [wouldHelp, setWouldHelp] = useState("");
  // What the draft below was built from. Changing it asks for a new draft.
  const [built, setBuilt] = useState({ missing: [] as string[], wouldHelp: "", round: 0 });

  const feedback = NEEDS_A_REASON.includes(request.kind)
    ? composeFeedback(request.notes, built.missing, built.wouldHelp)
    : request.notes.trim();

  const draft = useQuery<Draft>({
    queryKey: ["decision-draft", request.creatorId, request.kind, feedback, built.round],
    queryFn: () =>
      callMailApi("/api/mail/decision/preview", {
        creatorId: request.creatorId,
        kind: request.kind,
        feedback,
      }),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  function toggleMissing(line: string) {
    setMissing((prev) => (prev.includes(line) ? prev.filter((x) => x !== line) : [...prev, line]));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4">
      <button type="button" aria-label="Close without sending" onClick={onClose} className="fixed inset-0 bg-black/50" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="decision-email-title"
        tabIndex={-1}
        className="relative outline-none my-8 w-full max-w-[720px] rounded-2xl bg-white p-6 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.45)]"
      >
        <div className="flex items-center gap-2">
          <Mail size={18} className="text-kelele-pink" />
          <h2 id="decision-email-title" className="font-heading font-bold text-lg text-kelele-dark">
            {TITLES[request.kind]}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close without sending"
            className="ml-auto text-kelele-gray-mid hover:text-kelele-dark"
          >
            <X size={18} />
          </button>
        </div>
        <p className="mt-1 text-[13px] text-kelele-gray-mid">
          To {request.creatorName}. Nothing is sent until you press Send. Read it, change what you need to, then send it.
        </p>

        {withLists && (
          <div className="mt-4 rounded-xl bg-kelele-gray-light p-4">
            <div className="grid gap-4 md:grid-cols-2">
              <fieldset>
                <legend className="text-[11px] font-semibold uppercase tracking-widest text-kelele-gray-mid">
                  What&rsquo;s missing
                </legend>
                <div className="mt-2 flex flex-col gap-1.5">
                  {MISSING_OPTIONS.map((line) => (
                    <label key={line} className="flex items-start gap-2 text-[13px] text-kelele-dark cursor-pointer">
                      <input
                        type="checkbox"
                        checked={missing.includes(line)}
                        onChange={() => toggleMissing(line)}
                        className="mt-0.5 accent-kelele-pink"
                      />
                      <span>{line}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div>
                <FieldLabel htmlFor="decision-would-help">What would help</FieldLabel>
                <textarea
                  id="decision-would-help"
                  value={wouldHelp}
                  onChange={(e) => setWouldHelp(e.target.value)}
                  rows={4}
                  placeholder={"One suggestion per line, for example:\nStronger motion graphics with more complex animation"}
                  className="mt-1.5 w-full px-3 py-2.5 rounded-[10px] bg-white border border-kelele-gray-border text-sm"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBuilt((b) => ({ missing, wouldHelp, round: b.round + 1 }))}
              className="mt-3 px-3 py-2 rounded-[10px] border border-kelele-gray-border bg-white text-sm font-semibold hover:bg-kelele-gray-light"
            >
              Put these into the email
            </button>
            <p className="mt-1.5 text-xs text-kelele-gray-mid">
              This writes the email again from the start, so do it before you edit the text below.
            </p>
          </div>
        )}

        {draft.isPending ? (
          <div className="mt-6 flex items-center gap-2 text-sm text-kelele-gray-mid" role="status">
            <Loader2 size={16} className="animate-spin" /> Preparing the email
          </div>
        ) : draft.error ? (
          <div className="mt-6">
            <p role="alert" className="text-sm text-kelele-red">
              {draft.error instanceof Error ? draft.error.message : "Could not prepare the email."}
            </p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => void draft.refetch()} className="px-3 py-2 rounded-[10px] border border-kelele-gray-border text-sm font-semibold">
                Try again
              </button>
              <button type="button" onClick={onClose} className="px-3 py-2 rounded-[10px] border border-kelele-gray-border text-sm font-semibold">
                Close without sending
              </button>
            </div>
          </div>
        ) : (
          // Keyed by the draft, so a draft written again starts the editor
          // again with the new text rather than keeping the old edits.
          <Editor
            key={`${built.round}:${draft.dataUpdatedAt}`}
            request={request}
            draft={draft.data}
            onClose={onClose}
          />
        )}
      </div>
    </div>
  );
}

function Editor({
  request,
  draft,
  onClose,
}: {
  request: EmailRequest;
  draft: Draft;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problems = checkOutgoing(subject, body);

  async function send() {
    setSending(true);
    setError(null);
    try {
      await callMailApi("/api/mail/decision/send", {
        creatorId: request.creatorId,
        kind: request.kind,
        subject,
        body,
      });
      await queryClient.invalidateQueries({ queryKey: ["mail-log", request.creatorId] });
      toast.success(`Email sent to ${request.creatorName}.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The email could not be sent.");
    } finally {
      setSending(false);
    }
  }

  return (
    <fieldset disabled={sending} className="mt-5 min-w-0 border-0 p-0">
      <p className="text-[13px] text-kelele-dark">
        <span className="text-kelele-gray-mid">Goes to:</span> {draft.to}
      </p>
      <div className="mt-3">
        <FieldLabel htmlFor="decision-subject">Subject</FieldLabel>
        <input
          id="decision-subject"
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="mt-1.5 w-full rounded-[10px] border border-kelele-gray-border px-3 py-2.5 text-sm"
        />
      </div>
      <div className="mt-3">
        <FieldLabel htmlFor="decision-body">The email</FieldLabel>
        <textarea
          id="decision-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={16}
          className="mt-1.5 w-full rounded-[10px] border border-kelele-gray-border px-3 py-2.5 text-sm leading-relaxed"
        />
      </div>

      {problems.length > 0 && (
        <ul className="mt-3 list-disc pl-5 text-sm font-medium text-kelele-red">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-kelele-red">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={send}
          disabled={problems.length > 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-kelele-pink text-white text-sm font-semibold hover:bg-kelele-pink-dark disabled:opacity-60"
        >
          {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
          Send email
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2.5 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light"
        >
          Close without sending
        </button>
      </div>
    </fieldset>
  );
}
