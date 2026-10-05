"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import type { PublicCreator } from "@/types/creator";
import type { CreatorContact } from "@/types/creator-contact";
import { ProfileContent } from "./profile-content";
import { ProfileModal } from "./profile-modal";

/**
 * Opens the full profile layout in a window over the page, for a profile
 * that is not public yet. The public /profile/{id} page answers 404 until a
 * profile is verified and published, on purpose, so a reviewer or an
 * applicant sent there sees "not found". This shows the same layout from a
 * record the viewer was already allowed to load, and adds no address that
 * could confirm someone applied.
 */
export function ProfilePreviewButton({
  creator,
  contact,
  label = "View full profile",
  note,
  className,
  onOpen,
  onClose,
}: {
  // A function is called only when the window opens, for a caller that has
  // to build the record first.
  creator: PublicCreator | (() => PublicCreator);
  // The contact details, when the caller holds them. A function is read
  // after `creator`, for a caller that builds both together. Left out, the
  // contact card loads them for the signed-in viewer.
  contact?: CreatorContact | null | (() => CreatorContact | null);
  label?: string;
  note?: string;
  className?: string;
  onOpen?: () => void;
  onClose?: () => void;
}) {
  const [shown, setShown] = useState<PublicCreator | null>(null);
  const [shownContact, setShownContact] = useState<CreatorContact | null | undefined>(undefined);

  function open() {
    onOpen?.();
    setShown(typeof creator === "function" ? creator() : creator);
    setShownContact(typeof contact === "function" ? contact() : contact);
  }

  function close() {
    setShown(null);
    onClose?.();
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        className={
          className ??
          "inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] border border-kelele-gray-border text-sm font-semibold text-kelele-dark hover:bg-kelele-gray-light"
        }
      >
        <Eye size={14} />
        {label}
      </button>
      {shown && (
        <ProfileModal onClose={close}>
          <ProfileContent
            creator={shown}
            variant="modal"
            preview
            previewNote={note}
            contact={shownContact}
          />
        </ProfileModal>
      )}
    </>
  );
}
