import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import {
  BadgeCheck,
  ExternalLink as ExtIcon,
  Globe,
  MapPin,
  Music,
} from "lucide-react";
import { TopNav } from "@/components/app-shell/top-nav";
import { BookmarkButton } from "@/components/bookmark-button";
import { OwnerActions } from "@/components/profile/owner-actions";
import { fetchCreatorServer } from "@/lib/firestore/creators-server";
import { resolveAssetUrl } from "@/lib/assets";
import {
  DEFAULT_COVER_GRADIENTS,
  gradientCss,
  specialtyLabels,
} from "@/lib/constants";
import {
  experienceToLevel,
  levelLabel,
  priceLabel,
  statusLabel,
  type PortfolioItem,
} from "@/types/creator";

export const revalidate = 60;

export async function generateMetadata(props: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await props.params;
  const creator = await fetchCreatorServer(id);
  if (!creator) return { title: "Profile not found — Kelele" };

  const title = `${creator.name} — ${creator.mainSkill.discipline} · Kelele`;
  const description =
    creator.bio.slice(0, 160) ||
    `${creator.mainSkill.discipline} based in ${creator.location}, vetted by Kelele Collective.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "profile",
      images: creator.profilePhotoUrl ? [creator.profilePhotoUrl] : undefined,
    },
  };
}

export default async function ProfilePage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const creator = await fetchCreatorServer(id);
  if (!creator) notFound();

  const level = experienceToLevel(creator.mainSkill.yearsOfExperience);
  const pending =
    !creator.isPublic ||
    (creator.status !== "verified" && creator.status !== "verifiedEmerging");

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav />

      <main className="flex-1">
        <div className="mx-auto max-w-[1000px] px-6 py-10">
          {pending && (
            <div className="mb-6 px-4 py-3 rounded-[10px] bg-kelele-orange-glow border border-kelele-orange/30 text-[13px] text-kelele-orange">
              This profile is {statusLabel(creator.status).toLowerCase()} — only
              you and reviewers can see it until it&apos;s published.
            </div>
          )}

          <section className="flex items-start gap-6">
            <div className="w-32 h-32 shrink-0 rounded-full overflow-hidden bg-kelele-gray-light ring-4 ring-white shadow-[0_4px_16px_rgba(0,0,0,0.08)]">
              {creator.profilePhotoUrl ? (
                <ProfileImage
                  url={creator.profilePhotoUrl}
                  alt={creator.name}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-3xl font-semibold text-kelele-gray-mid">
                  {creator.initials}
                </div>
              )}
            </div>

            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h1 className="font-heading font-bold text-3xl text-kelele-dark">
                  {creator.name}
                </h1>
                {creator.status === "verified" && (
                  <BadgeCheck className="text-kelele-pink" size={24} />
                )}
              </div>
              {creator.artistName && (
                <div className="mt-0.5 text-sm text-kelele-gray-mid">
                  aka {creator.artistName}
                </div>
              )}

              <div className="mt-2 flex items-center flex-wrap gap-x-3 gap-y-1 text-sm">
                <span className="font-semibold text-kelele-pink">
                  {creator.mainSkill.discipline}
                  {creator.mainSkill.specification && (
                    <span className="text-kelele-pink-light ml-1">
                      {creator.mainSkill.specification}
                    </span>
                  )}
                </span>
                <span className="text-kelele-gray-mid">·</span>
                <span className="inline-flex items-center gap-1 text-kelele-gray-mid">
                  <MapPin size={14} />
                  {creator.location}
                </span>
                <span className="text-kelele-gray-mid">·</span>
                <span className="text-kelele-gray-mid">
                  {levelLabel(level)}
                </span>
                <span className="text-kelele-gray-mid">·</span>
                <span className="text-kelele-gray-mid">
                  {priceLabel(creator.priceRange)}
                </span>
                {creator.status === "verifiedEmerging" && (
                  <>
                    <span className="text-kelele-gray-mid">·</span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-kelele-orange-glow text-[11px] font-semibold text-kelele-orange">
                      {statusLabel(creator.status)}
                    </span>
                  </>
                )}
              </div>

              {creator.bio && (
                <p className="mt-4 text-[15px] leading-relaxed text-kelele-dark/85 max-w-2xl">
                  {creator.bio}
                </p>
              )}

              <div className="mt-5 flex items-center gap-2">
                <OwnerActions creator={creator} />
                <BookmarkButton creatorId={creator.id} />
              </div>
            </div>
          </section>

          {(creator.behance ||
            creator.instagram ||
            creator.youtube ||
            creator.linkedin ||
            creator.website ||
            creator.externalLinks.length > 0) && (
            <section className="mt-7 flex flex-wrap gap-2">
              <SocialLink
                href={creator.website}
                icon={<Globe size={16} />}
                label="Website"
              />
              <SocialLink
                href={creator.behance}
                icon={<ExtIcon size={16} />}
                label="Behance"
              />
              <SocialLink
                href={toInstagramUrl(creator.instagram)}
                icon={<ExtIcon size={16} />}
                label="Instagram"
              />
              <SocialLink
                href={creator.youtube}
                icon={<ExtIcon size={16} />}
                label="YouTube"
              />
              <SocialLink
                href={creator.linkedin}
                icon={<ExtIcon size={16} />}
                label="LinkedIn"
              />
              {creator.externalLinks.map((l) => (
                <SocialLink
                  key={l.url}
                  href={l.url}
                  icon={<ExtIcon size={16} />}
                  label={l.label}
                />
              ))}
            </section>
          )}

          {creator.sideSkills.length > 0 && (
            <Section title="Also does">
              <div className="flex flex-wrap gap-2">
                {creator.sideSkills.map((s, i) => (
                  <Pill key={i}>
                    <span className="font-semibold">{s.discipline}</span>
                    {s.specification && (
                      <span className="text-kelele-gray-mid">
                        {" "}
                        · {s.specification}
                      </span>
                    )}
                  </Pill>
                ))}
              </div>
            </Section>
          )}

          {creator.specialties.length > 0 && (
            <Section title="Specialties">
              <div className="flex flex-wrap gap-2">
                {creator.specialties.map((s) => (
                  <Pill key={s}>{specialtyLabels[s]}</Pill>
                ))}
              </div>
            </Section>
          )}

          {creator.software.length > 0 && (
            <Section title="Software & tools">
              <div className="flex flex-wrap gap-2">
                {creator.software.map((s) => (
                  <Pill key={s} tone="neutral">
                    {s}
                  </Pill>
                ))}
              </div>
            </Section>
          )}

          {creator.services && (
            <Section title="Services">
              <p className="text-[15px] leading-relaxed text-kelele-dark/85 whitespace-pre-line">
                {creator.services}
              </p>
            </Section>
          )}

          {creator.clients.length > 0 && (
            <Section title="Clients">
              <div className="flex flex-wrap gap-2">
                {creator.clients.map((c) => (
                  <Pill key={c} tone="neutral">
                    <Music size={12} className="opacity-60" />
                    {c}
                  </Pill>
                ))}
              </div>
            </Section>
          )}

          {creator.portfolio.length > 0 && (
            <Section title="Portfolio">
              <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
                {creator.portfolio.map((p, i) => (
                  <PortfolioCard key={p.id} item={p} fallbackIdx={i} />
                ))}
              </div>
            </Section>
          )}

          <div className="mt-14 text-center text-sm text-kelele-gray-mid">
            <Link href="/" className="hover:text-kelele-pink">
              ← Back to directory
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-10">
      <h2 className="font-heading font-semibold text-[11px] uppercase tracking-[0.15em] text-kelele-gray-mid">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Pill({
  children,
  tone = "pink",
}: {
  children: React.ReactNode;
  tone?: "pink" | "neutral";
}) {
  return (
    <span
      className={
        "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm " +
        (tone === "pink"
          ? "bg-kelele-pink-glow text-kelele-pink-dark"
          : "bg-kelele-gray-light text-kelele-dark border border-kelele-gray-border")
      }
    >
      {children}
    </span>
  );
}

function SocialLink({
  href,
  icon,
  label,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
}) {
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-kelele-gray-border text-sm text-kelele-dark hover:bg-kelele-gray-light transition-colors"
    >
      {icon}
      {label}
    </a>
  );
}

function toInstagramUrl(handle: string) {
  if (!handle) return "";
  if (handle.startsWith("http")) return handle;
  const cleaned = handle.replace(/^@/, "");
  return `https://instagram.com/${cleaned}`;
}

