import { AppShell } from "@/components/app-shell/app-shell";
import { AuthGate } from "@/components/auth/auth-gate";

export default function AppShellLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <AuthGate>
      <AppShell modal={modal}>{children}</AppShell>
    </AuthGate>
  );
}
