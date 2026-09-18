import "server-only";
import { draftMode } from "next/headers";
import { cmsFetch, isProductionBuildPhase } from "./fetch";
import { legalDocumentQuery, pickLegalVersion, type LegalKind, type LegalVersion } from "./legal";
import { TAG_LEGAL } from "./tags";

// null means the page cannot show a version: either Directus could not be
// reached, or it was reached and holds no published version of this kind.
// Both show the same "temporarily unavailable" message. Neither is a 404: a
// terms page that answers "not found" is a legal problem, not a missing post.
export async function getLegalVersion(kind: LegalKind): Promise<LegalVersion | null> {
  const { isEnabled: preview } = await draftMode();

  let rows: LegalVersion[];
  try {
    rows = await cmsFetch<LegalVersion[]>({
      query: legalDocumentQuery(kind, preview),
      tags: [TAG_LEGAL],
    });
  } catch (error) {
    // Same rule as the About page: during the build's static generation there
    // is no earlier page to fall back to, so fail the build instead.
    if (isProductionBuildPhase()) {
      throw error;
    }
    console.error(`Failed to fetch the ${kind} legal document from the CMS:`, error);
    return null;
  }

  const chosen = pickLegalVersion(rows, preview);
  if (!chosen) {
    // Directus answered, so this is not an outage. It means nobody has
    // published a version of this document, or every version was removed by
    // an administrator. The public page is now blank, which needs a person.
    console.error(
      `No published ${kind} version exists in the CMS, so /${kind} is showing the unavailable message.`,
    );
  }
  return chosen;
}
