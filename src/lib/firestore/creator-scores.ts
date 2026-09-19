import { collection, doc, getDoc, getDocs, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { scoreFromFirestore, type CreatorScore } from "@/types/creator-score";

// One document per reviewer, keyed by their uid, so a second reviewer adds a
// sheet of their own instead of overwriting the first one.
export async function fetchCreatorScore(
  creatorId: string,
  reviewerUid: string,
): Promise<CreatorScore | null> {
  const snap = await getDoc(doc(db, "creators", creatorId, "scores", reviewerUid));
  if (!snap.exists()) return null;
  return scoreFromFirestore(reviewerUid, snap.data() ?? {});
}

export async function fetchCreatorScores(creatorId: string): Promise<CreatorScore[]> {
  const snap = await getDocs(collection(db, "creators", creatorId, "scores"));
  return snap.docs.map((d) => scoreFromFirestore(d.id, d.data() ?? {}));
}

export async function saveCreatorScore(
  creatorId: string,
  score: CreatorScore,
): Promise<void> {
  await setDoc(
    doc(db, "creators", creatorId, "scores", score.reviewerUid),
    { ...score, updatedAt: serverTimestamp() },
    { merge: true },
  );
}
