import { TopNav } from "@/components/app-shell/top-nav";
import { SiteFooter } from "@/components/app-shell/site-footer";
import { GrainBackground } from "@/components/app-shell/grain-background";

export function AppShell({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal?: React.ReactNode;
}) {
  return (
    <>
      <GrainBackground />
      <div className="min-h-screen flex flex-col">
        <TopNav />
        <main className="flex-1">{children}</main>
        <SiteFooter />
        {modal}
      </div>
    </>
  );
}
