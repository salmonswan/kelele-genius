import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import {
  creatorFromFirestore,
  toPublicCreator,
  type Creator,
  type PublicCreator,
} from "@/types/creator";

const PUBLIC_STATUSES = ["verified", "verifiedEmerging"];

function isPubliclyVisible(creator: Creator): boolean {
  return creator.isPublic && PUBLIC_STATUSES.includes(creator.status);
}

export async function fetchCreatorServer(id: string): Promise<Creator | null> {
  const snap = await adminDb.collection("creators").doc(id).get();
  if (!snap.exists) return null;
  return creatorFromFirestore(snap.id, snap.data() as Record<string, unknown>);
}

/**
 * Returns null for a creator who is not verified and public, so an unverified
 * or rejected applicant has no page rather than a page that says they were
 * turned down. The URL must not confirm that someone ever applied.
 */
export async function fetchPublicCreatorServer(
  id: string,
): Promise<PublicCreator | null> {
  const creator = await fetchCreatorServer(id);
  if (!creator || !isPubliclyVisible(creator)) return null;
  return toPublicCreator(creator);
}

export async function fetchPublicCreatorIdsServer(): Promise<string[]> {
  const snap = await adminDb
    .collection("creators")
    .where("isPublic", "==", true)
    .where("status", "in", PUBLIC_STATUSES)
    .select()
    .get();
  return snap.docs.map((d) => d.id);
}
