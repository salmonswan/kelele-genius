import { draftMode } from "next/headers";
import { redirect } from "next/navigation";
import { resolveRedirectTarget } from "@/lib/redirect-target";

export async function GET(request: Request) {
  const draft = await draftMode();
  draft.disable();

  const requested = new URL(request.url).searchParams.get("redirect");
  redirect(resolveRedirectTarget(requested));
}
