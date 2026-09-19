"use client";

import Image from "next/image";
import type { ApplyForm } from "@/lib/apply/schema";
import { specialtyLabels } from "@/lib/constants";
import { FormCard } from "./form-primitives";
import { experienceBand } from "@/types/creator";

export function StepReview({ form }: { form: ApplyForm }) {
  const completeSamples = form.samples.filter(
    (s) => s.title.trim().length > 0 && (s.file || s.uploadedUrl),
  );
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
          (form.mainDiscipline ?? "—") +
          (form.mainSpecifications.length ? ` · ${form.mainSpecifications.join(", ")}` : "") +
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
                `${s.discipline}${s.specifications.length ? ` · ${s.specifications.join(", ")}` : ""} · ${experienceBand(s.years).label} yrs`,
            )
            .join(", ")}
        />
      )}

      <Divider />

      {form.specialties.length > 0 && (
        <Row
          label="Specialties"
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
        form.featuredVideo ||
        extLinks.length > 0) && <Divider />}
      {form.behance && <Row label="Behance" value={form.behance} />}
      {form.instagram && <Row label="Instagram" value={form.instagram} />}
      {form.youtube && <Row label="YouTube" value={form.youtube} />}
      {form.linkedin && <Row label="LinkedIn" value={form.linkedin} />}
      {form.website && <Row label="Website" value={form.website} />}
      {form.otherLink && <Row label="Other" value={form.otherLink} />}
      {form.featuredVideo && (
        <Row label="Featured video" value={form.featuredVideo} />
      )}
      {extLinks.length > 0 && (
        <Row
          label="Resources"
          value={extLinks.map((e) => `${e.label} → ${e.url}`).join("\n")}
          multiline
        />
      )}

      <Divider />

      <div>
        <div className="text-[13px] font-semibold text-kelele-gray-mid mb-2">
          Work samples ({completeSamples.length})
        </div>
        <div className="grid grid-cols-3 gap-3">
          {completeSamples.map((s, i) => (
            <SamplePreview key={i} sample={s} />
          ))}
        </div>
      </div>
    </FormCard>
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
        {value || "—"}
      </div>
    </div>
  );
}

function Divider() {
  return <div className="h-px bg-kelele-gray-border my-2" />;
}

function SamplePreview({
  sample,
}: {
  sample: import("@/lib/apply/schema").WorkSampleEntry;
}) {
  const url = sample.file
    ? URL.createObjectURL(sample.file)
    : sample.uploadedUrl;
  return (
    <div className="rounded-lg overflow-hidden border border-kelele-gray-border bg-white">
      {url ? (
        <Image
          src={url}
          alt={sample.title}
          width={200}
          height={120}
          unoptimized
          className="w-full h-20 object-cover"
        />
      ) : (
        <div className="h-20 bg-kelele-gray-light" />
      )}
      <div className="p-2 text-[12px] font-medium text-kelele-dark truncate">
        {sample.title}
      </div>
    </div>
  );
}

function companyRoleLabel(r: import("@/types/creator").CompanyRole) {
  if (r === "founder") return "Founder";
  if (r === "coFounder") return "Co-Founder";
  if (r === "employee") return "Employee";
  return "N/A";
}
