import "server-only";
import { cmsFetch } from "./fetch";
import { SITE_SETTINGS_QUERY } from "./queries";
import { TAG_SITE_SETTINGS } from "./tags";

// The contact line is optional. An empty field or an unreachable CMS both
// mean no contact line, never a placeholder and never a broken page.
export async function getCreatorContactEmail(): Promise<string | null> {
  try {
    const row = await cmsFetch<{ creator_contact_email?: string | null } | null>({
      query: SITE_SETTINGS_QUERY,
      tags: [TAG_SITE_SETTINGS],
    });
    const value = row?.creator_contact_email?.trim();
    return value ? value : null;
  } catch (error) {
    console.error("Failed to fetch site settings from the CMS:", error);
    return null;
  }
}
