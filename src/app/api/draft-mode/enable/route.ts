import { defineEnableDraftMode } from "next-sanity/draft-mode";
import { getReadToken } from "@/sanity/env";
import { client } from "@/sanity/lib/client";

// Built fresh on every request, from that request's token. Building it once,
// whether at module scope or memoized after the first request, would pin
// whatever the environment held at that moment for the life of the process,
// which is not where a runtime secret should be pinned.
export async function GET(request: Request) {
  const token = getReadToken();
  if (!token) {
    console.error("[draft-mode] SANITY_API_READ_TOKEN is not set, preview cannot be enabled");
    return new Response("Preview is not configured", { status: 500 });
  }
  return defineEnableDraftMode({ client: client.withConfig({ token }) }).GET(request);
}
