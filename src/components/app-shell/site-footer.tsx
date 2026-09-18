import { LegalLinks } from "@/components/app-shell/legal-links";

export function SiteFooter() {
  return (
    <footer className="border-t border-kelele-gray-border bg-white">
      <div className="mx-auto max-w-[1200px] px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-kelele-gray-mid">
        <span>&copy; 2026 Kelele Collective</span>
        <div className="flex items-center gap-4">
          <LegalLinks linkClassName="rounded-sm outline-none hover:text-kelele-dark focus-visible:ring-2 focus-visible:ring-kelele-pink/50 transition-colors" />
        </div>
      </div>
    </footer>
  );
}
