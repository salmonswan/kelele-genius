import { redirect } from "next/navigation";
import { AuthScreen } from "@/components/auth/auth-screen";
import { resolveRedirectTarget } from "@/lib/redirect-target";
import { shouldSkipAuthScreen } from "@/lib/auth/auth-page-guard";
import { getCreatorContactEmail } from "@/cms/site-settings";

export default async function SignupPage({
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
  return (
    <AuthScreen
      initialView="finder"
      initialMode="signup"
      next={next}
      contactEmail={contactEmail}
    />
  );
}
