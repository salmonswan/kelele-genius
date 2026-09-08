"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { CheckCircle2, Info, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import {
  canProceed,
  emptyForm,
  SAMPLE_GRADIENT_COLORS,
  STEP_TITLES,
  TOTAL_STEPS,
  type ApplyForm,
} from "@/lib/apply/schema";
import {
  addCreator,
  fetchCreator,
  upsertCreator,
} from "@/lib/firestore/creators";
import { uploadImage } from "@/lib/firebase/storage";
import { buildInitials } from "@/types/user";
import {
  experienceToLevel,
  type CreatorDraft,
  type ExternalLink,
  type PortfolioItem,
  type SkillEntry,
} from "@/types/creator";
import { useCurrentUser } from "@/stores/auth";
import { StepAbout } from "./step-about";
import { StepSkills } from "./step-skills";
import { StepSpecialties } from "./step-specialties";
import { StepServices } from "./step-services";
import { StepLinks } from "./step-links";
import { StepSamples } from "./step-samples";
import { StepReview } from "./step-review";

interface ApplyWizardProps {
  initialForm?: ApplyForm;
  editCreatorId?: string;
  onClose?: () => void;
  onSuccess?: () => void;
}

export function ApplyWizard({
  initialForm,
  editCreatorId,
  onClose,
  onSuccess,
}: ApplyWizardProps = {}) {
  const router = useRouter();
  const user = useCurrentUser();
  const editMode = !!editCreatorId;
  const [form, setForm] = useState<ApplyForm>(initialForm ?? emptyForm);
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  function set(patch: Partial<ApplyForm>) {
    setForm((prev) => ({ ...prev, ...patch }));
  }

  const allowContinue = canProceed(step, form);
  const isLast = step === TOTAL_STEPS - 1;

  async function handleSubmit() {
    setSubmitting(true);
    try {
      // The wizard has no photo field. On an edit, the payload must carry
      // whatever photo the record already has rather than blanking it; a
      // new application has nothing to preserve yet.
      let profilePhotoUrl = "";
      if (editMode && editCreatorId) {
        const existing = await fetchCreator(editCreatorId);
        profilePhotoUrl = existing?.profilePhotoUrl ?? "";
      }

      const completeSamples = form.samples.filter(
        (s) => s.title.trim().length > 0 && (s.file || s.uploadedUrl),
      );

      const portfolio: PortfolioItem[] = [];
      for (let i = 0; i < completeSamples.length; i++) {
        const s = completeSamples[i];
        let url = s.uploadedUrl ?? "";
        if (s.file) {
          url = await uploadImage(s.file, "creator-applications");
        }
        portfolio.push({
          id: `sample_${i}`,
          title: s.title.trim(),
          skill: s.skill ?? form.mainDiscipline ?? "",
          url: "",
          coverImageUrl: url,
          videoUrl: null,
          coverColors: SAMPLE_GRADIENT_COLORS[i % SAMPLE_GRADIENT_COLORS.length],
        });
      }

      const mainSkill: SkillEntry = {
        discipline: form.mainDiscipline ?? "",
        specification: form.mainSpecification ?? null,
        yearsOfExperience: form.mainYears,
      };
      const sideSkills: SkillEntry[] = form.sideSkills
        .filter((s) => s.discipline !== null)
        .map((s) => ({
          discipline: s.discipline as string,
          specification: s.specification ?? null,
          yearsOfExperience: s.years,
        }));
      const clients = form.clients
        .map((c) => c.trim())
        .filter((c) => c.length > 0);
      const externalLinks: ExternalLink[] = form.externalLinks
        .filter(
          (e) => e.label.trim().length > 0 && e.url.trim().length > 0,
        )
        .map((e) => ({ label: e.label.trim(), url: e.url.trim() }));

      const creatorData: CreatorDraft = {
        name: form.name.trim(),
        initials: buildInitials(form.name.trim()),
        companyName: form.company.trim(),
        profilePhotoUrl,
        artistName: form.artistName.trim() || null,
        companyRole: form.companyRole,
        mainSkill,
        sideSkills,
        specialties: form.specialties,
        software: form.software,
        services: form.services.trim(),
        externalLinks,
        featuredVideoUrls: form.featuredVideo.trim()
          ? [form.featuredVideo.trim()]
          : [],
        clients,
        primarySkill: mainSkill.discipline,
        skills: [
          mainSkill.discipline,
          ...sideSkills.map((s) => s.discipline),
        ],
        level: experienceToLevel(form.mainYears),
        priceRange: form.priceRange,
        bio: form.bio.trim(),
        location: form.location.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        whatsapp: form.whatsapp.trim(),
        portfolio,
        behance: form.behance.trim(),
        instagram: form.instagram.trim(),
        youtube: form.youtube.trim(),
        linkedin: form.linkedin.trim(),
        website: form.website.trim(),
        portfolioOther: form.otherLink.trim(),
        reviewNotes: "",
        reviewedBy: "",
        reviewedAt: "",
        reapplyAfter: "",
      };

      if (editMode && editCreatorId) {
        await upsertCreator(editCreatorId, creatorData);
      } else {
        const ownerUid = user && !user.isGuest ? user.uid : "";
        await addCreator(ownerUid, creatorData);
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

  if (submitted)
    return (
      <SuccessScreen
        form={form}
        router={router}
        editMode={editMode}
        onClose={onClose}
      />
    );

  return (
    <div className="min-h-screen bg-kelele-gray-light flex flex-col">
      <header className="bg-white border-b border-kelele-gray-border">
        <div className="mx-auto max-w-[720px] flex items-center gap-3 px-6 h-14">
          <button
            type="button"
            onClick={() => (onClose ? onClose() : router.push("/login"))}
            className="p-2 -ml-2 rounded-md text-kelele-gray-mid hover:bg-kelele-gray-light"
            aria-label="Close"
          >
            <X size={20} />
          </button>
          <Image
            src="/brand/k-empower-pos.png"
            alt="Kelele"
            width={100}
            height={40}
            className="h-10 w-auto object-contain"
          />
          <span className="text-[13px] text-kelele-gray-mid">
            {editMode ? "Edit Profile" : "Creator Application"}
          </span>
        </div>
        <StepIndicator current={step} onJump={(i) => i < step && setStep(i)} />
      </header>

      <main className="flex-1">
        <div className="mx-auto max-w-[720px] px-6 py-8">
          {step === 0 && <StepAbout form={form} set={set} />}
          {step === 1 && <StepSkills form={form} set={set} />}
          {step === 2 && <StepSpecialties form={form} set={set} />}
          {step === 3 && <StepServices form={form} set={set} />}
          {step === 4 && <StepLinks form={form} set={set} />}
          {step === 5 && <StepSamples form={form} set={set} />}
          {step === 6 && <StepReview form={form} />}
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
          <span className="text-[13px] text-kelele-gray-mid">
            {step + 1} of {TOTAL_STEPS}
          </span>
          {isLast ? (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="px-6 py-2.5 rounded-[10px] bg-kelele-green text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60 flex items-center gap-2"
            >
              {submitting && <Loader2 size={16} className="animate-spin" />}
              {editMode ? "Save Changes" : "Submit Application"}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep(step + 1)}
              disabled={!allowContinue}
              className="px-6 py-2.5 rounded-[10px] bg-kelele-pink text-white text-sm font-semibold hover:bg-kelele-pink-dark disabled:opacity-40"
            >
              Continue
            </button>
          )}
        </div>
      </footer>
    </div>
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
      <div className="flex items-center gap-1.5 overflow-x-auto">
        {STEP_TITLES.map((title, i) => {
          const active = i === current;
          const done = i < current;
          return (
            <button
              key={title}
              type="button"
              onClick={() => onJump(i)}
              disabled={i > current}
              className="flex items-center gap-1.5 shrink-0 disabled:cursor-default"
            >
              <span
                className={
                  "w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center " +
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
                  "text-[13px] font-medium " +
                  (active
                    ? "text-kelele-pink"
                    : done
                      ? "text-kelele-dark"
                      : "text-kelele-gray-mid")
                }
              >
                {title}
              </span>
              {i < STEP_TITLES.length - 1 && (
                <span className="w-4 h-px bg-kelele-gray-border" />
              )}
            </button>
          );
        })}
      </div>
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
    <div className="min-h-screen bg-kelele-gray-light flex items-center justify-center px-6">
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
          onClick={() => (onClose ? onClose() : router.push("/login"))}
          className="mt-8 w-full py-3.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark"
        >
          {editMode ? "Close" : "Back to Home"}
        </button>
      </div>
    </div>
  );
}
