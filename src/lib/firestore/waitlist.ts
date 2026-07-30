import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/client";

export interface WaitlistEntry {
  name: string;
  email: string;
  skills: string;
  summary: string;
}

// Keyed by lowercased email so re-submits update the same row (matches the
// Flutter coming-soon form: waitlist/{email}).
export async function submitWaitlist(entry: WaitlistEntry): Promise<void> {
  const email = entry.email.trim().toLowerCase();
  await setDoc(doc(db, "waitlist", email), {
    name: entry.name.trim(),
    email,
    skills: entry.skills.trim(),
    summary: entry.summary.trim(),
    createdAt: serverTimestamp(),
  });
}
