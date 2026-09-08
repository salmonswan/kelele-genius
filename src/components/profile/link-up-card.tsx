"use client";

import { Globe, MapPin, MessageCircle, Phone, Mail } from "lucide-react";
import type { PublicCreator } from "@/types/creator";

interface Props {
  creator: PublicCreator;
}

export function LinkUpCard({ creator }: Props) {
  const firstName = creator.name.split(" ")[0] || creator.name;
  const hasSocials =
    !!creator.behance ||
    !!creator.instagram ||
    !!creator.youtube ||
    !!creator.linkedin;

  return (
    <div className="rounded-xl bg-white border border-kelele-gray-border p-4">
      <h3 className="font-heading font-bold text-base text-kelele-dark">
        Link up with {firstName}
      </h3>
      <div className="mt-2 flex items-center gap-1.5 text-sm text-kelele-gray-mid">
        <MapPin size={16} />
        <span>Based in {creator.location} Area</span>
      </div>

      <div className="mt-3 rounded-xl bg-kelele-gray-light p-3 flex flex-col gap-2">
        {creator.website && (
          <ContactItem
            icon={<Globe size={14} />}
            label="Website"
            value={creator.website}
          />
        )}
        {creator.phone && (
          <ContactItem
            icon={<Phone size={14} />}
            label="Phone"
            value={creator.phone}
          />
        )}
        {creator.whatsapp && (
          <ContactItem
            icon={<MessageCircle size={14} />}
            label="Whatsapp"
            value={creator.whatsapp}
          />
        )}

        {hasSocials && (
          <div className="mt-1 flex flex-wrap gap-2">
            {creator.behance && <SocialIcon label="Be" url={creator.behance} />}
            {creator.instagram && (
              <SocialIcon
                label="Ig"
                url={toInstagramUrl(creator.instagram)}
              />
            )}
            {creator.youtube && (
              <SocialIcon label="Yt" url={creator.youtube} />
            )}
            {creator.linkedin && (
              <SocialIcon label="Li" url={creator.linkedin} />
            )}
          </div>
        )}

        <a
          href={`mailto:${creator.email}?subject=Let's collaborate! (via Kelele)`}
          className="mt-3 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark transition-colors"
        >
          <Mail size={16} />
          Get in touch
        </a>
      </div>
    </div>
  );
}

function ContactItem({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2 text-[13px]">
      <span className="text-kelele-gray-mid">{icon}</span>
      <span className="text-kelele-gray-mid">{label}:</span>
      <span className="text-kelele-dark font-medium truncate">{value}</span>
    </div>
  );
}

function SocialIcon({ label, url }: { label: string; url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="w-8 h-8 flex items-center justify-center rounded-full bg-white border border-kelele-gray-border text-kelele-dark text-xs font-bold hover:border-kelele-pink-light hover:text-kelele-pink transition-colors"
    >
      {label}
    </a>
  );
}

function toInstagramUrl(handle: string) {
  if (handle.startsWith("http")) return handle;
  return `https://instagram.com/${handle.replace(/^@/, "")}`;
}
