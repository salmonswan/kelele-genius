"use client";

import { Plus, Trash2, X } from "lucide-react";
import {
  emptyImage,
  MAX_GALLERY,
  MAX_PROJECT_DESCRIPTION,
  MAX_PROJECT_IMAGES,
  MAX_PROJECT_VIDEOS,
  MAX_PROJECTS,
  MAX_VIDEOS,
  type ApplyForm,
  type ImageEntry,
  type ProjectEntry,
  type SetForm,
} from "@/lib/apply/schema";
import { FieldError, FieldLabel, FormCard, TextField, inputClass } from "./form-primitives";
import { ImageSlot } from "./image-slot";
import { PhotoField } from "./photo-field";
import { useFocusNew } from "./use-focus-new";

const HERO_TEXT = "Upload three Images of your absolute best work! These represent your profile over all.";
const HERO_HINT = "🚀 The platform displays images in landscape format the best.";
const VIDEO_TEXT = "Paste the full url of your videos (like: https://www.youtube.com/watch?v=i1IVak5GxdE )";
const VIDEO_HINT =
  "🚀 Best practice is to edit a snappy showreel of all your best snippets, rather than link whole projects.";

const VIDEO_SITES =
  "YouTube, Vimeo, Instagram and TikTok videos play on your profile. Instagram and TikTok posts must be public. Other links show as a link.";

const Hint = ({ children, id }: { children: React.ReactNode; id?: string }) => (
  <p id={id} className="text-[12px] text-kelele-gray-mid">
    {children}
  </p>
);

const AddButton = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <button
    type="button"
    onClick={onClick}
    className="inline-flex items-center gap-2 self-start px-4 py-2.5 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light"
  >
    <Plus size={16} /> {children}
  </button>
);

