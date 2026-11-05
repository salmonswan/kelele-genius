import { getLegalVersion } from "@/cms/legal-fetch";
import { formatLastUpdated, type LegalKind } from "@/cms/legal";
import { sanitizeRichText } from "@/cms/sanitize";
import { ImageErrorGuard } from "./image-error-guard";

// The legal pages keep their own look rather than RichText's. Their section
// headings are smaller, and their paragraphs sit closer together.
//
// These selectors reproduce, from one blob of HTML, what the pages rendered
// when their wording lived in code: an intro paragraph, then sections of a
// heading followed by paragraphs and lists. There, the intro and each section
// were flex items 24px apart, and the blocks inside a section were 8px apart.
// Here every block is 8px below the one before it and every heading after the
// first block is 24px below it, which lands each element in the same place.
// The intro's italics come from the <em> the editor wraps it in.
const LEGAL_BODY_CLASS = [
  "mt-8 text-sm text-kelele-gray-text",
  "[&>*+*]:mt-2 [&>*+h2]:mt-6 [&>*+h3]:mt-6",
  "[&_p]:leading-relaxed",
  "[&_h2]:font-heading [&_h2]:font-semibold [&_h2]:text-lg [&_h2]:text-kelele-dark",
  "[&_h3]:font-heading [&_h3]:font-semibold [&_h3]:text-base [&_h3]:text-kelele-dark",
  "[&_ul]:list-disc [&_ul]:pl-5 [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1 [&_ul]:leading-relaxed",
  "[&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:flex [&_ol]:flex-col [&_ol]:gap-1 [&_ol]:leading-relaxed",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-kelele-pink [&_blockquote]:pl-4",
  "[&_a]:text-kelele-pink [&_a]:font-medium [&_a:hover]:underline",
  "[&_img]:h-auto [&_img]:w-full [&_img]:rounded-2xl",
].join(" ");

function Unavailable() {
  return (
    <div className="mx-auto max-w-[720px] px-6 py-16">
      <p className="text-kelele-gray-mid leading-relaxed">
        This page is temporarily unavailable. Please check back soon.
      </p>
    </div>
  );
}

export async function LegalDocumentPage({ kind }: { kind: LegalKind }) {
  const version = await getLegalVersion(kind);
  if (!version) return <Unavailable />;

  // sanitizeRichText is the only place CMS HTML becomes trusted. An empty
  // result after sanitising means the body held nothing worth showing, which
  // for a legal page is the same failure as having no version at all.
  const html = sanitizeRichText(version.body);
  if (!html) {
    console.error(`The ${kind} version ${version.id} has an empty body after sanitising.`);
    return <Unavailable />;
  }

  const lastUpdated = formatLastUpdated(version.published_at);

  return (
    <div className="mx-auto max-w-[720px] px-6 py-16">
      <h1 className="font-heading font-bold text-3xl text-kelele-dark">
        {version.title}
      </h1>
      {lastUpdated ? (
        <p className="mt-1 text-sm text-kelele-gray-mid">
          Last updated: {lastUpdated}
        </p>
      ) : null}
      <ImageErrorGuard>
        <div className={LEGAL_BODY_CLASS} dangerouslySetInnerHTML={{ __html: html }} />
      </ImageErrorGuard>
    </div>
  );
}
