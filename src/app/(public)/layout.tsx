import { draftMode } from "next/headers";
import { AppShell } from "@/components/app-shell/app-shell";
import { DraftModeBanner } from "@/components/content/draft-mode-banner";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // draftMode() only makes a request dynamic when the draft cookie is present,
  // so this does not force every public page to render per request.
  const { isEnabled } = await draftMode();

  return (
    <AppShell>
      {isEnabled ? <DraftModeBanner /> : null}
      {children}
    </AppShell>
  );
}
