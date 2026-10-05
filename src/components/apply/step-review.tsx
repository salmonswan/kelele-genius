"use client";

import Link from "next/link";
import { useState } from "react";
import { hasImage, projectHasContent, type ApplyForm, type ImageEntry } from "@/lib/apply/schema";
import { APPLICATION_TEXT_MAX } from "@/types/creator-application";
import { specialtyLabels } from "@/lib/constants";
import { FieldError, FormCard, TextField } from "./form-primitives";
import { useObjectUrl } from "./use-object-url";
import { experienceBand, skillLabel } from "@/types/creator";
import { DraftPreviewButton } from "./draft-preview";

export function StepReview({
  form,
  set,
  errors = {},
}: {
  form: ApplyForm;
  set: (patch: Partial<ApplyForm>) => void;
  errors?: Record<string, string>;
}) {
  const heroes = form.heroImages.filter(hasImage);
  const videos = form.videoUrls.map((u) => u.trim()).filter(Boolean);
  const gallery = form.gallery.filter(hasImage);
  const projects = form.projects.filter(projectHasContent);
  const clients = form.clients.filter((c) => c.trim().length > 0);
  const extLinks = form.externalLinks.filter(
    (e) => e.label.trim().length > 0 && e.url.trim().length > 0,
  );
  const priceLabel =
    form.priceRange === "budget"
      ? "Budget"
      : form.priceRange === "mid"
        ? "Mid-range"
        : "Premium";

  return (
    <FormCard
      title="Review your application"
      subtitle="Double-check everything below. You can go back to any step to edit."
    >
      <div className="mb-4">
        <DraftPreviewButton form={form} />
      </div>
      <Row label="Name" value={form.name} />
      {form.artistName && <Row label="Also known as" value={form.artistName} />}
      <Row label="Email" value={form.email} />
      <Row label="Phone" value={form.phone} />
      {form.whatsapp && <Row label="WhatsApp" value={form.whatsapp} />}
      {form.company && (
        <Row
          label="Company"
          value={
            form.company +
            (form.companyRole !== "none"
              ? ` · ${companyRoleLabel(form.companyRole)}`
              : "")
          }
        />
      )}
      <Row label="District" value={form.location} />
      <Row label="Creator Statement" value={form.bio} multiline />

      <Divider />

      <Row
        label="Main skill"
        value={
          (form.mainDiscipline ? skillLabel(form.mainDiscipline, form.mainSpecifications) : "Not given") +
          (form.mainYears > 0 ? ` · ${experienceBand(form.mainYears).label} yrs` : "")
        }
      />
      {form.sideSkills.length > 0 && (
        <Row
          label="Other skills"
          value={form.sideSkills
            .filter((s) => s.discipline)
            .map(
              (s) =>
                `${skillLabel(s.discipline ?? "", s.specifications)} · ${experienceBand(s.years).label} yrs`,
            )
            .join(", ")}
        />
      )}

      {/* No divider for an empty section, or two lines sit around nothing. */}
      {(form.specialties.length > 0 || form.software.length > 0) && <Divider />}

      {form.specialties.length > 0 && (
        <Row
          label="Industries"
          value={form.specialties.map((s) => specialtyLabels[s]).join(", ")}
        />
      )}
      {form.software.length > 0 && (
        <Row label="Software" value={form.software.join(", ")} />
      )}

      <Divider />

      {form.services && (
        <Row label="Services" value={form.services} multiline />
      )}
      {clients.length > 0 && (
        <Row label="Clients" value={clients.join(", ")} />
      )}
      <Row label="Price range" value={priceLabel} />

      {(form.behance ||
        form.instagram ||
        form.youtube ||
        form.linkedin ||
        form.website ||
        form.otherLink ||
        extLinks.length > 0) && <Divider />}
      {form.behance && <Row label="Behance" value={form.behance} />}
      {form.instagram && <Row label="Instagram" value={form.instagram} />}
      {form.youtube && <Row label="YouTube" value={form.youtube} />}
      {form.linkedin && <Row label="LinkedIn" value={form.linkedin} />}
      {form.website && <Row label="Website" value={form.website} />}
      {form.otherLink && <Row label="Other" value={form.otherLink} />}
      {extLinks.length > 0 && (
        <Row
          label="Resources"
          value={extLinks.map((e) => `${e.label} → ${e.url}`).join("\n")}
          multiline
        />
      )}

      <Divider />

      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <Thumb entry={{
              file: form.photoFile,
              uploadedUrl: form.photoUrl,
              fileName: null,
              token: form.photoToken,
            }} round label="Profile picture" />
          <span className="text-[13px] font-semibold text-kelele-gray-mid">Profile picture</span>
        </div>
        <ThumbRow label={`Hero images (${heroes.length})`} entries={heroes} />
        {videos.length > 0 && <Row label="Videos" value={videos.join("\n")} multiline />}
        {gallery.length > 0 && (
          <ThumbRow
            label={`Gallery (${gallery.length})`}
            entries={gallery}
            marks={gallery.map((g) => (g.ai ? "AI" : ""))}
          />
        )}
        {projects.map((p, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Row label={`Project: ${p.title.trim() || "Untitled"}`} value={p.videoUrls.filter((u) => u.trim()).join("\n") || "No video links"} multiline />
            {p.images.some(hasImage) && <ThumbRow entries={p.images.filter(hasImage)} />}
          </div>
        ))}
      </div>

      <Divider />

      <div className="flex flex-col gap-4">
        <div>
          <div className="font-heading font-bold text-[15px] text-kelele-dark">
            Not public, for application purposes
          </div>
          <p className="mt-0.5 text-[13px] text-kelele-gray-mid">
            Only our review team sees these answers.
          </p>
        </div>
        <TextField id="apply-references" label="References?" multiline rows={2} maxLength={APPLICATION_TEXT_MAX}
          value={form.references} onChange={(references) => set({ references })} />
        <TextField id="apply-comments" label="Comments?" multiline rows={2} maxLength={APPLICATION_TEXT_MAX}
          value={form.comments} onChange={(comments) => set({ comments })} />
        <TextField id="apply-certificates" label="Certificates?" multiline rows={2} maxLength={APPLICATION_TEXT_MAX}
          value={form.certificates} onChange={(certificates) => set({ certificates })}
          hint="Name them, or paste links to them." />
        <TextField id="apply-heardAbout" label="How did you hear about the platform?" multiline rows={2}
          maxLength={APPLICATION_TEXT_MAX} value={form.heardAbout} onChange={(heardAbout) => set({ heardAbout })} />
      </div>

      <Divider />

      <div className="flex flex-col gap-2">
        <Link href="/terms" target="_blank" rel="noopener noreferrer"
          className="self-start text-sm font-semibold text-kelele-pink hover:underline">
          Read the Terms and Conditions
        </Link>
        <label className="flex items-start gap-2.5 text-sm text-kelele-dark">
          <input
            id="apply-terms"
            type="checkbox"
            checked={form.termsAccepted}
            onChange={(e) => set({ termsAccepted: e.target.checked })}
            aria-invalid={errors.terms ? true : undefined}
            aria-describedby={errors.terms ? "apply-terms-error" : undefined}
            className="mt-0.5 w-4 h-4 shrink-0 accent-kelele-pink"
          />
          <span>
            I confirm everything is correct and truthful, and I accept the Terms and Conditions.
            <span className="text-kelele-pink"> *</span>
          </span>
        </label>
        <FieldError id="apply-terms-error" message={errors.terms} />
      </div>
    </FormCard>
  );
}

