import { NextResponse } from "next/server";
import { cmsUrl } from "@/cms/env";

// Both values are already inlined in the client bundle, so this exposes
// nothing new. It exists so a deploy can assert which environment it just
// built rather than inferring it. Pointing an environment at the wrong CMS is
// silent otherwise, and a staging build wired to the production CMS would let
// a staging edit change live content.
export async function GET() {
  return NextResponse.json({
    ok: true,
    firebaseProjectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    cms: cmsUrl,
  });
}
