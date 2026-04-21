import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  addDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import {
  creatorFromFirestore,
  creatorToFirestore,
  type Creator,
} from "@/types/creator";

export const creatorsCol = collection(db, "creators");

export function subscribeCreators(
  onNext: (creators: Creator[]) => void,
  onError?: (e: unknown) => void,
): () => void {
  return onSnapshot(
    creatorsCol,
    (snap) => {
      const list = snap.docs.map((d) =>
        creatorFromFirestore(d.id, d.data() as Record<string, unknown>),
      );
      onNext(list);
    },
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
