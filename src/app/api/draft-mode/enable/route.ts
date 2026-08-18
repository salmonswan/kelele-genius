import { defineEnableDraftMode } from "next-sanity/draft-mode";
import { getReadToken } from "@/sanity/env";
import { client } from "@/sanity/lib/client";

// Built lazily so the token is read at request time. Building it at module
// scope would capture whatever the environment held when the module first
// loaded, which is not where a runtime secret should be pinned.
let handler: { GET: (request: Request) => Promise<Response> } | null = null;

function getHandler(token: string) {
  if (!handler) {
    handler = defineEnableDraftMode({ client: client.withConfig({ token }) });
  }
  return handler;
}

export async function GET(request: Request) {
  const token = getReadToken();
  if (!token) {
    console.error("[draft-mode] SANITY_API_READ_TOKEN is not set, preview cannot be enabled");
    return new Response("Preview is not configured", { status: 500 });
  }
  return getHandler(token).GET(request);
}
