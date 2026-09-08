import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  addDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import {
  creatorFromFirestore,
  creatorToFirestore,
  type Creator,
} from "@/types/creator";

export const creatorsCol = collection(db, "creators");

// Three shapes, one per audience, because Firestore rejects a query that
// could return a document the reader is not allowed to read. Each of these
// matches one branch of the read rule in firestore.rules.
const PUBLIC_STATUSES = ["verified", "verifiedEmerging"] as const;

function mapSnapshot(
  docs: { id: string; data: () => Record<string, unknown> }[],
): Creator[] {
  return docs.map((d) => creatorFromFirestore(d.id, d.data()));
}

/** Verified, public creators. The directory, the auth background, bookmarks. */
export function subscribeCreators(
  onNext: (creators: Creator[]) => void,
  onError?: (e: unknown) => void,
): () => void {
  return onSnapshot(
    query(
      creatorsCol,
      where("isPublic", "==", true),
      where("status", "in", [...PUBLIC_STATUSES]),
    ),
    (snap) => onNext(mapSnapshot(snap.docs)),
    (err) => onError?.(err),
  );
}

/** Every creator. Admin console only: the rule's admin branch permits it. */
export function subscribeAllCreators(
  onNext: (creators: Creator[]) => void,
  onError?: (e: unknown) => void,
): () => void {
  return onSnapshot(
    creatorsCol,
    (snap) => onNext(mapSnapshot(snap.docs)),
    (err) => onError?.(err),
  );
}

/**
 * The signed-in user's own record, whatever its status. A creative who has
 * applied but is still pending must be able to see their own application, and
 * their record is not public by definition.
 */
export function subscribeMyCreators(
  uid: string,
  onNext: (creators: Creator[]) => void,
  onError?: (e: unknown) => void,
): () => void {
  return onSnapshot(
    query(creatorsCol, where("userId", "==", uid)),
    (snap) => onNext(mapSnapshot(snap.docs)),
    (err) => onError?.(err),
  );
}

export async function fetchCreator(id: string): Promise<Creator | null> {
  const snap = await getDoc(doc(db, "creators", id));
  if (!snap.exists()) return null;
  return creatorFromFirestore(snap.id, snap.data() as Record<string, unknown>);
}

export async function addCreator(
  data: Omit<Creator, "id">,
): Promise<string> {
  const ref = await addDoc(creatorsCol, {
    ...creatorToFirestore(data),
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function upsertCreator(
  id: string,
  data: Omit<Creator, "id">,
): Promise<void> {
  await setDoc(
    doc(db, "creators", id),
    {
      ...creatorToFirestore(data),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export async function updateCreator(
  id: string,
  patch: Record<string, unknown>,
): Promise<void> {
  await updateDoc(doc(db, "creators", id), {
    ...patch,
    updatedAt: serverTimestamp(),
  });
}

export async function togglePublic(
  id: string,
  isPublic: boolean,
): Promise<void> {
  await updateCreator(id, { isPublic });
}
