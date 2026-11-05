import { draftMode } from "next/headers";
import { redirect } from "next/navigation";
import { resolveRedirectTarget } from "@/lib/redirect-target";

// The "Exit preview" link in DraftModeBanner. It needs no key: turning draft
// mode off only ever shows a person less. The target is checked for the
// same reason as on the way in, so this cannot bounce a visitor off the site.
export async function GET(request: Request) {
  const draft = await draftMode();
  draft.disable();
  console.log("[preview] draft mode turned off");
  redirect(resolveRedirectTarget(new URL(request.url).searchParams.get("redirect")));
}
