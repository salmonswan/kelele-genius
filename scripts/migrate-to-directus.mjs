// One-off, idempotent content move from Sanity to Directus.
//
//   DIRECTUS_TOKEN=<admin static token> node scripts/migrate-to-directus.mjs \
//     --cms https://cms-staging.fikia.app
//
// The token is passed inline on purpose. It is never written into any .env
// file, never a build argument, and never needed by the running site.
import { toHTML } from "@portabletext/to-html";

const args = process.argv.slice(2);
const cmsFlag = args.indexOf("--cms");
const cms = cmsFlag === -1 ? null : args[cmsFlag + 1];
const token = process.env.DIRECTUS_TOKEN;

const ALLOWED = ["https://cms-staging.fikia.app", "https://cms.fikia.app"];

if (!cms) {
  console.error("Missing --cms. Pass the full address of the Directus to write to.");
  process.exit(1);
}
if (!ALLOWED.includes(cms)) {
  console.error(`Refusing to write to ${cms}. Allowed: ${ALLOWED.join(", ")}`);
  process.exit(1);
}
if (!token) {
  console.error("Missing DIRECTUS_TOKEN. Pass an admin static token inline, not in .env.");
  process.exit(1);
}

// Sanity's published content is readable without a token on a public dataset,
// and this reads the same dataset the matching site reads.
const SANITY_PROJECT = "4gcqv0s2";
const dataset = cms === "https://cms.fikia.app" ? "production" : "staging";

const QUERY = `{
  "about": *[_type == "aboutPage"][0]{ heading, intro },
  "faqs": *[_type == "faq"] | order(order asc) { question, answer, order },
  "team": *[_type == "teamMember"] | order(order asc) { name, initials, role, order }
}`;

// The link annotation is the only custom mark in this content, and the default
// serializer would drop its href. Everything else is a standard block.
const html = (blocks) =>
  blocks
    ? toHTML(blocks, {
        components: {
          marks: {
            link: ({ children, value }) =>
              `<a href="${value?.href ?? ""}">${children}</a>`,
          },
        },
      })
    : "";

async function directus(path, init = {}) {
  const res = await fetch(new URL(path, cms), {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    throw new Error(`${init.method ?? "GET"} ${path} failed: ${res.status} ${body}`);
  }
  return res.status === 204 ? null : (await res.json()).data;
}

// Idempotent: an item that already exists is updated in place rather than
// added a second time. Matching is on the field a human would use to say "the
// same one", which is why it is the question and the name rather than an id.
async function upsert(collection, matchField, rows) {
  let created = 0;
  let updated = 0;
  for (const row of rows) {
    const filter = encodeURIComponent(JSON.stringify({ [matchField]: { _eq: row[matchField] } }));
    const existing = await directus(`/items/${collection}?filter=${filter}&fields=id&limit=1`);
    if (existing.length > 0) {
      await directus(`/items/${collection}/${existing[0].id}`, {
        method: "PATCH",
        body: JSON.stringify(row),
      });
      updated += 1;
    } else {
      await directus(`/items/${collection}`, { method: "POST", body: JSON.stringify(row) });
      created += 1;
    }
  }
  return { created, updated };
}

const sanityUrl =
  `https://${SANITY_PROJECT}.api.sanity.io/v2026-08-01/data/query/${dataset}` +
  `?query=${encodeURIComponent(QUERY)}`;

const res = await fetch(sanityUrl);
if (!res.ok) {
  console.error(`Reading Sanity failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  process.exit(1);
}
const { result } = await res.json();

console.log(`Reading Sanity dataset "${dataset}", writing to ${cms}`);
console.log(`  about page: ${result.about ? "found" : "MISSING"}`);
console.log(`  faqs:       ${result.faqs.length}`);
console.log(`  team:       ${result.team.length}`);

try {
  // A singleton is updated rather than created: Directus made the one row when
  // the collection was created.
  await directus("/items/about_page", {
    method: "PATCH",
    body: JSON.stringify({
      heading: result.about?.heading ?? "",
      intro: html(result.about?.intro),
    }),
  });
  console.log("  about page written");

  const faqs = await upsert(
    "faq_entries",
    "question",
    result.faqs.map((f) => ({
      question: f.question,
      answer: html(f.answer),
      sort_order: f.order,
      status: "published",
    })),
  );
  console.log(`  faq_entries: ${faqs.created} created, ${faqs.updated} updated`);

  const team = await upsert(
    "team_members",
    "name",
    result.team.map((m) => ({
      name: m.name,
      initials: m.initials,
      role: m.role ?? null,
      sort_order: m.order,
      status: "published",
    })),
  );
  console.log(`  team_members: ${team.created} created, ${team.updated} updated`);

  console.log("Done.");
} catch (error) {
  console.error(`Migration failed against ${cms}: ${error.message}`);
  process.exitCode = 1;
}
