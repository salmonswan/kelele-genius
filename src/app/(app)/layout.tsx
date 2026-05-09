import { TopNav } from "@/components/app-shell/top-nav";

export default function AppShellLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col">
      <TopNav />
      <main className="flex-1">{children}</main>
      {modal}
    </div>
  );
}
