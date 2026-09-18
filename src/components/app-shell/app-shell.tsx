import { TopNav } from "@/components/app-shell/top-nav";
import { SiteFooter } from "@/components/app-shell/site-footer";

export function AppShell({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal?: React.ReactNode;
}) {
  return (
    <>
      <div
        className="fixed inset-0 -z-10 pointer-events-none opacity-[0.35] bg-[url('/images/noise-light3.png')] bg-cover bg-center"
        aria-hidden
      />
      <div className="min-h-screen flex flex-col">
        <TopNav />
        <main className="flex-1">{children}</main>
        <SiteFooter />
        {modal}
      </div>
    </>
  );
}