function ThumbRow({ label, entries, marks }: { label?: string; entries: ImageEntry[]; marks?: string[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <div className="text-[13px] font-semibold text-kelele-gray-mid">{label}</div>}
      <div className="grid grid-cols-3 gap-2">
        {entries.map((e, i) => (
          <Thumb key={i} entry={e} mark={marks?.[i]} label={`${label ?? "Image"} ${i + 1}`} />
        ))}
      </div>
    </div>
  );
}

function Thumb({ entry, round, mark, label }: { entry: ImageEntry; round?: boolean; mark?: string; label: string }) {
  const local = useObjectUrl(entry.file);
  const src = local ?? entry.uploadedUrl;
  const [broken, setBroken] = useState<string | null>(null);
  const shape = round ? "w-12 h-12 rounded-full" : "w-full h-20 rounded-lg";
  return (
    <div className={`relative overflow-hidden bg-kelele-gray-light border border-kelele-gray-border ${shape}`}>
      {src && broken !== src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={label} className="w-full h-full object-cover" onError={() => setBroken(src)} />
      )}
      {mark && (
        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px] font-semibold">
          {mark}
        </span>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  multiline,
}: {
  label: string;
  value: string;
  multiline?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="text-[13px] font-semibold text-kelele-gray-mid">
        {label}
      </div>
      <div
        className={
          "text-sm text-kelele-dark " + (multiline ? "whitespace-pre-line" : "")
        }
      >
        {value || "Not given"}
      </div>
    </div>
  );
}

function Divider() {
  return <div className="h-px bg-kelele-gray-border my-2" />;
}

function companyRoleLabel(r: import("@/types/creator").CompanyRole) {
  if (r === "founder") return "Founder";
  if (r === "coFounder") return "Co-Founder";
  if (r === "employee") return "Employee";
  return "N/A";
}
