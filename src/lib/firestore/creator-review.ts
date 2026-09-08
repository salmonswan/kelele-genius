import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase/client";

export type CreatorReview = {
  reviewNotes: string;
  reviewedBy: string;
  reviewedAt: string;
  reapplyAfter: string;
};

const EMPTY: CreatorReview = {
  reviewNotes: "",
  reviewedBy: "",
  reviewedAt: "",
  reapplyAfter: "",
};

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

/**
 * Reads the four reviewer fields off a creator-shaped object. Used as the
 * fallback for records the migration has not moved yet, and nowhere else once
 * it has run.
 */
export function reviewFromCreator(
  creator: Record<string, unknown>,
): CreatorReview {
  return {
    reviewNotes: str(creator.reviewNotes),
    reviewedBy: str(creator.reviewedBy),
    reviewedAt: str(creator.reviewedAt),
    reapplyAfter: str(creator.reapplyAfter),
  };
}

// One document per creator. A fixed id keeps the write idempotent and means a
// reviewer never creates a second, competing note.
const REVIEW_DOC = "current";

export async function fetchCreatorReview(
  id: string,
): Promise<CreatorReview | null> {
  const snap = await getDoc(doc(db, "creators", id, "review", REVIEW_DOC));
  if (!snap.exists()) return null;
  return reviewFromCreator(snap.data() ?? {});
}

export async function saveCreatorReview(
  id: string,
  review: CreatorReview,
): Promise<void> {
  await setDoc(
    doc(db, "creators", id, "review", REVIEW_DOC),
    { ...review, updatedAt: serverTimestamp() },
    { merge: true },
  );
}

export const EMPTY_REVIEW = EMPTY;
