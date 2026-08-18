import { StudioClient } from "./studio-client";

// `metadata` from next-sanity sets robots: noindex and referrer: same-origin.
// Do not replace it with a hand-written metadata object.
export { metadata, viewport } from "next-sanity/studio";

export default function StudioPage() {
  return <StudioClient />;
}
