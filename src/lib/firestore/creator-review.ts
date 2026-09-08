import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import {
  type CreatorReview,
  EMPTY_REVIEW,
  reviewFromCreator,
} from "@/types/creator-review";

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

export type { CreatorReview };
export { EMPTY_REVIEW, reviewFromCreator };
