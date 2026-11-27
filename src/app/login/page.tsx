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
  // The landing card lives on the homepage now. /login opens the sign-in form,
  // or the creator card when the homepage link asks for it.
  return (
    <AuthScreen
      initialView={params.view === "creator" ? "creator" : "finder"}
      initialMode="login"
      next={next}
      contactEmail={contactEmail}
    />
  );
}
