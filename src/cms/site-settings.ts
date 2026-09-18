import "server-only";
import { cmsFetch } from "./fetch";
import { SITE_SETTINGS_QUERY } from "./queries";
import { TAG_SITE_SETTINGS } from "./tags";

// /login, /signup and /apply all await this before they render. It must
// never hold those pages up for the sake of one optional contact line, so
// the read races a short timer instead of the CMS client's own 10 second one.
const CONTACT_EMAIL_TIMEOUT_MS = 1500;

class ContactEmailTimeoutError extends Error {}

// The contact line is optional. An empty field, an unreachable CMS, and a
// slow CMS all mean no contact line, never a placeholder and never a page
// that waits on Directus.
export async function getCreatorContactEmail(): Promise<string | null> {
  const fetchPromise = cmsFetch<{ creator_contact_email?: string | null } | null>({
    query: SITE_SETTINGS_QUERY,
    tags: [TAG_SITE_SETTINGS],
  });
  // The timer can win the race while this is still in flight. Attach a
  // handler now so a later rejection does not surface as unhandled.
  fetchPromise.catch(() => {});

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ContactEmailTimeoutError()), CONTACT_EMAIL_TIMEOUT_MS);
  });

  try {
    const row = await Promise.race([fetchPromise, timeout]);
    const value = row?.creator_contact_email?.trim();
    return value ? value : null;
  } catch (error) {
    if (error instanceof ContactEmailTimeoutError) {
      console.error(
        `Site settings read from the CMS did not answer within ${CONTACT_EMAIL_TIMEOUT_MS}ms.`,
      );
    } else {
      console.error("Failed to fetch site settings from the CMS:", error);
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}