function ProfileImage({ url, alt }: { url: string; alt: string }) {
  const resolved = resolveAssetUrl(url);
  if (!resolved) {
    return (
      <div className="w-full h-full bg-kelele-gray-light flex items-center justify-center" />
    );
  }
  return (
    <Image
      src={resolved}
      alt={alt}
      width={128}
      height={128}
      className="w-full h-full object-cover"
      unoptimized
    />
  );
}

function PortfolioCard({
  item,
  fallbackIdx,
}: {
  item: PortfolioItem;
  fallbackIdx: number;
}) {
  const gradient =
    item.coverColors.length > 0
      ? gradientCss(item.coverColors)
      : gradientCss(
          DEFAULT_COVER_GRADIENTS[fallbackIdx % DEFAULT_COVER_GRADIENTS.length],
        );

  const Body = (
    <>
      <div
        className="aspect-[4/3] relative"
        style={{ background: gradient }}
      >
        {resolveAssetUrl(item.coverImageUrl) && (
          <Image
            src={resolveAssetUrl(item.coverImageUrl)}
            alt={item.title}
            fill
            sizes="(max-width:640px) 100vw, 300px"
            className="object-cover"
            unoptimized
          />
        )}
      </div>
      <div className="p-3">
        <div className="font-heading font-semibold text-sm text-kelele-dark truncate">
          {item.title}
        </div>
        {item.skill && (
          <div className="mt-0.5 text-[13px] text-kelele-gray-mid truncate">
            {item.skill}
          </div>
        )}
      </div>
    </>
  );

  return item.url ? (
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      className="block rounded-xl overflow-hidden border border-kelele-gray-border bg-white hover:border-kelele-pink-light transition-colors"
    >
      {Body}
    </a>
  ) : (
    <div className="block rounded-xl overflow-hidden border border-kelele-gray-border bg-white">
      {Body}
    </div>
  );
}
