"use client";

import { useState } from "react";
import { toast } from "sonner";
import { BadgeCheck, Check, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldLabel } from "@/components/ui/field-label";
import { submitWaitlist } from "@/lib/firestore/waitlist";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export default function ComingSoonPage() {
  const [open, setOpen] = useState(false);

  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-kelele-dark">
      {/* Static bundled hero — real <img> with an error handler so a missing
          asset can never blank the screen. */}
      <img
        src="/images/coming-soon.jpg"
        alt="Kelele Collective"
        className="absolute inset-0 h-full w-full object-cover"
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
      />

      <div className="absolute inset-x-0 bottom-16 flex justify-center px-6 md:bottom-20">
        <Button
          onClick={() => setOpen(true)}
          className="h-auto rounded-full bg-kelele-pink px-9 py-4 text-base font-semibold text-white hover:bg-kelele-pink/90"
        >
          Join the Waitlist
        </Button>
      </div>

      <WaitlistDialog open={open} onOpenChange={setOpen} />
    </main>
  );
}

function WaitlistDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [skills, setSkills] = useState("");
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setName("");
    setEmail("");
    setSkills("");
    setSummary("");
    setError(null);
    setSubmitted(false);
  }

  async function submit() {
    if (!name.trim() || !email.trim() || !skills.trim()) {
      setError("Please fill in all required fields.");
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      setError("Enter a valid email.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await submitWaitlist({ name, email, skills, summary });
      setSubmitted(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      setError(msg);
      toast.error(`Something went wrong: ${msg}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) setTimeout(reset, 200);
      }}
    >
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[450px]">
        {submitted ? (
          <div className="flex flex-col items-center px-4 py-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-kelele-green-glow">
              <Check className="text-kelele-green" size={32} />
            </div>
            <DialogTitle className="mt-5 font-heading text-xl font-bold text-kelele-dark">
              You&rsquo;re on the list!
            </DialogTitle>
            <p className="mt-2 text-sm text-kelele-gray-mid">
              We&rsquo;ll notify you when we launch.
            </p>
            <Button
              variant="outline"
              className="mt-6"
              onClick={() => onOpenChange(false)}
            >
              Close
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4 p-1">
            <div>
              <DialogTitle className="font-heading text-xl font-bold text-kelele-dark">
                Join as a Creator
              </DialogTitle>
              <p className="mt-1.5 text-[13px] leading-relaxed text-kelele-gray-mid">
                Genius is invite-only. Share your details and we&rsquo;ll review
                your application.
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-lg bg-kelele-pink-glow p-3">
              <BadgeCheck size={18} className="shrink-0 text-kelele-pink" />
              <span className="text-sm font-medium text-kelele-pink-dark">
                Every creator is personally vetted for quality.
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <FieldLabel>Full Name</FieldLabel>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                autoFocus
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <FieldLabel>Email</FieldLabel>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <FieldLabel>Skills / Disciplines</FieldLabel>
              <Input
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="e.g. Photography, Motion Design"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <FieldLabel>Tell us about your work</FieldLabel>
              <Textarea
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                rows={4}
                placeholder="Brief summary of your experience, links to your portfolio..."
              />
            </div>

            {error && (
              <p className="text-[13px] font-medium text-kelele-red">{error}</p>
            )}

            <Button
              onClick={submit}
              disabled={loading}
              className="mt-1 h-auto w-full rounded-full bg-kelele-pink py-3 text-base font-semibold text-white hover:bg-kelele-pink/90"
            >
              {loading ? (
                <Loader2 className="animate-spin" size={20} />
              ) : (
                "Submit Application"
              )}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
