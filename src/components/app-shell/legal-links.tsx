import Link from "next/link";

// The footer and the auth pages both need the Terms and Privacy links.
// Keeping the list here means adding a third legal page only means
// editing this array, not hunting down every place the links are drawn.
const LEGAL_LINKS = [
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
] as const;

export function LegalLinks({ linkClassName }: { linkClassName?: string }) {
  return (
    <>
      {LEGAL_LINKS.map((link) => (
        <Link key={link.href} href={link.href} className={linkClassName}>
          {link.label}
        </Link>
      ))}
    </>
  );
}
