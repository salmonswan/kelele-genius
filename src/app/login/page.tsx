import { redirect } from "next/navigation";
import { AuthScreen } from "@/components/auth/auth-screen";
import { resolveRedirectTarget } from "@/lib/redirect-target";
import { shouldSkipAuthScreen } from "@/lib/auth/auth-page-guard";
import { getCreatorContactEmail } from "@/cms/site-settings";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawNext = params.next;
  const next = resolveRedirectTarget(typeof rawNext === "string" ? rawNext : null);
  if (await shouldSkipAuthScreen(params)) {
    redirect(next);
  }
  const contactEmail = await getCreatorContactEmail();
  // Someone arriving with a next address is on their way somewhere, so skip
  // the finder or creator choice and show the sign-in form directly.
  return (
    <AuthScreen
      initialView={next === "/" ? "landing" : "finder"}
      initialMode="login"
      next={next}
      contactEmail={contactEmail}
    />
  );
}
