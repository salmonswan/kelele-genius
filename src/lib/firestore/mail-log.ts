import { collection, getDocs, query, Timestamp, where } from "firebase/firestore";
import { db } from "@/lib/firebase/client";

// What the app has emailed an applicant. Written only by the server. An
// admin reads it, so the review panel can say whether a decision was ever
// written to the person it was made about.
export interface MailLogEntry {
  key: string;
  status: string;
  at: Date | null;
  sentBy: string | null;
}

export async function fetchMailLog(creatorId: string): Promise<MailLogEntry[]> {
  const snap = await getDocs(query(collection(db, "mailLog"), where("creatorId", "==", creatorId)));
  return snap.docs
    .map((d) => {
      const x = d.data();
      return {
        key: typeof x.key === "string" ? x.key : "",
        status: typeof x.status === "string" ? x.status : "",
        at: x.at instanceof Timestamp ? x.at.toDate() : null,
        sentBy: typeof x.sentBy === "string" ? x.sentBy : null,
      };
    })
    .sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0));
}
