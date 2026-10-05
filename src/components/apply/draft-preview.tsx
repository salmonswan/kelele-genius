"use client";

import { useRef } from "react";
import { buildCreatorDraft } from "@/lib/apply/build-draft";
import type { ApplyForm, ImageEntry } from "@/lib/apply/schema";
import { ProfilePreviewButton } from "@/components/profile/profile-preview";
import type { PublicCreator } from "@/types/creator";
import type { CreatorContact } from "@/types/creator-contact";

/**
 * Shows the application as the profile it would become, before it is sent.
 * Built by the same function Submit uses, so the preview cannot drift from
 * what gets saved.
 *
 * A picture that has finished uploading is shown from its stored address.
 * One still on its way is shown straight from the browser, through a
 * temporary address that is released when the window closes.
 */
export function DraftPreviewButton({ form }: { form: ApplyForm }) {
  const temporary = useRef<string[]>([]);
  const builtContact = useRef<CreatorContact | null>(null);

  function local(file: Blob | null): string {
    if (!file) return "";
    const url = URL.createObjectURL(file);
    temporary.current.push(url);
    return url;
  }

  function release() {
    for (const url of temporary.current) URL.revokeObjectURL(url);
    temporary.current = [];
  }

  function build(): PublicCreator {
    const urlOf = (e: ImageEntry) => e.uploadedUrl ?? local(e.file);
    const photoUrl = form.photoUrl ?? local(form.photoFile);
    const { creatorData, contact } = buildCreatorDraft(form, urlOf, photoUrl);
    builtContact.current = contact;
    return {
      ...creatorData,
      id: "preview",
      userId: null,
      status: "pending",
      isPublic: false,
      featured: false,
    } as PublicCreator;
  }

  return (
    <ProfilePreviewButton
      creator={build}
      contact={() => builtContact.current}
      label="Preview my profile"
      note="This is a preview of your profile. Nothing is saved until you submit, and it is not public until it is verified."
      onClose={release}
    />
  );
}
