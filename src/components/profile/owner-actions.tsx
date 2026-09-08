"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { ApplyWizard } from "@/components/apply/wizard";
import { creatorToApplyForm } from "@/lib/apply/converters";
import { useCurrentUser } from "@/stores/auth";
import type { PublicCreator } from "@/types/creator";

export function OwnerActions({ creator }: { creator: PublicCreator }) {
  const user = useCurrentUser();
  const [editing, setEditing] = useState(false);

  const isOwner =
    !!user &&
    !user.isGuest &&
    (user.uid === creator.userId || user.role === "admin");

  if (!isOwner) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] border border-kelele-gray-border text-sm font-semibold text-kelele-dark hover:bg-kelele-gray-light"
      >
        <Pencil size={14} />
        Edit profile
      </button>

      {editing && (
        <div className="fixed inset-0 z-50 bg-white overflow-auto">
          <ApplyWizard
            initialForm={creatorToApplyForm(creator)}
            editCreatorId={creator.id}
            onClose={() => setEditing(false)}
            onSuccess={() => {
              /* stay on the wizard success screen; user clicks Close */
            }}
          />
        </div>
      )}
    </>
  );
}
