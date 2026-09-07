import Image from "next/image";
import Link from "next/link";
import { PortableText, type PortableTextComponents } from "@portabletext/react";
import type { PortableTextBlock } from "@portabletext/react";
import { urlForImage } from "@/sanity/lib/image";
import type { SanityImage } from "@/types/content";

const LINK_CLASS = "text-kelele-pink font-medium hover:underline";

// Paragraphs deliberately set no colour and no size. Both callers wrap this in
// a container that already sets them (the About intro and the FAQ accordion
// panel use different sizes), so inheriting keeps one renderer for both.
const components: PortableTextComponents = {
  block: {
    normal: ({ children }) => (
      <p className="leading-relaxed [&:not(:first-child)]:mt-4">{children}</p>
    ),
    h2: ({ children }) => (
      <h2 className="mt-10 font-heading font-bold text-2xl text-kelele-dark">{children}</h2>
    ),
    h3: ({ children }) => (
      <h3 className="mt-8 font-heading font-semibold text-xl text-kelele-dark">{children}</h3>
    ),
    blockquote: ({ children }) => (
      <blockquote className="mt-4 border-l-2 border-kelele-pink pl-4 italic">
        {children}
      </blockquote>
    ),
  },
  list: {
    bullet: ({ children }) => <ul className="mt-4 list-disc pl-6">{children}</ul>,
    number: ({ children }) => <ol className="mt-4 list-decimal pl-6">{children}</ol>,
  },
  listItem: {
    bullet: ({ children }) => <li className="mt-1 leading-relaxed">{children}</li>,
    number: ({ children }) => <li className="mt-1 leading-relaxed">{children}</li>,
  },
  marks: {
    link: ({ value, children }) => {
      const href = typeof value?.href === "string" ? value.href : "";
      if (!href) return <>{children}</>;
      if (href.startsWith("/")) {
        return (
          <Link href={href} className={LINK_CLASS}>
            {children}
          </Link>
        );
      }
      return (
        <a href={href} className={LINK_CLASS} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      );
    },
  },
  types: {
    image: ({ value }: { value: SanityImage }) => {
      // No asset means the editor added an image block and never picked a file.
      // Rendering nothing is correct; a broken frame is not.
      if (!value?.asset) return null;
      return (
        <Image
          src={urlForImage(value).width(1440).height(810).url()}
          alt={value.alt ?? ""}
          width={1440}
          height={810}
          className="mt-6 h-auto w-full rounded-2xl"
        />
      );
    },
  },
};

export function RichText({ value }: { value: PortableTextBlock[] | null | undefined }) {
  if (!value || value.length === 0) return null;
  return <PortableText value={value} components={components} />;
}
