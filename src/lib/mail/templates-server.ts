import "server-only";
import { readItems } from "@/cms/client";
import { cmsUrl } from "@/cms/env";
import { pickTemplate } from "./once";
import type { Template, TemplateKey } from "./template";

/**
 * The wording for one email: the published copy in the CMS, or the built-in
 * one when the CMS cannot be reached or holds none. Never throws, because a
 * CMS outage must not stop an email.
 */
export async function loadTemplate(key: TemplateKey): Promise<Template> {
  let fromCms: Template | null = null;
  try {
    const rows = await readItems<Template[]>({
      base: cmsUrl,
      query: {
        collection: "email_templates",
        fields: ["subject", "body"],
        filter: { _and: [{ key: { _eq: key } }, { status: { _eq: "published" } }] },
        limit: 1,
      },
      token: "",
      tags: [],
    });
    const row = Array.isArray(rows) ? rows[0] : null;
    if (row && typeof row.subject === "string" && typeof row.body === "string") {
      fromCms = { subject: row.subject, body: row.body };
    }
  } catch (err) {
    console.error(`[mail] could not read template ${key} from the CMS, using the built-in copy`, err instanceof Error ? err.message : err);
  }
  const { template, source } = pickTemplate(key, fromCms);
  // Said every time, so "built-in" in the log is how a missing or
  // unpublished CMS template gets noticed.
  console.log(`[mail] template ${key} from ${source}`);
  return template;
}
