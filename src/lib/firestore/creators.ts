import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import {
  creatorFromFirestore,
  creatorToFirestore,
  type Creator,
  type CreatorDraft,
} from "@/types/creator";
import {
  applicationFromMap,
  type CreatorApplication,
} from "@/types/creator-application";
import {
  contactFromMap,
  hasAnyContact,
  type CreatorContact,
} from "@/types/creator-contact";

export const creatorsCol = collection(db, "creators");

// Four shapes, one per audience, because Firestore rejects a query that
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
 * The applications a peer reviewer may open: those whose main skill is in
 * their categories. The rule refuses this query unless it names categories
 * the reviewer holds, so never widen it. An empty list asks for nothing.
 */
export function subscribeReviewCreators(
  categories: readonly string[],
  onNext: (creators: Creator[]) => void,
  onError?: (e: unknown) => void,
): () => void {
  if (categories.length === 0) {
    onNext([]);
    return () => {};
  }
  return onSnapshot(
    query(creatorsCol, where("primarySkill", "in", [...categories])),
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

// The answers only reviewers see. What the form sends: the terms time is
// stamped by the server when the record is saved.
export type ApplicationAnswers = Omit<CreatorApplication, "termsAcceptedAt">;

function applicationRef(creatorId: string) {
  return doc(db, "creators", creatorId, "application", "current");
}

function applicationWrite(answers: ApplicationAnswers) {
  return {
    ...answers,
    termsAcceptedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

// Contact details, for members only. See src/types/creator-contact.ts for
// why they are not on the creator document.
function contactRef(creatorId: string) {
  return doc(db, "creators", creatorId, "contact", "current");
}

function contactWrite(contact: CreatorContact) {
  return { ...contact, updatedAt: serverTimestamp() };
}

/**
 * A creator's contact details, or null when they gave none. The rules
 * refuse this read for a visitor who is not signed in, and the caller must
 * treat that refusal as an error, not as "no details".
 *
 * A creator that has not been moved yet has no private record, so the
 * details are still on the creator document, and are read from there.
 */
export async function fetchCreatorContact(
  creatorId: string,
): Promise<CreatorContact | null> {
  const snap = await getDoc(contactRef(creatorId));
  if (snap.exists()) return contactFromMap(snap.data() ?? {});
  const legacy = await getDoc(doc(db, "creators", creatorId));
  if (!legacy.exists()) return null;
  const contact = contactFromMap(legacy.data() ?? {});
  return hasAnyContact(contact) ? contact : null;
}

export async function fetchCreatorApplication(
  creatorId: string,
): Promise<CreatorApplication | null> {
  const snap = await getDoc(applicationRef(creatorId));
  if (!snap.exists()) return null;
  return applicationFromMap(snap.data() ?? {});
}

/**
 * A brand new application. userId, status and isPublic are set here, not by
 * the caller: a fresh application always starts owned by the submitting
 * user, pending, and unpublished, which is also what the Firestore create
 * rule requires the document to look like. The private answers are written
 * in the same batch, so an application is never saved without them.
 */
export async function addCreator(
  ownerUid: string,
  data: CreatorDraft,
  answers: ApplicationAnswers,
  contact: CreatorContact,
): Promise<string> {
  const ref = doc(creatorsCol);
  const batch = writeBatch(db);
  batch.set(ref, {
    ...creatorToFirestore(data),
    userId: ownerUid,
    status: "pending",
    isPublic: false,
    featured: false,
    createdAt: serverTimestamp(),
  });
  batch.set(applicationRef(ref.id), applicationWrite(answers));
  batch.set(contactRef(ref.id), contactWrite(contact));
  await batch.commit();
  return ref.id;
}

/**
 * An edit to an existing record. This must never write userId, status,
 * isPublic or featured: those are admin-owned, and a merge write that
 * touched them would unpublish, demote, or reassign ownership of a
 * creator's record every time anyone (including an admin) saves an edit.
 */
export async function upsertCreator(
  id: string,
  data: CreatorDraft,
  answers: ApplicationAnswers,
  contact: CreatorContact,
): Promise<void> {
  const batch = writeBatch(db);
  batch.set(
    doc(db, "creators", id),
    {
      ...creatorToFirestore(data),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
  batch.set(applicationRef(id), applicationWrite(answers));
  batch.set(contactRef(id), contactWrite(contact));
  await batch.commit();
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
