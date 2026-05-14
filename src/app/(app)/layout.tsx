import { TopNav } from "@/components/app-shell/top-nav";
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
      <div className="min-h-screen flex flex-col">
        <TopNav />
        <main className="flex-1">{children}</main>
        {modal}
      </div>
    </AuthGate>
  );
}
