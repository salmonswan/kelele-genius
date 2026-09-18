import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthScreen } from "@/components/auth/auth-screen";
import { resolveRedirectTarget } from "@/lib/redirect-target";
import { getCreatorContactEmail } from "@/cms/site-settings";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next: rawNext } = await searchParams;
  const next = resolveRedirectTarget(typeof rawNext === "string" ? rawNext : null);
  const store = await cookies();
  if (store.get("__kelele_session")) {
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
