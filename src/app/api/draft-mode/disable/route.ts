import { draftMode } from "next/headers";
import { redirect } from "next/navigation";

export async function GET(request: Request) {
  const draft = await draftMode();
  draft.disable();

  const requested = new URL(request.url).searchParams.get("redirect");
  // Only same-site paths. A bare "//evil.example" is a protocol-relative URL
  // and would be an open redirect, so it is rejected along with everything
  // that is not a plain path.
  const target =
    requested && requested.startsWith("/") && !requested.startsWith("//") ? requested : "/";

  redirect(target);
}
