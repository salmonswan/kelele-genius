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
        {/* The reviewer's side panel makes room in these two, not in the top
            bar, which has no room to give. */}
        <main data-side-room className="flex-1">
          {children}
        </main>
        <div data-side-room>
          <SiteFooter />
        </div>
        {modal}
      </div>
    </>
  );
}
