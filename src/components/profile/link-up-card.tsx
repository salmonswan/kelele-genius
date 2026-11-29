"use client";

import { useSignInPrompt } from "@/stores/sign-in-prompt";
import { useQuery } from "@tanstack/react-query";
import { Globe, LogIn, MapPin, MessageCircle, Phone, Mail } from "lucide-react";
import { SocialLogo, type SocialBrand } from "./social-logos";
import { fetchCreatorContact } from "@/lib/firestore/creators";
import { useAuthStore } from "@/stores/auth";
import type { PublicCreator } from "@/types/creator";
import { hasAnyContact, type CreatorContact } from "@/types/creator-contact";

interface Props {
  creator: PublicCreator;
  // Given by a caller that already holds the details: a preview on the
  // review panel or of an unsaved form. Left out, the card loads them
  // itself, and only for a signed-in member.
  contact?: CreatorContact | null;
}

/**
 * How to reach a creator. Members only.
 *
 * The details are not on the creator record, so a visitor with no account
 * has nothing to read: this card does not hide them, it never receives
 * them. The database rules refuse the read as well.
 */
export function LinkUpCard({ creator, contact: given }: Props) {
  // The Firebase sign-in, not the profile record: reading contact details
  // needs only the sign-in, and a slow or missing profile record must not
  // offer a signed-in person the sign-in popup.
  const user = useAuthStore((s) => s.firebaseUser);
  const authLoading = useAuthStore((s) => s.loading && !s.firebaseUser);
  const signedIn = !!user;
  const provided = given !== undefined;

  const { data, isPending, error } = useQuery<CreatorContact | null>({
    queryKey: ["creator-contact", creator.id, user?.uid ?? "none"],
    queryFn: () => fetchCreatorContact(creator.id),
    enabled: !provided && signedIn,
    retry: false,
  });
  if (error) console.error(`[contact] could not load details for ${creator.id}`, error);

  const firstName = creator.name.split(" ")[0] || creator.name;
  const contact = provided ? given : (data ?? null);

  let body: React.ReactNode;
  if (!provided && authLoading) {
    body = <Note>Loading contact details</Note>;
  } else if (!provided && !signedIn) {
    body = (
      <div className="flex flex-col gap-3">
        <p className="text-[13px] text-kelele-gray-mid">
          Contact details are for members. Sign in to see how to reach {firstName}.
        </p>
        <button
          type="button"
          onClick={() => useSignInPrompt.getState().show("contact")}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark transition-colors"
        >
          <LogIn size={16} />
          Sign in to see contact details
        </button>
      </div>
    );
  } else if (!provided && error) {
    // Not the same as "gave no details": say it failed, so nobody concludes
    // this creator cannot be reached.
    body = (
      <p role="alert" className="text-[13px] text-kelele-red">
        Could not load contact details. Refresh the page to try again.
      </p>
    );
  } else if (!provided && isPending) {
    body = <Note>Loading contact details</Note>;
  } else if (!contact || !hasAnyContact(contact)) {
    body = <Note>{firstName} has not added contact details.</Note>;
  } else {
    body = <Details contact={contact} />;
  }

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
        {body}
      </div>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-[13px] text-kelele-gray-mid">{children}</p>;
}

function Details({ contact }: { contact: CreatorContact }) {
  const hasSocials =
    !!contact.behance || !!contact.instagram || !!contact.youtube || !!contact.linkedin;
  return (
    <>
      {contact.website && (
        <ContactItem icon={<Globe size={14} />} label="Website" value={contact.website} />
      )}
      {contact.phone && (
        <ContactItem icon={<Phone size={14} />} label="Phone" value={contact.phone} />
      )}
      {contact.whatsapp && (
        <ContactItem icon={<MessageCircle size={14} />} label="Whatsapp" value={contact.whatsapp} />
      )}

      {hasSocials && (
        <div className="mt-1 flex flex-wrap gap-2">
          {contact.behance && <SocialIcon brand="behance" name="Behance" url={contact.behance} />}
          {contact.instagram && (
            <SocialIcon brand="instagram" name="Instagram" url={toInstagramUrl(contact.instagram)} />
          )}
          {contact.youtube && <SocialIcon brand="youtube" name="YouTube" url={contact.youtube} />}
          {contact.linkedin && <SocialIcon brand="linkedin" name="LinkedIn" url={contact.linkedin} />}
        </div>
      )}

      {contact.email && (
        <a
          href={`mailto:${contact.email}?subject=Let's collaborate! (via Genius)`}
          className="mt-3 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark transition-colors"
        >
          <Mail size={16} />
          Get in touch
        </a>
      )}
    </>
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

function SocialIcon({ brand, name, url }: { brand: SocialBrand; name: string; url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={name}
      title={name}
      className="w-8 h-8 flex items-center justify-center rounded-full bg-white border border-kelele-gray-border text-kelele-dark hover:border-kelele-pink-light hover:text-kelele-pink transition-colors"
    >
      <SocialLogo brand={brand} className="size-4" />
    </a>
  );
}

function toInstagramUrl(handle: string) {
  if (handle.startsWith("http")) return handle;
  return `https://instagram.com/${handle.replace(/^@/, "")}`;
}
