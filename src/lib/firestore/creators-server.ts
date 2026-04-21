import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import {
  creatorFromFirestore,
  type Creator,
} from "@/types/creator";

export async function fetchCreatorServer(id: string): Promise<Creator | null> {
  const snap = await adminDb.collection("creators").doc(id).get();
  if (!snap.exists) return null;
  return creatorFromFirestore(snap.id, snap.data() as Record<string, unknown>);
}

export async function fetchPublicCreatorIdsServer(): Promise<string[]> {
  const snap = await adminDb
    .collection("creators")
    .where("isPublic", "==", true)
    .select()
    .get();
  return snap.docs.map((d) => d.id);
}