export function StepUploads({
  form,
  set,
  errors = {},
}: {
  form: ApplyForm;
  set: SetForm;
  errors?: Record<string, string>;
}) {
  const focusNew = useFocusNew();

  // Every change is made to the latest form (see SetForm): a picture that
  // finishes shrinking late must not undo a picture picked after it.
  function setHero(i: number, next: ImageEntry) {
    set((prev) => ({ heroImages: prev.heroImages.map((h, j) => (j === i ? next : h)) }));
  }
  function setProject(i: number, change: (p: ProjectEntry) => Partial<ProjectEntry>) {
    set((prev) => ({
      projects: prev.projects.map((p, j) => (j === i ? { ...p, ...change(p) } : p)),
    }));
  }

  return (
    <FormCard title="Uploads">
      <PhotoField form={form} set={set} error={errors.photo} />

      {/* Hero images */}
      <div
        id="apply-heroImages"
        tabIndex={-1}
        role="group"
        aria-labelledby="apply-heroImages-label"
        className="mt-2 flex flex-col gap-1.5 focus:outline-none"
        aria-describedby={errors.heroImages ? "apply-heroImages-error" : undefined}
      >
        <span id="apply-heroImages-label">
          <FieldLabel required>Your Hero-Images</FieldLabel>
        </span>
        <Hint>{HERO_TEXT}</Hint>
        <Hint>{HERO_HINT}</Hint>
        <div className="mt-1 grid gap-3 sm:grid-cols-3">
          {form.heroImages.map((h, i) => (
            <ImageSlot
              key={i}
              entry={h}
              onChange={(next) => setHero(i, next)}
              label={`Hero image ${i + 1}`}
              height={120}
            />
          ))}
        </div>
        <Hint>(2 MB max per image)</Hint>
        <FieldError id="apply-heroImages-error" message={errors.heroImages} />
      </div>

      {/* Videos */}
      <div className="mt-2 flex flex-col gap-1.5">
        <FieldLabel>Videos or Showreel</FieldLabel>
        <Hint>{VIDEO_TEXT}</Hint>
        <Hint>{VIDEO_HINT}</Hint>
        <Hint>{VIDEO_SITES}</Hint>
        <LinkList
          idPrefix="apply-video"
          label="Video link"
          values={form.videoUrls}
          max={MAX_VIDEOS}
          errors={errors}
          onChange={(videoUrls) => set({ videoUrls })}
          addLabel="Add video"
        />
        <Hint>(3 videos max)</Hint>
      </div>

      {/* Gallery */}
      <div className="mt-2 flex flex-col gap-1.5">
        <FieldLabel>Gallery</FieldLabel>
        <Hint>If you want to upload more of your work, go ahead:</Hint>
        <div className="mt-1 grid gap-3 sm:grid-cols-3">
          {form.gallery.map((g, i) => (
            <div key={i} className="flex flex-col gap-1.5">
              <ImageSlot
                entry={g}
                onChange={(next) =>
                  set((prev) => ({
                    gallery:
                      next.file || next.uploadedUrl
                        ? prev.gallery.map((x, j) => (j === i ? { ...x, ...next } : x))
                        : prev.gallery.filter((_, j) => j !== i),
                  }))
                }
                label={`Gallery image ${i + 1}`}
                height={120}
              />
              <label className="flex items-center gap-2 text-[13px] text-kelele-dark">
                <input
                  type="checkbox"
                  checked={g.ai}
                  onChange={(e) => {
                    const ai = e.target.checked;
                    set((prev) => ({ gallery: prev.gallery.map((x, j) => (j === i ? { ...x, ai } : x)) }));
                  }}
                  className="w-4 h-4 accent-kelele-pink"
                />
                created with AI?
              </label>
            </div>
          ))}
        </div>
        {form.gallery.length < MAX_GALLERY && (
          <AddButton onClick={() => set((prev) => ({ gallery: [...prev.gallery, { ...emptyImage(), ai: false }] }))}>
            Add image
          </AddButton>
        )}
        <Hint>(9 images max / 2 MB max per image)</Hint>
      </div>

      {/* Projects */}
      <div className="mt-2 flex flex-col gap-3">
        <FieldLabel>Projects</FieldLabel>
        <Hint>
          Optional. Show one job as a set, for example a campaign or a music
          video, with its title, videos and pictures. Each project gets its own
          tile on your profile.
        </Hint>
        {form.projects.map((p, i) => (
          <div key={i} className="p-4 rounded-xl border border-kelele-gray-border flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-kelele-dark">Project {i + 1}</span>
              <div className="flex-1" />
              <button
                type="button"
                onClick={() => set((prev) => ({ projects: prev.projects.filter((_, j) => j !== i) }))}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-kelele-gray-mid hover:text-kelele-dark"
              >
                <Trash2 size={14} /> Remove project
              </button>
            </div>
            <TextField
              id={`apply-project-${i}-title`}
              error={errors[`project-${i}-title`]}
              label="Project title"
              required
              value={p.title}
              onChange={(title) => setProject(i, () => ({ title }))}
              placeholder='e.g. "MTN Brand Campaign"'
            />
            <TextField
              id={`apply-project-${i}-description`}
              error={errors[`project-${i}-description`]}
              label="Short description"
              multiline
              rows={3}
              maxLength={MAX_PROJECT_DESCRIPTION}
              value={p.description}
              onChange={(description) => setProject(i, () => ({ description }))}
              placeholder="What was the job, who was it for, and what did you do?"
            />
            <div className="flex flex-col gap-1.5">
              <FieldLabel>Video links</FieldLabel>
              <LinkList
                idPrefix={`apply-project-${i}-video`}
                label={`Project ${i + 1} video link`}
                values={p.videoUrls}
                max={MAX_PROJECT_VIDEOS}
                errors={errors}
                onChange={(videoUrls) => setProject(i, () => ({ videoUrls }))}
                addLabel="Add video"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <FieldLabel>Uploads</FieldLabel>
              <div className="grid gap-3 grid-cols-2 sm:grid-cols-3">
                {p.images.map((img, j) => (
                  <ImageSlot
                    key={j}
                    entry={img}
                    onChange={(next) =>
                      setProject(i, (cur) => ({
                        images:
                          next.file || next.uploadedUrl
                            ? cur.images.map((x, k) => (k === j ? next : x))
                            : cur.images.filter((_, k) => k !== j),
                      }))
                    }
                    label={`Project ${i + 1} image ${j + 1}`}
                    height={100}
                  />
                ))}
              </div>
              {p.images.length < MAX_PROJECT_IMAGES && (
                <AddButton onClick={() => setProject(i, (cur) => ({ images: [...cur.images, emptyImage()] }))}>
                  Add image
                </AddButton>
              )}
            </div>
          </div>
        ))}
        {form.projects.length < MAX_PROJECTS && (
          <AddButton
            onClick={() => {
              focusNew(`apply-project-${form.projects.length}-title`);
              set((prev) => ({ projects: [...prev.projects, { title: "", description: "", videoUrls: [""], images: [] }] }));
            }}
          >
            Create new project
          </AddButton>
        )}
      </div>
    </FormCard>
  );
}

// A list of link boxes with Add and remove buttons. Box i has the id
// `${idPrefix}-${i}` and shows the error keyed the same way, minus "apply-".
function LinkList({
  idPrefix,
  label,
  values,
  max,
  errors,
  onChange,
  addLabel,
}: {
  idPrefix: string;
  label: string;
  values: string[];
  max: number;
  errors: Record<string, string>;
  onChange: (next: string[]) => void;
  addLabel: string;
}) {
  const focusNew = useFocusNew();
  return (
    <>
      {values.map((v, i) => {
        const id = `${idPrefix}-${i}`;
        const error = errors[id.replace(/^apply-/, "")];
        return (
          <div key={i} className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <input
                id={id}
                type="url"
                inputMode="url"
                value={v}
                onChange={(e) => onChange(values.map((x, j) => (j === i ? e.target.value : x)))}
                placeholder="https://"
                aria-label={values.length > 1 ? `${label} ${i + 1}` : label}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-error` : undefined}
                className={inputClass(error) + " flex-1 min-w-0"}
              />
              {values.length > 1 && (
                <button
                  type="button"
                  onClick={() => onChange(values.filter((_, j) => j !== i))}
                  className="p-2 text-kelele-gray-mid hover:text-kelele-dark"
                  aria-label={`Remove ${label.toLowerCase()} ${i + 1}`}
                >
                  <X size={18} />
                </button>
              )}
            </div>
            <FieldError id={`${id}-error`} message={error} />
          </div>
        );
      })}
      {values.length < max && (
        <AddButton
          onClick={() => {
            focusNew(`${idPrefix}-${values.length}`);
            onChange([...values, ""]);
          }}
        >
          {addLabel}
        </AddButton>
      )}
    </>
  );
}
