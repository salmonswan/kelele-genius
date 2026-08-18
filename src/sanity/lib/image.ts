import imageUrlBuilder from "@sanity/image-url";
// The installed @sanity/image-url version exports its types from the package
// root, not from lib/types/types (that subpath does not exist here).
import type { SanityImageSource } from "@sanity/image-url";
import { dataset, projectId } from "../env";

const builder = imageUrlBuilder({ projectId, dataset });

export function urlForImage(source: SanityImageSource) {
  return builder.image(source).auto("format").fit("max");
}
