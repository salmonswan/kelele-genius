"use client";

import { Fragment, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Info, LogIn, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import {
  stepProblems,
  addLinkSchemes,
  addTools,
  emptyForm,
  hasImage,
  STEP_TITLES,
  UPLOADS_STEP,
  TOTAL_STEPS,
  prefillFromAccount,
  type ApplyForm,
  type ImageEntry,
  type SetForm,
} from "@/lib/apply/schema";
import { applicationToForm, contactToForm, creatorToApplyForm } from "@/lib/apply/converters";
import { buildCreatorDraft } from "@/lib/apply/build-draft";
import { uploadSummary } from "@/lib/apply/uploads";
import { softwareList } from "@/lib/constants";
import {
  addCreator,
  fetchCreatorApplication,
  fetchCreatorContact,
  upsertCreator,
} from "@/lib/firestore/creators";

import { auth } from "@/lib/firebase/client";
import { useMyCreator } from "@/hooks/use-creators";
import { useAuthStore, useCurrentUser } from "@/stores/auth";
import { StepAbout } from "./step-about";
import { StepSkills } from "./step-skills";
import { StepSpecialties } from "./step-specialties";
import { StepServices } from "./step-services";
import { StepLinks } from "./step-links";
import { StepUploads } from "./step-uploads";
import { StepReview } from "./step-review";
import { InviteCodeStep } from "./invite-code-step";
import { JoinAsCreator } from "./join-as-creator";
import { currentGrantState, resolveApplyScreen } from "./apply-screen";
import { UploadsProvider, useUploadRunner } from "./uploads-context";
import { AddressConfirmBanner, useAddressConfirmed } from "./address-confirm";

// Switches the account from "finder" to "creative" now that it has an
// application on file, so the dashboard shows the applicant their own
// status instead of the finder view. This runs after the application is
// already saved, so a failure here must never undo the application or
// block the success screen. Sign-in re-runs the same check server-side, so
// a failure here heals itself the next time the user signs in.
async function switchToCreativeRole() {
  try {
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) {
      throw new Error("No signed-in user to switch roles for");
    }
    const res = await fetch("/api/apply/creative-role", {
      method: "POST",
      headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
      // Tells the server this is a first Submit, so it sends the "we have
      // received your application" email. The same route is called on
      // sign-in with no body, and sends nothing then.
      body: JSON.stringify({ submitted: true }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`${res.status}: ${body}`);
    }
  } catch (err) {
    console.error("Could not switch account to creator view:", err);
    toast.error(
      "Your application was received, but your account view could not be updated yet. It will update the next time you sign in.",
    );
  }
}

interface ApplyWizardProps {
  initialForm?: ApplyForm;
  editCreatorId?: string;
  onClose?: () => void;
  onSuccess?: () => void;
  inviteCode?: string;
  contactEmail?: string | null;
}

// One application per account. /apply used to give every visitor a blank
// form, so an applicant who came back to it (from the sign-in screen or
// their invite link) made a second application rather than editing the
// first. Now an account that already has one gets it back to edit, exactly
// as Edit profile on the dashboard opens it.
export function ApplyWizard(props: ApplyWizardProps = {}) {
  const user = useCurrentUser();
  const uid = !props.editCreatorId && user ? user.uid : null;
  const { creator, isLoading, error } = useMyCreator(uid);

  // Decided once per account, at the first answer. The record this
  // account is about to submit shows up in the same lookup, and must not
  // swap the success screen for an edit of it.
  const [decided, setDecided] = useState<{ uid: string; id: string | null } | null>(null);
  if (uid && !isLoading && !error && decided?.uid !== uid) {
    setDecided({ uid, id: creator?.id ?? null });
  }

  if (props.editCreatorId) return <WizardBody {...props} />;
  const mine = decided?.uid === uid ? decided : null;
  if (mine?.id && creator?.id === mine.id) {
    return (
      <WizardBody
        {...props}
        key={creator.id}
        initialForm={creatorToApplyForm(creator)}
        editCreatorId={creator.id}
        returning
      />
    );
  }
  // A record found earlier but missing from this snapshot is still theirs:
  // wait for it rather than fall back to a blank form.
  const existing = !uid || (mine && !mine.id) ? "none" : error ? "failed" : "checking";
  return <WizardBody {...props} existing={existing} />;
}

function WizardBody({
  initialForm,
  editCreatorId,
  onClose,
  onSuccess,
  inviteCode,
  contactEmail,
  existing,
  returning = false,
}: ApplyWizardProps & { existing?: "checking" | "none" | "failed"; returning?: boolean }) {
  const router = useRouter();
  const user = useCurrentUser();
  const authLoading = useAuthStore((s) => s.loading);
  const editMode = !!editCreatorId;
  const [form, setForm] = useState<ApplyForm>(initialForm ?? emptyForm);
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const isSignedIn = !!user;
  const isAdmin = user?.isAdmin === true;
  const uid = user?.uid ?? null;

  // A new application starts with the account's name and email filled in.
  // The account record can arrive after the wizard mounts (the join screen
  // creates it moments before), so this runs once per account as it loads,
  // during render rather than in an effect. Editing keeps the saved values.
  const [prefilledFor, setPrefilledFor] = useState<string | null>(null);
  if (!editMode && isSignedIn && user && prefilledFor !== user.uid) {
    setPrefilledFor(user.uid);
    setForm((prev) => prefillFromAccount(prev, user));
  }

  // The result is tagged with the uid it was checked for. Firebase syncs
  // auth across tabs, so a tab can go from account A to account B without
  // remounting; a result tagged for A must never be shown as B's answer.
  // isAdmin is not known at mount (the user loads asynchronously), so it is
  // handled as its own bypass below rather than folded into this state.
  const [grant, setGrant] = useState(() => ({
    uid,
    state: (editMode ? "granted" : "checking") as "checking" | "granted" | "needed" | "error",
  }));
  const grantState = currentGrantState(grant, uid);
  const skipGrantCheck = editMode || isAdmin;

  // A first application needs a confirmed email address, because the
  // decision is sent to it. An edit does not: people who applied before this
  // existed can still save. An admin testing the form is let through, as
  // they are past the invite check. The database rules refuse the same
  // things, so this is here to tell the person why, not to be the guard.
  const needsConfirmedAddress = !editMode && !isAdmin && isSignedIn;
  const address = useAddressConfirmed(uid, needsConfirmedAddress && grantState === "granted");

  // Set while the join screen is turning a brand-new sign up into a
  // redeemed invite. Creating the account flips isSignedIn to true partway
  // through that work, and without this flag the grant check below would
  // run ahead of it and flash the code-only screen before the redeem call
  // (fired from the join screen itself) has finished. See apply-screen.ts.
  const [joining, setJoining] = useState(false);

  // Set only if the join screen created an account but could not redeem
  // its code (the code was used up moments earlier, or the redeem call
  // itself failed). The wizard falls back to the code-only screen in that
  // case, and this carries the code the person actually typed into it,
  // rather than resetting to whatever ?code= held on page load.
  const [retryCode, setRetryCode] = useState<string | null>(null);

  // Editing an existing profile never needs a code, and neither does an
  // admin testing the form. A new application does, unless this account
  // already used one.
  useEffect(() => {
    if (skipGrantCheck || joining || authLoading || !isSignedIn || grantState !== "checking") return;
    let cancelled = false;
    (async () => {
      try {
        const idToken = await auth.currentUser?.getIdToken();
        if (!idToken) throw new Error("No ID token");
        const res = await fetch("/api/invites/grant", {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
        const data = await res.json();
        if (!cancelled) setGrant({ uid, state: data.granted ? "granted" : "needed" });
      } catch (err) {
        console.error("[invites] grant check failed", err);
        if (!cancelled) setGrant({ uid, state: "error" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [skipGrantCheck, joining, authLoading, isSignedIn, grantState, uid]);

  // Editing loads the private answers (references, certificates, which
  // gallery pictures were made with AI) separately from the profile. Saving
  // rewrites them, so saving before they have loaded would wipe them.
  const [answersLoad, setAnswersLoad] = useState<"loading" | "ready" | "failed">(
    editCreatorId ? "loading" : "ready",
  );
  useEffect(() => {
    if (!editCreatorId || answersLoad !== "loading") return;
    let cancelled = false;
    // The private answers and the contact details both live outside the
    // creator record, and both must arrive before the form can be saved: a
    // save writes each of them whole, so saving without one would wipe it.
    Promise.all([
      fetchCreatorApplication(editCreatorId),
      fetchCreatorContact(editCreatorId),
    ])
      .then(([a, contact]) => {
        console.info(
          "[apply] private answers", a ? "loaded" : "not found",
          "| contact details", contact ? "loaded" : "not found", editCreatorId,
        );
        if (cancelled) return;
        if (a) setForm((prev) => applicationToForm(prev, a));
        if (contact) setForm((prev) => contactToForm(prev, contact));
        setAnswersLoad("ready");
      })
      .catch((err) => {
        console.error("[apply] could not load the private answers and contact details", err);
        if (cancelled) return;
        setAnswersLoad("failed");
        toast.error("Could not load your application answers. Check your connection and try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [editCreatorId, answersLoad]);

  // Each step starts at its top. Without this a long step (Uploads) opens
  // the next one scrolled halfway down, past its title.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

  const set: SetForm = (patch) => {
    setForm((prev) => ({ ...prev, ...(typeof patch === "function" ? patch(prev) : patch) }));
  };

  // Pictures go up as they are picked, so by the time somebody reaches
  // Review there is usually nothing left to send.
  const uploads = useUploadRunner(uid, set);
  const pictures = uploadSummary(form, uploads.registry);

  // Messages appear only after the person presses Continue on a step with a
  // required field still empty, then clear one by one as each is filled in.
  const [checkedStep, setCheckedStep] = useState<number | null>(null);
  const problems = checkedStep === step ? stepProblems(step, form) : [];
  const errors = Object.fromEntries(problems.map((p) => [p.field, p.message]));
  const isLast = step === TOTAL_STEPS - 1;

  // Shows the step's problems and moves to the first one. Returns false if
  // there were any.
  function checkStep(): boolean {
    // Links typed without https:// get it here, so the person sees the
    // address that will be saved.
    const fixed = addLinkSchemes(form);
    if (JSON.stringify(fixed) !== JSON.stringify(form)) setForm(fixed);
    const found = stepProblems(step, fixed);
    if (found.length > 0) {
      setCheckedStep(step);
      // After the messages render, so the scroll lands on the field with
      // its message already in place.
      requestAnimationFrame(() => {
        const el = document.getElementById(`apply-${found[0].field}`);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        el?.focus({ preventScroll: true });
      });
      return false;
    }
    setCheckedStep(null);
    return true;
  }

  function handleContinue() {
    if (!checkStep()) return;
    // Tools typed into the other-tools box but not added with the Add
    // button would otherwise be dropped without a word.
    if (form.customSoftware.trim()) {
      set({
        software: addTools(form.software, form.customSoftware, softwareList),
        customSoftware: "",
      });
    }
    setStep(step + 1);
  }

  // A picture that did not go up would be dropped from the application
  // without a word, so Submit stops and says which step to go back to.
  function refusePictures(failed: number): boolean {
    if (failed === 0) return false;
    toast.error(
      failed === 1
        ? "One picture did not upload. Try it again on the Uploads step, or remove it."
        : `${failed} pictures did not upload. Try them again on the Uploads step, or remove them.`,
    );
    setStep(UPLOADS_STEP);
    return true;
  }

  async function handleSubmit() {
    if (answersLoad !== "ready") return;
    if (needsConfirmedAddress && !address.confirmed) {
      toast.error("Confirm your email address first. The link is at the top of this form.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (!checkStep()) return;
    if (refusePictures(pictures.failed)) return;
    setSubmitting(true);
    try {
      // The record's owner. The wizard refuses to render for a signed-out
      // visitor, so this is a real uid by the time Submit can be pressed.
      const ownerUid = user ? user.uid : "";

      // Pictures started going up the moment they were picked, so this is
      // normally instant. It only waits when somebody reached Submit faster
      // than their last picture did, and the button says so while it waits.
      //
      // The addresses come from the uploads rather than from `form`, because
      // the form this function captured is older than the uploads it is
      // waiting on.
      const address = async (e: ImageEntry): Promise<string | null> => {
        if (e.uploadedUrl) return e.uploadedUrl;
        if (e.token) return uploads.wait(e.token);
        return "";
      };

      // photoUrl is whatever the record already has (set when editing), or
      // the address of the picture just sent. Only fall back to it when
      // nothing new is on its way, so an edit never silently blanks a photo.
      const profilePhotoUrl = form.photoToken
        ? await uploads.wait(form.photoToken)
        : (form.photoUrl ?? "");

      // Everything still in the air, waited for together rather than one
      // after another.
      const entries = [
        ...form.heroImages.filter(hasImage),
        ...form.gallery.filter(hasImage),
        ...form.projects.flatMap((p) => p.images.filter(hasImage)),
      ];
      const settled = await Promise.all(entries.map(address));
      const missing = settled.filter((url) => url === null).length
        + (profilePhotoUrl === null ? 1 : 0);
      // The finally below puts the button back.
      if (refusePictures(missing)) return;
      const photoUrl = profilePhotoUrl ?? "";

      const urls = new Map<ImageEntry, string>();
      entries.forEach((e, i) => urls.set(e, settled[i] ?? ""));
      // Built by the same function the profile preview uses, so what a
      // person previewed is what gets saved.
      const { creatorData, answers, contact } = buildCreatorDraft(
        form,
        (e) => urls.get(e) ?? "",
        photoUrl,
      );

      if (editMode && editCreatorId) {
        await upsertCreator(editCreatorId, creatorData, answers, contact);
      } else {
        await addCreator(ownerUid, creatorData, answers, contact);
        await switchToCreativeRole();
      }
      setSubmitted(true);
      onSuccess?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Submission failed";
      toast.error(`Submission failed: ${msg}`);
    } finally {
      setSubmitting(false);
    }
  }

  // /apply sits outside the (app) route group and has no AuthGate.
  // Creating a creator record needs a real Firebase account (the Firestore
  // create rule checks isSignedIn()), so the wizard itself must refuse to
  // render for a signed-out visitor rather than let them fill in
  // every step and only find out at submit time.
  const screen = resolveApplyScreen({
    authLoading,
    isSignedIn,
    editMode,
    skipGrantCheck,
    joining,
    grantState,
    submitted,
    existing,
  });

  if (screen === "auth-loading") return <AuthLoadingScreen />;

  if (screen === "sign-in-required") return <SignInRequired onClose={onClose} next="/apply" />;

  if (screen === "join") {
    return (
      <JoinAsCreator
        initialCode={inviteCode ?? ""}
        contactEmail={contactEmail ?? null}
        onBusyChange={setJoining}
        onCodeAbandoned={setRetryCode}
        onGranted={(newUid) => {
          setGrant({ uid: newUid, state: "granted" });
          setJoining(false);
        }}
        onClose={onClose}
      />
    );
  }

  if (screen === "existing-check-failed") {
    return (
      <GrantCheckFailed
        title="We could not check for your application"
        onRetry={() => window.location.reload()}
        onClose={onClose}
      />
    );
  }

  if (screen === "grant-check-failed") {
    return (
      <GrantCheckFailed onRetry={() => setGrant({ uid, state: "checking" })} onClose={onClose} />
    );
  }

  if (screen === "invite-code") {
    return (
      <InviteCodeStep
        initialCode={retryCode ?? inviteCode ?? ""}
        contactEmail={contactEmail ?? null}
        onGranted={() => setGrant({ uid, state: "granted" })}
        onClose={() => (onClose ? onClose() : router.push("/"))}
      />
    );
  }

  if (screen === "submitted")
    return (
      <SuccessScreen
        form={form}
        router={router}
        editMode={editMode}
        onClose={onClose}
      />
    );

  return (
    <UploadsProvider value={uploads}>
    <div className="min-h-screen flex flex-col">
      <header className="bg-white border-b border-kelele-gray-border">
        <div className="mx-auto max-w-[720px] flex items-center gap-3 px-6 h-14">
          <button
            type="button"
            onClick={() => (onClose ? onClose() : router.push("/"))}
            className="p-2 -ml-2 rounded-md text-kelele-gray-mid hover:bg-kelele-gray-light"
            aria-label="Close"
          >
            <X size={20} />
          </button>
          <Image
            src="/brand/genius-logo-url-pos.png"
            alt="Genius"
            width={500}
            height={120}
            className="h-8 sm:h-10 w-auto object-contain"
          />
          <span className="text-[13px] text-kelele-gray-mid">
            {editMode ? "Edit Profile" : "Creator Application"}
          </span>
        </div>
        <StepIndicator current={step} onJump={(i) => i < step && setStep(i)} />
      </header>

      <main className="flex-1">
        <div className="mx-auto max-w-[720px] px-6 py-8">
          {/* When editing, the contact details and the private answers load
              from records of their own. Until they arrive every box is
              locked: a value typed into an empty box would be kept over the
              stored one, and a Continue on the first step would complain
              about an email address that is simply not here yet. */}
          {returning && step === 0 && (
            <p
              role="status"
              className="mb-4 rounded-[10px] px-4 py-3 text-[13px] font-medium bg-kelele-gray-light text-kelele-dark"
            >
              You have already applied, so this is your application. Changes
              you save here update it.
            </p>
          )}
          {needsConfirmedAddress && !address.checking && !address.confirmed && (
            <AddressConfirmBanner
              email={user?.email ?? ""}
              onRecheck={address.recheck}
            />
          )}
          {answersLoad !== "ready" && (
            <p
              role="status"
              className={
                "mb-4 rounded-[10px] px-4 py-3 text-[13px] font-medium " +
                (answersLoad === "loading"
                  ? "bg-kelele-gray-light text-kelele-gray-mid"
                  : "bg-kelele-pink-glow text-kelele-pink-dark")
              }
            >
              {answersLoad === "loading"
                ? "Loading your details. The form unlocks when they arrive."
                : "Your details could not load, so editing is off. Close and open the editor again."}
            </p>
          )}
          <fieldset
            disabled={answersLoad !== "ready"}
            className="min-w-0 border-0 p-0 m-0 disabled:opacity-60"
          >
          {step === 0 && <StepAbout form={form} set={set} errors={errors} />}
          {step === 1 && <StepSkills form={form} set={set} errors={errors} contactEmail={contactEmail ?? null} />}
          {step === 2 && <StepSpecialties form={form} set={set} errors={errors} />}
          {step === 3 && <StepServices form={form} set={set} errors={errors} />}
          {step === 4 && <StepLinks form={form} set={set} errors={errors} />}
          {step === 5 && <StepUploads form={form} set={set} errors={errors} />}
          {step === 6 && <StepReview form={form} set={set} errors={errors} />}
          </fieldset>
        </div>
      </main>

      <footer className="bg-white border-t border-kelele-gray-border">
        <div className="mx-auto max-w-[720px] flex items-center gap-3 px-6 py-4">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              disabled={submitting}
              className="px-5 py-2.5 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light disabled:opacity-50"
            >
              Back
            </button>
          )}
          <div className="flex-1" />
          {isLast && answersLoad !== "ready" ? (
            <span role="status" className="text-[13px] font-medium text-kelele-pink">
              {answersLoad === "loading"
                ? "Loading your answers..."
                : "Your answers could not load, so saving is off. Close and open the editor again."}
            </span>
          ) : problems.length > 0 ? (
            <span role="status" className="text-[13px] font-medium text-kelele-pink">
              {problems.length === 1
                ? "1 thing to fix above"
                : `${problems.length} things to fix above`}
            </span>
          ) : pictures.failed > 0 ? (
            <span role="status" className="text-[13px] font-medium text-kelele-pink">
              {pictures.failed === 1
                ? "1 picture did not upload"
                : `${pictures.failed} pictures did not upload`}
            </span>
          ) : pictures.uploading > 0 ? (
            <span role="status" className="text-[13px] text-kelele-gray-mid">
              {pictures.uploading === 1
                ? "1 picture still uploading"
                : `${pictures.uploading} pictures still uploading`}
            </span>
          ) : (
            <span className="text-[13px] text-kelele-gray-mid">
              {step + 1} of {TOTAL_STEPS}
            </span>
          )}
          {isLast ? (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || answersLoad !== "ready"}
              className="px-6 py-2.5 rounded-[10px] bg-kelele-green text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60 flex items-center gap-2"
            >
              {submitting && <Loader2 size={16} className="animate-spin" />}
              {submitting && pictures.uploading > 0
                ? "Finishing your pictures..."
                : editMode
                  ? "Save Changes"
                  : "Submit Application"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleContinue}
              disabled={answersLoad !== "ready"}
              className="px-6 py-2.5 rounded-[10px] bg-kelele-pink text-white text-sm font-semibold hover:bg-kelele-pink-dark disabled:opacity-60"
            >
              Continue
            </button>
          )}
        </div>
      </footer>
    </div>
    </UploadsProvider>
  );
}

function StepIndicator({
  current,
  onJump,
}: {
  current: number;
  onJump: (i: number) => void;
}) {
  return (
    <div className="mx-auto max-w-[720px] px-6 pb-3">
      {/* All seven names only fit from tablet width up. Below that, only
          the current step shows its name. The bar never scrolls, so the
          current step is always on screen. The lines take the spare room. */}
      <div className="flex items-center gap-0.5">
        {STEP_TITLES.map((title, i) => {
          const active = i === current;
          const done = i < current;
          return (
            <Fragment key={title}>
              <button
                type="button"
                onClick={() => onJump(i)}
                disabled={i > current}
                aria-label={`Step ${i + 1} of ${STEP_TITLES.length}: ${title}`}
                aria-current={active ? "step" : undefined}
                className={
                  "flex items-center gap-1.5 disabled:cursor-default " +
                  // On the narrowest phones the current name may shorten
                  // with an ellipsis rather than push the bar off screen.
                  (active ? "min-w-0" : "shrink-0")
                }
              >
                <span
                  className={
                    "w-6 h-6 shrink-0 rounded-full text-[11px] font-bold flex items-center justify-center " +
                    (active
                      ? "bg-kelele-pink text-white"
                      : done
                        ? "bg-kelele-pink-light text-white"
                        : "bg-kelele-gray-light text-kelele-gray-mid")
                  }
                >
                  {i + 1}
                </span>
                <span
                  className={
                    "text-[13px] font-medium truncate " +
                    (active ? "" : "hidden md:inline ") +
                    (active
                      ? "text-kelele-pink"
                      : done
                        ? "text-kelele-dark"
                        : "text-kelele-gray-mid")
                  }
                >
                  {title}
                </span>
              </button>
              {i < STEP_TITLES.length - 1 && (
                <span className="flex-1 min-w-1 h-px bg-kelele-gray-border" />
              )}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

// Mirrors AuthGate's own loading spinner so a signed-in user does not see
// the sign-in prompt flash before their auth state finishes resolving.
function AuthLoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function SignInRequired({
  onClose,
  next,
}: {
  onClose?: () => void;
  next: string;
}) {
  const router = useRouter();
  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-white border-b border-kelele-gray-border">
        <div className="mx-auto max-w-[720px] flex items-center gap-3 px-6 h-14">
          <button
            type="button"
            onClick={() => (onClose ? onClose() : router.push("/"))}
            className="p-2 -ml-2 rounded-md text-kelele-gray-mid hover:bg-kelele-gray-light"
            aria-label="Close"
          >
            <X size={20} />
          </button>
          <Image
            src="/brand/genius-logo-url-pos.png"
            alt="Genius"
            width={500}
            height={120}
            className="h-10 w-auto object-contain"
          />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6">
        <div className="w-full max-w-[480px] bg-white rounded-3xl p-8 flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-2xl bg-kelele-pink-glow flex items-center justify-center">
            <LogIn size={28} className="text-kelele-pink" />
          </div>
          <h1 className="mt-6 font-heading font-bold text-2xl text-kelele-dark">
            Sign in to apply
          </h1>
          <p className="mt-3 text-sm text-kelele-gray-mid leading-relaxed">
            Creating a creator profile needs an account, so you can track
            your application and come back to edit it later.
          </p>
          <Link
            href={`/login?next=${encodeURIComponent(next)}`}
            className="mt-7 w-full py-3.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm text-center hover:bg-kelele-pink-dark"
          >
            Sign In
          </Link>
          <div className="mt-4 flex items-center justify-center gap-1 text-[13px] text-kelele-gray-mid">
            <span>No account?</span>
            <Link
              href={`/signup?next=${encodeURIComponent(next)}`}
              className="text-kelele-pink font-semibold hover:underline"
            >
              Sign up
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

function GrantCheckFailed({
  title = "We could not check your invite",
  onRetry,
  onClose,
}: {
  title?: string;
  onRetry: () => void;
  onClose?: () => void;
}) {
  const router = useRouter();
  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-white border-b border-kelele-gray-border">
        <div className="mx-auto max-w-[720px] flex items-center gap-3 px-6 h-14">
          <button
            type="button"
            onClick={() => (onClose ? onClose() : router.push("/"))}
            className="p-2 -ml-2 rounded-md text-kelele-gray-mid hover:bg-kelele-gray-light"
            aria-label="Close"
          >
            <X size={20} />
          </button>
          <Image
            src="/brand/genius-logo-url-pos.png"
            alt="Genius"
            width={500}
            height={120}
            className="h-10 w-auto object-contain"
          />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6">
        <div className="w-full max-w-[480px] bg-white rounded-3xl p-8 flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-2xl bg-kelele-pink-glow flex items-center justify-center">
            <AlertCircle size={28} className="text-kelele-pink" />
          </div>
          <h1 className="mt-6 font-heading font-bold text-2xl text-kelele-dark">
            {title}
          </h1>
          <p className="mt-3 text-sm text-kelele-gray-mid leading-relaxed">
            Check your connection and try again.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-7 w-full py-3.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark"
          >
            Try again
          </button>
        </div>
      </main>
    </div>
  );
}

function SuccessScreen({
  form,
  router,
  editMode,
  onClose,
}: {
  form: ApplyForm;
  router: ReturnType<typeof useRouter>;
  editMode: boolean;
  onClose?: () => void;
}) {
  const firstName = form.name.trim().split(" ")[0] || "there";
  return (
    <div className="min-h-screen flex items-center justify-center px-6">
      <div className="w-full max-w-[480px] bg-white rounded-3xl p-8 flex flex-col items-center">
        <div className="w-22 h-22 rounded-2xl bg-kelele-green-glow flex items-center justify-center">
          <CheckCircle2 size={52} className="text-kelele-green" />
        </div>
        <h1 className="mt-7 font-heading font-bold text-2xl text-kelele-dark">
          {editMode ? "Changes Saved" : "Application Submitted!"}
        </h1>
        <p className="mt-3 text-center text-sm text-kelele-gray-mid leading-relaxed">
          {editMode ? (
            <>
              Thanks, {firstName}! Your profile has been updated. If you made
              major changes, our team may re-review before your profile goes
              public.
            </>
          ) : (
            <>
              Thanks, {firstName}! Your application is now pending review. Our
              team will check your portfolio and get back to you at{" "}
              <span className="text-kelele-dark font-medium">
                {form.email.trim()}
              </span>
              .
            </>
          )}
        </p>
        {!editMode && (
          <div className="mt-4 flex items-start gap-2.5 px-3.5 py-3 rounded-[10px] bg-kelele-pink-glow">
            <Info size={18} className="text-kelele-pink shrink-0 mt-0.5" />
            <span className="text-[13px] text-kelele-pink-dark leading-relaxed">
              Your profile will appear in the gallery once verified by our
              team.
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={() => (onClose ? onClose() : router.push("/"))}
          className="mt-8 w-full py-3.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark"
        >
          {editMode ? "Close" : "Back to Home"}
        </button>
      </div>
    </div>
  );
}
