"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import type { PublicCreator } from "@/types/creator";
import type { CreatorContact } from "@/types/creator-contact";
import { ProfileContent } from "./profile-content";
import { ProfileModal } from "./profile-modal";
import { ProfileSidePanel, useWideScreen } from "./profile-side-panel";

/**
 * Opens the full profile layout in a window over the page, for a profile
 * that is not public yet. The public /profile/{id} page answers 404 until a
 * profile is verified and published, on purpose, so a reviewer or an
 * applicant sent there sees "not found". This shows the same layout from a
 * record the viewer was already allowed to load, and adds no address that
 * could confirm someone applied.
 *
 * With `side`, a wide screen gets the profile docked beside the page instead,
 * so a reviewer can read it while scoring. A narrow screen still gets the
 * window, since there is no room for both.
 */
export function ProfilePreviewButton({
  creator,
  contact,
  label = "View full profile",
  note,
  className,
  onOpen,
  onClose,
  side = false,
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
  side?: boolean;
}) {
  const [shown, setShown] = useState<PublicCreator | null>(null);
  const [shownContact, setShownContact] = useState<CreatorContact | null | undefined>(undefined);
  const wide = useWideScreen();
  const docked = side && wide;

  function open() {
    // A second press on the docked panel's button closes it again.
    if (shown && docked) {
      close();
      return;
    }
    onOpen?.();
    setShown(typeof creator === "function" ? creator() : creator);
    setShownContact(typeof contact === "function" ? contact() : contact);
  }

  function close() {
    setShown(null);
    onClose?.();
  }

  const content = shown && (
    <ProfileContent
      creator={shown}
      variant="modal"
      preview
      previewNote={note}
      contact={shownContact}
    />
  );

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-expanded={docked ? shown !== null : undefined}
        className={
          className ??
          "inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] border border-kelele-gray-border text-sm font-semibold text-kelele-dark hover:bg-kelele-gray-light"
        }
      >
        <Eye size={14} />
        {shown && docked ? "Hide full profile" : label}
      </button>
      {shown &&
        (docked ? (
          <ProfileSidePanel onClose={close}>{content}</ProfileSidePanel>
        ) : (
          <ProfileModal onClose={close}>{content}</ProfileModal>
        ))}
    </>
  );
}
