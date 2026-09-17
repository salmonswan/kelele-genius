import { draftMode } from "next/headers";
import { redirect } from "next/navigation";
import { resolveRedirectTarget } from "@/lib/redirect-target";
import { timingSafeEqualString } from "@/lib/timing-safe-equal";

// node:crypto is used below, so this must not run on the edge runtime.
export const runtime = "nodejs";

// Directus opens this in its preview pane. The key proves the request came
// from an editor rather than from anyone who guessed the address, and the
// redirect target is checked so this cannot be used to bounce a visitor off
// the site.
export async function GET(request: Request) {
  const secret = process.env.CMS_PREVIEW_SECRET;
  if (!secret) {
    console.error("[preview] CMS_PREVIEW_SECRET is not set, preview cannot be enabled");
    return new Response("Preview is not configured", { status: 500 });
  }

  const url = new URL(request.url);
  const presented = url.searchParams.get("key") ?? "";

  if (!timingSafeEqualString(presented, secret)) {
    console.error("[preview] rejected a request with a wrong preview key");
    return new Response("Invalid preview key", { status: 401 });
  }

  const draft = await draftMode();
  draft.enable();

  console.log("[preview] draft mode enabled");
  redirect(resolveRedirectTarget(url.searchParams.get("redirect")));
}
