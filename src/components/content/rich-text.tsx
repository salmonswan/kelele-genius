import { sanitizeRichText } from "@/cms/sanitize";
import { ImageErrorGuard } from "./image-error-guard";

// These classes reproduce exactly what the Portable Text renderer used to
// apply per block type. Directus gives one blob of HTML instead of a list of
// typed blocks, so the styling moves from a component map to descendant
// selectors on this wrapper.
//
// Paragraphs still set no colour and no size. Both callers wrap this in a
// container that already sets them (the About intro and the FAQ accordion
// panel use different sizes), so inheriting keeps one renderer for both.
const RICH_TEXT_CLASS = [
  "[&_p]:leading-relaxed [&_p:not(:first-child)]:mt-4",
  "[&_h2]:mt-10 [&_h2]:font-heading [&_h2]:font-bold [&_h2]:text-2xl [&_h2]:text-kelele-dark",
  "[&_h3]:mt-8 [&_h3]:font-heading [&_h3]:font-semibold [&_h3]:text-xl [&_h3]:text-kelele-dark",
  "[&_blockquote]:mt-4 [&_blockquote]:border-l-2 [&_blockquote]:border-kelele-pink [&_blockquote]:pl-4 [&_blockquote]:italic",
  "[&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-6",
  "[&_ol]:mt-4 [&_ol]:list-decimal [&_ol]:pl-6",
  "[&_li]:mt-1 [&_li]:leading-relaxed",
  "[&_a]:text-kelele-pink [&_a]:font-medium [&_a:hover]:underline",
  "[&_img]:mt-6 [&_img]:mb-4 [&_img]:h-auto [&_img]:w-full [&_img]:rounded-2xl",
  // A positioned picture (see IMAGE_ALIGN_CLASSES in src/cms/sanitize.ts) is
  // half the column wide. Left and right let the text run beside it. Below
  // the sm width they stay full width, because text beside half a phone
  // screen is one or two words a line.
  "sm:[&_img.align-center]:mx-auto sm:[&_img.align-center]:w-1/2",
  "sm:[&_img.align-left]:float-left sm:[&_img.align-left]:w-1/2 sm:[&_img.align-left]:mt-1.5 sm:[&_img.align-left]:mr-6 sm:[&_img.align-left]:mb-3",
  "sm:[&_img.align-right]:float-right sm:[&_img.align-right]:w-1/2 sm:[&_img.align-right]:mt-1.5 sm:[&_img.align-right]:ml-6 sm:[&_img.align-right]:mb-3",
  // A heading starts below a floated picture rather than beside it, and the
  // block itself holds its floats so the next thing on the page cannot ride
  // up beside a picture.
  "[&_h2]:clear-both [&_h3]:clear-both flow-root",
].join(" ");

// An internal link here is a plain anchor, so following one is a full page
// load rather than a client side transition. That is a real change from the
// Portable Text renderer, which used next/link. On a content page it is not
// worth parsing the HTML back into React elements to avoid.
export function RichText({ value }: { value: string | null | undefined }) {
  const html = sanitizeRichText(value);
  if (!html) return null;

  return (
    <ImageErrorGuard>
      <div className={RICH_TEXT_CLASS} dangerouslySetInnerHTML={{ __html: html }} />
    </ImageErrorGuard>
  );
}
