import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { userFromFirestore } from "@/types/user";
import { decidePowers, type Decision, type PowersChange } from "./decide";

export interface Person {
  uid: string;
  name: string;
  email: string;
  role: "finder" | "creative" | "admin";
  isAdmin: boolean;
  reviewCategories: string[];
}

// Every account, in one read. The browser searches and filters. Fine for a
// few thousand accounts; page it before it grows past that.
export async function listPeople(): Promise<Person[]> {
  const snap = await adminDb.collection("users").get();
  return snap.docs
    .map((d) => {
      const u = userFromFirestore(d.id, d.data());
      return {
        uid: u.uid,
        name: u.name,
        email: u.email,
        role: u.role,
        isAdmin: u.isAdmin,
        reviewCategories: u.reviewCategories,
      };
    })
    .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
}

// Reads the target and every admin record inside the transaction, so two
// admins removing each other at the same moment cannot both succeed: the
// second one's reads are stale and Firestore reruns it.
export async function setPowers(
  callerUid: string,
  targetUid: string,
  change: PowersChange,
): Promise<Decision> {
  const users = adminDb.collection("users");
  return adminDb.runTransaction(async (tx) => {
    const targetRef = users.doc(targetUid);
    const [targetSnap, newAdmins, oldAdmins] = await Promise.all([
      tx.get(targetRef),
      tx.get(users.where("isAdmin", "==", true)),
      tx.get(users.where("role", "==", "admin")),
    ]);
    const adminUids = [
      ...new Set([...newAdmins.docs, ...oldAdmins.docs].map((d) => d.id)),
    ];
    const data = targetSnap.data();
    const decision = decidePowers({
      callerUid,
      targetUid,
      target: targetSnap.exists
        ? { role: data?.role, isAdmin: data?.isAdmin }
        : null,
      adminUids,
      change,
    });
    if (decision.ok) {
      tx.update(targetRef, {
        isAdmin: change.isAdmin,
        reviewCategories: change.reviewCategories,
      });
    }
    return decision;
  });
}
