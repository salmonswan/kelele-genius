import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthScreen } from "@/components/auth/auth-screen";
import { resolveRedirectTarget } from "@/lib/redirect-target";
import { getCreatorContactEmail } from "@/cms/site-settings";

export default async function LoginPage({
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
