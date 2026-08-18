import { NextResponse } from "next/server";
import { dataset } from "@/sanity/env";

// Both values are already inlined in the client bundle, so this exposes
// nothing new. It exists so a deploy can assert which environment it just
// built rather than inferring it, the same way the bundle grep does for
// Firebase. Pointing an environment at the wrong dataset is silent otherwise.
export async function GET() {
  return NextResponse.json({
    ok: true,
    firebaseProjectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    sanityDataset: dataset,
  });
}
