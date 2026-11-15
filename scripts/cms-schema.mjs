#!/usr/bin/env node
// Builds the Kelele Genius content model, access policies and roles inside a
// running Directus 11 instance, through its REST API.
//
// The model is built by this script rather than by hand in the Data Studio.
// Staging and production each get the same run, so the two cannot drift, and a
// permission model that is typed out twice by hand is exactly how they would.
// The schema snapshot in deploy/cms/schema is a record of the result, not the
// source of truth: a snapshot carries collections and fields but not policies,
// roles or users, which are the part of this that matters most.
//
// The script is safe to run repeatedly. It creates what is missing, corrects a
// field whose required flag or default has drifted, and leaves everything else
// alone. A second run reports zero creations.
//
// Usage:
//   CMS_URL=http://127.0.0.1:8057 \
//   CMS_ADMIN_EMAIL=someone@example.com \
//   CMS_ADMIN_PASSWORD="$(pass show ...)" \
//   CMS_SITE_URL=https://genius-staging.fikia.app \
//   CMS_REVALIDATE_SECRET="$(pass show ...)" \
//   CMS_PREVIEW_SECRET="$(pass show ...)" \
//   node scripts/cms-schema.mjs --tokens-dir /path/to/a/private/dir
//
// CMS_ADMIN_TOKEN, a static admin token, can stand in for the email and the
// password. That is how the script reaches an instance over its public HTTPS
// address rather than through an ssh tunnel.
//
// Secrets are read from the environment, never from an argument, because
// arguments are visible to every process on the host through ps.
//
// Newly generated static tokens are written into --tokens-dir as files with
// mode 600 and are never printed. Nothing is written there on a re-run, because
// a user that already has a token keeps it.

import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------
// The content model
// ---------------------------------------------------------------------------

// A UUID key rather than the auto-incremented integer Directus reaches for by
// default. Two reasons. The site's types in src/types/content.ts declare `id`
// as a string, and an integer key would arrive as a number at runtime under a
// type check that stayed green. And ids show up in preview addresses, where a
// sequential number announces how many items exist and invites walking the set.
// The special tells Directus to generate the value on insert.
const PRIMARY_KEY = {
  field: "id",
  type: "uuid",
  meta: { hidden: true, interface: "input", readonly: true, special: ["uuid"] },
  schema: { is_primary_key: true, length: 36, has_auto_increment: false },
};

function statusField(sort) {
  return {
    field: "status",
    type: "string",
    meta: {
      sort,
      interface: "select-dropdown",
      display: "labels",
      width: "half",
      options: {
        choices: [
          { text: "Draft", value: "draft" },
          { text: "Published", value: "published" },
        ],
      },
      display_options: {
        choices: [
          { text: "Draft", value: "draft", foreground: "#FFFFFF", background: "#A2B5CD" },
          { text: "Published", value: "published", foreground: "#FFFFFF", background: "#2ECDA7" },
        ],
      },
    },
    schema: { default_value: "draft", is_nullable: false },
  };
}

function sortOrderField(sort) {
  return {
    field: "sort_order",
    type: "integer",
    meta: { sort, interface: "input", required: true, width: "half", note: "Lower numbers come first." },
    schema: { is_nullable: false },
  };
}

function textField(field, sort, { required = false, unique = false, maxLength, note, width = "full" } = {}) {
  const schema = { is_nullable: !required };
  if (unique) schema.is_unique = true;
  if (maxLength) schema.max_length = maxLength;
  return {
    field,
    type: "string",
    meta: { sort, interface: "input", required, width, ...(note ? { note } : {}) },
    schema,
  };
}

// The button names are Directus 11's own (input-rich-text-html in the
// Directus source). "link" was used here until 2026-11-05, which is not one
// of them, so editors had no link button at all. customLink is the right one.
const TEXT_TOOLBAR = ["bold", "italic", "underline", "h2", "h3", "numlist", "bullist", "blockquote", "customLink", "unlink", "removeformat"];
// Pictures inside the text, for blog posts only. The align buttons save the
// position as an inline style; src/cms/sanitize.ts turns that into one of
// three looks and drops everything else in the style.
const IMAGE_TOOLBAR = ["customImage", "alignleft", "aligncenter", "alignright", "alignnone"];

function richTextField(field, sort, { required = false, note, images = false } = {}) {
  return {
    field,
    type: "text",
    meta: {
      sort,
      interface: "input-rich-text-html",
      required,
      options: { toolbar: images ? [...TEXT_TOOLBAR, ...IMAGE_TOOLBAR] : TEXT_TOOLBAR },
      ...(note ? { note } : {}),
    },
    schema: { is_nullable: !required },
  };
}

// The kinds are also the page paths, /terms and /privacy. src/cms/legal.ts
// holds the same list for the site.
const LEGAL_KINDS = ["terms", "privacy"];

const COLLECTIONS = [
  {
    collection: "about_page",
    meta: {
      singleton: true,
      icon: "info",
      note: "The About page copy. There is one row and saving it publishes it, so there is no draft state here.",
    },
    fields: [
      PRIMARY_KEY,
      textField("heading", 1, { required: true, note: "The large headline at the top of the page." }),
      richTextField("intro", 2, { required: true, note: "The paragraph under the headline." }),
      {
        field: "team_image",
        type: "uuid",
        meta: {
          sort: 3,
          interface: "file-image",
          special: ["file"],
          width: "half",
          note: "Shown under \"Who is behind Genius?\" in place of the team cards, full width, in its own shape. Leave empty to show the cards.",
        },
        schema: { is_nullable: true },
      },
      textField("team_image_alt", 4, {
        width: "half",
        note: "Describes the picture for screen readers and for when it fails to load.",
      }),
    ],
  },
  {
    collection: "site_settings",
    meta: {
      singleton: true,
      icon: "settings",
      note: "Site-wide details. There is one row and saving it is live straight away.",
    },
    fields: [
      PRIMARY_KEY,
      textField("creator_contact_email", 1, {
        note: "Shown to creators who try to join without an invite. Leave empty to show no contact.",
      }),
    ],
  },
  {
    collection: "faq_entries",
    meta: { icon: "help", sort_field: "sort_order", note: "Questions and answers on the About page." },
    fields: [
      PRIMARY_KEY,
      statusField(1),
      textField("question", 2, { required: true }),
      richTextField("answer", 3, { required: true }),
      sortOrderField(4),
    ],
  },
  {
    collection: "team_members",
    meta: { icon: "groups", sort_field: "sort_order", note: "People shown on the About page." },
    fields: [
      PRIMARY_KEY,
      statusField(1),
      textField("name", 2, { required: true }),
      textField("initials", 3, {
        required: true,
        maxLength: 3,
        width: "half",
        note: "Up to three letters, shown in the circle above the name.",
      }),
      textField("role", 4, { width: "half" }),
      sortOrderField(5),
    ],
  },
  {
    collection: "posts",
    meta: { icon: "article", note: "Blog posts." },
    fields: [
      PRIMARY_KEY,
      statusField(1),
      textField("title", 2, { required: true }),
      textField("slug", 3, { required: true, unique: true, note: "The address of the post, for example my-first-post." }),
      {
        field: "excerpt",
        type: "text",
        meta: { sort: 4, interface: "input-multiline", note: "One or two sentences shown on the blog index." },
        schema: { is_nullable: true },
      },
      {
        field: "cover_image",
        type: "uuid",
        meta: { sort: 5, interface: "file-image", special: ["file"], width: "half" },
        schema: { is_nullable: true },
      },
      textField("cover_image_alt", 6, {
        width: "half",
        note: "Describes the picture for screen readers and for when it fails to load.",
      }),
      richTextField("body", 7, { images: true }),
      {
        field: "published_at",
        type: "timestamp",
        meta: { sort: 8, interface: "datetime", width: "half" },
        schema: { is_nullable: true },
      },
      textField("author_name", 9, { width: "half" }),
    ],
  },
  {
    // The Terms and Conditions and the Privacy Policy, versioned. Every row is
    // one version of one document, and the site shows the newest published
    // version of each kind.
    //
    // A published version is never edited, only replaced by a new one. That
    // is what keeps these rows a true record of what wording was live when,
    // the record git used to keep while the wording lived in code. The Content
    // editor's permissions below enforce it: update only while the stored row
    // is still a draft, and no delete at all.
    collection: "legal_documents",
    meta: {
      icon: "gavel",
      display_template: "{{title}} ({{status}})",
      note:
        "Terms and Privacy Policy. Each row is one version. Publishing is the last edit a version can receive, so to change the wording, create a new version.",
    },
    fields: [
      PRIMARY_KEY,
      {
        field: "kind",
        type: "string",
        meta: {
          sort: 1,
          interface: "select-dropdown",
          display: "labels",
          required: true,
          width: "half",
          note: "Which document this is a version of. It is also the page address.",
          options: {
            choices: [
              { text: "Terms and Conditions", value: "terms" },
              { text: "Privacy Policy", value: "privacy" },
            ],
          },
          // The dropdown only offers the two values. This makes the API refuse
          // any other value too, since a version with an unknown kind would
          // sit in the record without ever reaching a page.
          validation: { kind: { _in: LEGAL_KINDS } },
          validation_message: "Choose Terms and Conditions or Privacy Policy.",
        },
        schema: { is_nullable: false },
      },
      statusField(2),
      textField("title", 3, { required: true, note: "The heading at the top of the page." }),
      richTextField("body", 4, { required: true }),
      {
        // Required on every version, drafts included, and NOT NULL in the
        // database. That is the only rule that holds for every writer: an
        // editor, an administrator, the API, and an update that changes the
        // status alone. A rule that looks only at the status would have to
        // compare the stored row with the incoming change, and Directus
        // validates the incoming change on its own.
        field: "published_at",
        type: "timestamp",
        meta: {
          sort: 5,
          interface: "datetime",
          required: true,
          width: "half",
          note: "Shown on the page as Last updated. Set it to the day this version takes effect, before you publish. It cannot be changed afterwards.",
        },
        schema: { is_nullable: false },
      },
      {
        field: "change_note",
        type: "text",
        meta: {
          sort: 6,
          interface: "input-multiline",
          note: "Internal. Why this version changed. It never appears on the site, and the public cannot read it.",
        },
        schema: { is_nullable: true },
      },
      {
        // Set by Directus, never by hand. Preview uses date_updated to find
        // the draft being worked on, and the public read uses date_created to
        // break a tie between two versions with the same date.
        field: "date_created",
        type: "timestamp",
        meta: { sort: 7, interface: "datetime", special: ["date-created"], readonly: true, width: "half" },
        schema: { is_nullable: true },
      },
      {
        field: "date_updated",
        type: "timestamp",
        meta: { sort: 8, interface: "datetime", special: ["date-updated"], readonly: true, width: "half" },
        schema: { is_nullable: true },
      },
    ],
  },
];

// The relation behind the cover_image file field. Directus stores a file field
// as a uuid column with a foreign key into directus_files; creating the column
// alone leaves the field half built.
const RELATIONS = [
  {
    collection: "about_page",
    field: "team_image",
    related_collection: "directus_files",
    meta: { sort_field: null },
    schema: { on_delete: "SET NULL" },
  },
  {
    collection: "posts",
    field: "cover_image",
    related_collection: "directus_files",
    meta: { sort_field: null },
    schema: { on_delete: "SET NULL" },
  },
];

// ---------------------------------------------------------------------------
// Email wording
// ---------------------------------------------------------------------------

// The emails the site sends to applicants. Each row holds the wording of one
// of them, under a fixed key. This is not page content: it has no page, no
// preview and no publish hook, so it is kept out of COLLECTIONS and handled
// by itself below.
//
// The built-in wording lives in src/lib/mail/defaults.json, which the site
// also reads. The site falls back to that file whenever this collection
// cannot be reached or holds no published row for a key, so an email is
// never stopped by the CMS. The keys there are the keys here.
const MAIL_DEFAULTS = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "..", "src", "lib", "mail", "defaults.json"),
    "utf8",
  ),
);
const EMAIL_TEMPLATE_KEYS = Object.keys(MAIL_DEFAULTS);
const EMAIL_TEMPLATE_LABELS = {
  confirm_address: "Confirm your email address",
  password_reset: "Reset your password",
  received: "Application received",
  review_started: "Review started",
  decision_verified: "Decision: verified",
  decision_emerging: "Decision: emerging",
  decision_not_yet: "Decision: not yet",
  decision_rejected: "Decision: rejected",
  visibility_published: "Profile published",
  visibility_hidden: "Profile taken down",
  reapply_reminder: "Reminder: you can apply again",
};
const EMAIL_PLACEHOLDER_NOTE =
  "Plain text. Leave a blank line between paragraphs. These are filled in for each person: " +
  "{{name}}, {{first_name}}, {{skill}}, {{site_url}}, {{dashboard_url}}, {{reapply_date}}, {{feedback}}, {{link}}. " +
  "Type them exactly, with both pairs of braces. A misspelt one is sent as typed.";

const EMAIL_TEMPLATES = {
  collection: "email_templates",
  meta: {
    icon: "mail",
    display_template: "{{key}} ({{status}})",
    note:
      "The wording of the emails the site sends to applicants. One row per email. The site uses the published row, and its own built-in wording when there is none.",
  },
  fields: [
    PRIMARY_KEY,
    {
      field: "key",
      type: "string",
      meta: {
        sort: 1,
        interface: "select-dropdown",
        display: "labels",
        required: true,
        width: "half",
        note: "Which email this is the wording for. There is one row per email.",
        options: {
          choices: EMAIL_TEMPLATE_KEYS.map((value) => ({ text: EMAIL_TEMPLATE_LABELS[value] ?? value, value })),
        },
        // The dropdown offers only these. This makes the API refuse any
        // other value too: the site would never read a row under a key it
        // does not know.
        validation: { key: { _in: EMAIL_TEMPLATE_KEYS } },
        validation_message: "Choose one of the emails in the list.",
      },
      schema: { is_nullable: false, is_unique: true },
    },
    statusField(2),
    textField("subject", 3, { required: true, note: "The subject line. Placeholders work here too." }),
    {
      field: "body",
      type: "text",
      meta: { sort: 4, interface: "input-multiline", required: true, note: EMAIL_PLACEHOLDER_NOTE },
      schema: { is_nullable: false },
    },
    {
      field: "date_updated",
      type: "timestamp",
      meta: { sort: 5, interface: "datetime", special: ["date-updated"], readonly: true, width: "half" },
      schema: { is_nullable: true },
    },
  ],
};

// What the site, reading with no token, may see of a template.
const EMAIL_PUBLIC_FIELDS = ["key", "status", "subject", "body"];

const CONTENT_COLLECTIONS = COLLECTIONS.map((c) => c.collection);
const WITH_STATUS = CONTENT_COLLECTIONS.filter((c) => c !== "about_page" && c !== "site_settings");
const PUBLISHED_ONLY = { status: { _eq: "published" } };

// ---------------------------------------------------------------------------
// The preview address
// ---------------------------------------------------------------------------

// Directus shows the site in a pane beside the fields, and this is the address
// that pane loads. It belongs here for the same reason the permissions do: set
// by hand it is set twice, and a thing set twice by hand drifts.
//
// Every address goes through the site's own /api/preview/enable rather than
// straight at the page. That route is what turns Next's draft mode on, and
// without it the pane would show what the public sees, which for an
// unpublished post is a 404. The key proves the request came from an editor.
//
// {{slug}} is Directus's template syntax, the same double braces its display
// templates use. Directus reads the fields named in the address out of the
// item being edited and substitutes them before the pane loads anything, so a
// literal {{slug}} surviving into the request means the syntax is wrong.
//
// posts has a page of its own. The other three have no page each: their
// content is all rendered on /about, so that is where they point.
const PREVIEW_TARGETS = {
  about_page: "/about",
  site_settings: "/login",
  faq_entries: "/about",
  team_members: "/about",
  posts: "/blog/{{slug}}",
  // The kind is the page's path. In preview the page shows the draft saved
  // most recently rather than the published version.
  legal_documents: "/{{kind}}",
};

function previewUrlFor(collection, siteUrl, secret) {
  const target = PREVIEW_TARGETS[collection];
  if (!target) {
    throw new Error(`No preview address is defined for ${collection}.`);
  }
  // The secret is encoded, the target is not. A path is legal unencoded in a
  // query value, and leaving it readable is what makes the address in the
  // pane's request legible when something is wrong with it.
  return `${siteUrl}/api/preview/enable?key=${encodeURIComponent(secret)}&redirect=${target}`;
}

// ---------------------------------------------------------------------------
// The access model
// ---------------------------------------------------------------------------

function permission(collection, action, filter, fields = ["*"]) {
  return { collection, action, fields, permissions: filter ?? {}, validation: null, presets: null };
}

// What the public may read of a legal version. change_note is left out on
// purpose: it is internal, and leaving it off this list is what stops an
// anonymous API call returning it, not just the page declining to show it.
const LEGAL_PUBLIC_FIELDS = ["id", "kind", "status", "title", "body", "published_at", "date_created"];

// The public gets read access and nothing else. The status filter is the
// enforcement: the site asks for published items too, but that is convenience.
// Read on directus_files is not optional. Without it /assets answers 403 and
// every picture on the site is a broken frame.
const PUBLIC_PERMISSIONS = [
  permission("about_page", "read"),
  permission("site_settings", "read", undefined, ["creator_contact_email"]),
  ...WITH_STATUS.filter((c) => c !== "legal_documents").map((c) => permission(c, "read", PUBLISHED_ONLY)),
  permission("legal_documents", "read", PUBLISHED_ONLY, LEGAL_PUBLIC_FIELDS),
  permission("directus_files", "read"),
  // The site reads the wording with no token, the way it reads everything
  // else. The wording of an email is not a secret: every applicant gets it.
  permission("email_templates", "read", PUBLISHED_ONLY, EMAIL_PUBLIC_FIELDS),
];

// An editor writes content and touches nothing else. Delete is granted on the
// three repeatable content collections (faq_entries, team_members, posts) but
// not on about_page: that collection is a singleton with exactly one row, and
// deleting it would leave the About page with no content at all. There is no
// "add another" affordance to recover from that, so about_page keeps create,
// read and update only. site_settings is a singleton for the same reason and
// follows the same rule.
//
// No delete on directus_files. The relation from posts.cover_image sets the
// column to null on delete rather than blocking it, so an editor who deletes
// a file another published post still uses would silently blank that post's
// image for every visitor. An orphaned, unused file sitting in the library is
// a cosmetic cost; a live page silently losing its picture is not. No delete
// on settings, users, roles or policies either.
//
// legal_documents is different again. Every row is a version of the Terms or
// the Privacy Policy, and the rows together are the record of what wording was
// live when. So an editor can create a version, read every version, and
// update a version only while its stored status is still draft. Publishing is
// therefore the last edit a version ever receives. There is no delete: a
// deleted version is a hole in the record.
const DELETABLE_COLLECTIONS = CONTENT_COLLECTIONS.filter(
  (c) => c !== "about_page" && c !== "site_settings" && c !== "legal_documents",
);
const DRAFT_ONLY = { status: { _eq: "draft" } };
const EDITOR_PERMISSIONS = [
  ...CONTENT_COLLECTIONS.flatMap((c) => [
    permission(c, "create"),
    permission(c, "read"),
    permission(c, "update", c === "legal_documents" ? DRAFT_ONLY : undefined),
  ]),
  ...DELETABLE_COLLECTIONS.map((c) => permission(c, "delete")),
  // An editor changes the wording of an email and may add a row for one that
  // has none. No delete: the site would fall back to its built-in wording
  // without anyone having decided that.
  permission("email_templates", "create"),
  permission("email_templates", "read"),
  permission("email_templates", "update"),
  permission("directus_files", "create"),
  permission("directus_files", "read"),
  permission("directus_files", "update"),
];

// The preview user reads every item whatever its status, so an editor can see
// an unpublished page on the real site before anyone else can.
const PREVIEW_PERMISSIONS = CONTENT_COLLECTIONS.map((c) => permission(c, "read"));

// ---------------------------------------------------------------------------
// The publish flow
// ---------------------------------------------------------------------------

// Directus calls the site whenever content changes, so the site can drop the
// cache entry for the page that changed. The flow belongs here for the same
// reason the permissions do: it is built twice, once per environment, and a
// thing built twice by hand is a thing that drifts. A schema snapshot does not
// carry flows either, so this file is the only record of it.
const FLOW_NAME = "Revalidate the site";

// Action rather than filter. A filter trigger blocks, so it would hold the
// editor's save open until our site answered, and a slow or unreachable site
// would make saving look broken.
const FLOW_TRIGGER_TYPE = "action";
const FLOW_SCOPE = ["items.create", "items.update", "items.delete"];

// The one operation. Directus calls its id "request" and shows it in the
// interface as "Webhook / Request URL". The key is this operation's name
// inside the flow, which is what later steps would read from; there are no
// later steps, but the key still has to be stable so a re-run finds it.
const REQUEST_KEY = "revalidate_request";
const REQUEST_NAME = "Call the site";

// {{$trigger.collection}} is filled in by Directus from the event before the
// request goes out, so the site is told which collection changed and can
// expire only that page.
const REQUEST_BODY = '{"collection": "{{$trigger.collection}}"}';

function flowOptions() {
  return { type: FLOW_TRIGGER_TYPE, scope: FLOW_SCOPE, collections: CONTENT_COLLECTIONS };
}

function requestOptions(siteUrl, secret) {
  return {
    method: "POST",
    url: `${siteUrl}/api/revalidate`,
    headers: [
      { header: "x-cms-revalidate-secret", value: secret },
      { header: "Content-Type", value: "application/json" },
    ],
    body: REQUEST_BODY,
  };
}

const EDITOR_POLICY = "Content editor";
const EDITOR_ROLE = "Content editor";
const PREVIEW_POLICY = "Site preview";
const PREVIEW_ROLE = "Site preview";
const PREVIEW_USER_EMAIL = "site-preview@kelelecollective.org";

// ---------------------------------------------------------------------------
// Counting, so a first run and a second run do not look the same
// ---------------------------------------------------------------------------

const tally = { created: 0, updated: 0, found: 0 };
const lines = [];

function record(verb, what) {
  tally[verb] += 1;
  lines.push(`${verb.padEnd(7)} ${what}`);
}

// ---------------------------------------------------------------------------
// Talking to Directus
// ---------------------------------------------------------------------------

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}. See the usage note at the top of this file.`);
    process.exit(1);
  }
  return value;
}

const base = requireEnv("CMS_URL").replace(/\/+$/, "");
let accessToken = "";

async function call(method, path, body) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }
  return { ok: response.ok, status: response.status, body: parsed, text };
}

// A request that must work. The response body names the cause where a status
// code alone would support half a dozen theories, so it goes into the error.
async function must(method, path, body) {
  const result = await call(method, path, body);
  if (!result.ok) {
    throw new Error(`${method} ${path} failed: ${result.status} ${result.text.slice(0, 400)}`);
  }
  return result.body?.data;
}

// Directus answers a missing item with 403 as often as 404, because it will not
// confirm that something exists to a caller who could not read it either way.
async function maybe(path) {
  const result = await call("GET", path);
  if (result.ok) return result.body?.data ?? null;
  if (result.status === 403 || result.status === 404) return null;
  throw new Error(`GET ${path} failed: ${result.status} ${result.text.slice(0, 400)}`);
}

async function login() {
  // A static admin token, when one is given, is used as it is. It lets the
  // script reach an instance over its public address without a password.
  if (process.env.CMS_ADMIN_TOKEN) {
    accessToken = process.env.CMS_ADMIN_TOKEN;
    return;
  }
  const email = requireEnv("CMS_ADMIN_EMAIL");
  const password = requireEnv("CMS_ADMIN_PASSWORD");
  const result = await call("POST", "/auth/login", { email, password, mode: "json" });
  if (!result.ok) {
    throw new Error(`Sign in failed: ${result.status} ${result.text.slice(0, 200)}`);
  }
  accessToken = result.body.data.access_token;
}

// ---------------------------------------------------------------------------
// Collections and fields
// ---------------------------------------------------------------------------

// The parts of a field this script keeps honest, and only the parts the model
// above actually states. Anything the model leaves unsaid is Directus's to
// decide, so comparing it would report drift that is not drift: a primary key,
// for one, comes back unique and not nullable whatever the model says.
//
// Type is compared elsewhere but never changed, because altering a live
// column's type can lose what is in it.
const META_KEYS = ["required"];
const SCHEMA_KEYS = ["default_value", "is_unique", "is_nullable", "max_length"];

// Options are compared whole, with keys sorted, so a toolbar change reaches a
// field that already exists. Before this a changed toolbar only reached a
// freshly created instance.
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, stable(value[k])]));
  }
  return value;
}

function drifted(spec, existing) {
  if (spec.meta?.options !== undefined) {
    if (JSON.stringify(stable(existing.meta?.options ?? null)) !== JSON.stringify(stable(spec.meta.options))) return true;
  }
  for (const key of META_KEYS) {
    if (!(key in (spec.meta ?? {}))) continue;
    if ((existing.meta?.[key] ?? false) !== spec.meta[key]) return true;
  }
  for (const key of SCHEMA_KEYS) {
    if (!(key in (spec.schema ?? {}))) continue;
    if ((existing.schema?.[key] ?? null) !== spec.schema[key]) return true;
  }
  return false;
}

async function ensureCollection(spec) {
  const existing = await maybe(`/collections/${spec.collection}`);
  if (!existing) {
    await must("POST", "/collections", {
      collection: spec.collection,
      meta: spec.meta,
      schema: { name: spec.collection },
      fields: spec.fields,
    });
    record("created", `collection ${spec.collection} with ${spec.fields.length} fields`);
    return;
  }
  record("found", `collection ${spec.collection}`);
  await ensureFields(spec);
}

// Gives the CMS its first copy of each email, published, from the built-in
// wording. A key that already has a row is left exactly as it is, whatever
// its status, so an editor's wording is never overwritten by a re-run.
async function ensureEmailTemplates() {
  const rows = await must("GET", "/items/email_templates?fields=key&limit=-1");
  const have = new Set(rows.map((r) => r.key));
  for (const key of EMAIL_TEMPLATE_KEYS) {
    if (have.has(key)) {
      record("found", `email template ${key}`);
      continue;
    }
    await must("POST", "/items/email_templates", {
      key,
      status: "published",
      subject: MAIL_DEFAULTS[key].subject,
      body: MAIL_DEFAULTS[key].body,
    });
    record("created", `email template ${key}`);
  }
}

async function ensureFields(spec) {
  const existing = await must("GET", `/fields/${spec.collection}?limit=-1`);
  const byName = new Map(existing.map((f) => [f.field, f]));
  for (const field of spec.fields) {
    const current = byName.get(field.field);
    if (!current) {
      await must("POST", `/fields/${spec.collection}`, field);
      record("created", `field ${spec.collection}.${field.field}`);
      continue;
    }
    if (current.type !== field.type) {
      throw new Error(
        `Field ${spec.collection}.${field.field} is type ${current.type} but the model says ${field.type}. ` +
          `Changing a live column's type can lose data, so fix it by hand and run this again.`,
      );
    }
    if (!drifted(field, current)) {
      record("found", `field ${spec.collection}.${field.field}`);
      continue;
    }
    await must("PATCH", `/fields/${spec.collection}/${field.field}`, { meta: field.meta, schema: field.schema });
    record("updated", `field ${spec.collection}.${field.field}`);
  }
}

// The address is stored on the collection's meta. It is read back and compared
// before anything is written, so a second run reports nothing, and it is never
// printed: it carries the preview secret in its query string. That is also why
// deploy/cms/schema/snapshot.yaml must not be re-exported by hand once this has
// run, a schema export captures preview_url. scripts/cms-snapshot.sh refuses an
// export containing "key=" for exactly this reason.
async function ensurePreviewUrls() {
  const siteUrl = requireEnv("CMS_SITE_URL").replace(/\/+$/, "");
  const secret = requireEnv("CMS_PREVIEW_SECRET");

  for (const collection of CONTENT_COLLECTIONS) {
    const wanted = previewUrlFor(collection, siteUrl, secret);
    const current = await must("GET", `/collections/${collection}`);
    const existing = current?.meta?.preview_url ?? null;
    if (existing === wanted) {
      record("found", `preview address for ${collection}`);
      continue;
    }
    await must("PATCH", `/collections/${collection}`, { meta: { preview_url: wanted } });
    record(existing ? "updated" : "created", `preview address for ${collection}`);
  }
}

async function ensureRelation(spec) {
  const existing = await maybe(`/relations/${spec.collection}/${spec.field}`);
  if (existing) {
    record("found", `relation ${spec.collection}.${spec.field}`);
    return;
  }
  await must("POST", "/relations", spec);
  record("created", `relation ${spec.collection}.${spec.field}`);
}

// ---------------------------------------------------------------------------
// Policies, permissions, roles and users
// ---------------------------------------------------------------------------

// The public policy has no fixed name across installs, and its stored name is a
// translation key. What identifies it is the access row that belongs to neither
// a role nor a user: that is what Directus consults for an unauthenticated
// request.
async function findPublicPolicy() {
  const rows = await must("GET", "/access?filter[role][_null]=true&filter[user][_null]=true&fields=policy&limit=-1");
  if (!rows.length) {
    throw new Error("No public access row found, so there is no policy to grant public reads on.");
  }
  return rows[0].policy;
}

async function ensurePolicy(name, extra) {
  const found = await must(
    "GET",
    `/policies?filter[name][_eq]=${encodeURIComponent(name)}&fields=id,name,description&limit=1`,
  );
  if (found.length) {
    // The description is what an administrator reads to learn what the policy
    // allows, so it is kept in step with the permissions when they change.
    if (extra.description !== undefined && found[0].description !== extra.description) {
      await must("PATCH", `/policies/${found[0].id}`, { description: extra.description });
      record("updated", `policy ${name} description`);
      return found[0].id;
    }
    record("found", `policy ${name}`);
    return found[0].id;
  }
  const created = await must("POST", "/policies", { name, admin_access: false, ...extra });
  record("created", `policy ${name}`);
  return created.id;
}

async function ensureRole(name, icon) {
  const found = await must("GET", `/roles?filter[name][_eq]=${encodeURIComponent(name)}&fields=id,name&limit=1`);
  if (found.length) {
    record("found", `role ${name}`);
    return found[0].id;
  }
  const created = await must("POST", "/roles", { name, icon });
  record("created", `role ${name}`);
  return created.id;
}

async function ensureAccess(roleId, policyId, label) {
  const found = await must(
    "GET",
    `/access?filter[role][_eq]=${roleId}&filter[policy][_eq]=${policyId}&fields=id&limit=1`,
  );
  if (found.length) {
    record("found", `policy attached to role ${label}`);
    return;
  }
  await must("POST", "/access", { role: roleId, policy: policyId });
  record("created", `policy attached to role ${label}`);
}

function samePermission(current, wanted) {
  return (
    JSON.stringify(current.permissions ?? {}) === JSON.stringify(wanted.permissions) &&
    JSON.stringify(current.fields ?? []) === JSON.stringify(wanted.fields)
  );
}

async function ensurePermissions(policyId, wantedList, label) {
  const current = await must("GET", `/permissions?filter[policy][_eq]=${policyId}&limit=-1`);
  const byKey = new Map(current.filter((p) => p.policy).map((p) => [`${p.collection}:${p.action}`, p]));
  for (const wanted of wantedList) {
    const key = `${wanted.collection}:${wanted.action}`;
    const existing = byKey.get(key);
    if (!existing) {
      await must("POST", "/permissions", { ...wanted, policy: policyId });
      record("created", `permission ${label} ${key}`);
      continue;
    }
    if (samePermission(existing, wanted)) {
      record("found", `permission ${label} ${key}`);
      continue;
    }
    await must("PATCH", `/permissions/${existing.id}`, wanted);
    record("updated", `permission ${label} ${key}`);
  }
  // A permission this script did not ask for is a hole in the model, so it goes
  // rather than being left to widen quietly.
  const wantedKeys = new Set(wantedList.map((w) => `${w.collection}:${w.action}`));
  for (const [key, row] of byKey) {
    if (wantedKeys.has(key)) continue;
    await must("DELETE", `/permissions/${row.id}`);
    record("updated", `permission ${label} ${key} removed, the model does not grant it`);
  }
}

async function ensureUser(email, roleId, names) {
  const found = await must("GET", `/users?filter[email][_eq]=${encodeURIComponent(email)}&fields=id,role&limit=1`);
  if (found.length) {
    record("found", `user ${email}`);
    return found[0].id;
  }
  const created = await must("POST", "/users", {
    email,
    role: roleId,
    status: "active",
    first_name: names.first,
    last_name: names.last,
  });
  record("created", `user ${email}`);
  return created.id;
}

// A static token is written to a file rather than printed, because anything
// printed lands in scrollback, in a transcript, and in whatever is reading
// either of them. An existing token is left alone: it cannot be read back out
// of Directus, and replacing it would break every caller already using it.
async function ensureStaticToken(userId, label, tokensDir) {
  const user = await must("GET", `/users/${userId}?fields=token`);
  if (user.token) {
    record("found", `static token for ${label}`);
    return;
  }
  if (!tokensDir) {
    throw new Error(`${label} has no static token and --tokens-dir was not given, so there is nowhere safe to put one.`);
  }
  const token = randomBytes(32).toString("base64url");
  await must("PATCH", `/users/${userId}`, { token });
  const path = join(tokensDir, `${label.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.txt`);
  writeFileSync(path, `${token}\n`, { mode: 0o600 });
  record("created", `static token for ${label}, written to ${path}`);
}

// ---------------------------------------------------------------------------
// The flow
// ---------------------------------------------------------------------------

// Postgres does not promise to keep the key order of a stored JSON object, so
// these compare the parts by name rather than comparing serialised blobs. A
// blob comparison would report drift on every run and rewrite the flow each
// time, which is the opposite of what this script is for.
function sameList(current, wanted) {
  const left = [...(Array.isArray(current) ? current : [])].sort();
  const right = [...wanted].sort();
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function sameFlowOptions(current, wanted) {
  return (
    current?.type === wanted.type &&
    sameList(current?.scope, wanted.scope) &&
    sameList(current?.collections, wanted.collections)
  );
}

function sameRequestOptions(current, wanted) {
  if (!current) return false;
  if (current.method !== wanted.method) return false;
  if (current.url !== wanted.url) return false;
  if (current.body !== wanted.body) return false;
  const present = new Map(
    (Array.isArray(current.headers) ? current.headers : []).map((h) => [h.header, h.value]),
  );
  if (present.size !== wanted.headers.length) return false;
  return wanted.headers.every((h) => present.get(h.header) === h.value);
}

// The secret rides in a request header, so it is read from the environment and
// never written into this file or into any message this script prints. The
// record lines below name the flow and the operation and nothing else.
async function ensureFlow() {
  const siteUrl = requireEnv("CMS_SITE_URL").replace(/\/+$/, "");
  const secret = requireEnv("CMS_REVALIDATE_SECRET");

  const wantedFlow = {
    name: FLOW_NAME,
    icon: "published_with_changes",
    description: "Tells the site to drop its cached copy of whatever page just changed.",
    status: "active",
    trigger: "event",
    accountability: "all",
    options: flowOptions(),
  };
  const wantedOperation = {
    name: REQUEST_NAME,
    key: REQUEST_KEY,
    type: "request",
    options: requestOptions(siteUrl, secret),
  };

  const found = await must(
    "GET",
    `/flows?filter[name][_eq]=${encodeURIComponent(FLOW_NAME)}` +
      "&fields=id,status,trigger,accountability,options,operation&limit=1",
  );

  if (!found.length) {
    const flow = await must("POST", "/flows", wantedFlow);
    const operation = await must("POST", "/operations", {
      ...wantedOperation,
      flow: flow.id,
      position_x: 19,
      position_y: 1,
    });
    // The flow's own operation field is what makes this the first step. A flow
    // whose operation is null has a trigger and runs nothing.
    await must("PATCH", `/flows/${flow.id}`, { operation: operation.id });
    record("created", `flow ${FLOW_NAME}`);
    return;
  }

  const flow = found[0];
  const flowDrifted =
    flow.status !== wantedFlow.status ||
    flow.trigger !== wantedFlow.trigger ||
    flow.accountability !== wantedFlow.accountability ||
    !sameFlowOptions(flow.options, wantedFlow.options);

  if (flowDrifted) {
    await must("PATCH", `/flows/${flow.id}`, {
      status: wantedFlow.status,
      trigger: wantedFlow.trigger,
      accountability: wantedFlow.accountability,
      options: wantedFlow.options,
    });
    record("updated", `flow ${FLOW_NAME}`);
  } else {
    record("found", `flow ${FLOW_NAME}`);
  }

  const operations = await must(
    "GET",
    `/operations?filter[flow][_eq]=${flow.id}&fields=id,key,type,options&limit=-1`,
  );
  const existing = operations.find((o) => o.key === REQUEST_KEY) ?? null;

  if (!existing) {
    const operation = await must("POST", "/operations", {
      ...wantedOperation,
      flow: flow.id,
      position_x: 19,
      position_y: 1,
    });
    await must("PATCH", `/flows/${flow.id}`, { operation: operation.id });
    record("created", `operation ${REQUEST_KEY} on flow ${FLOW_NAME}`);
    return;
  }

  if (existing.type !== wantedOperation.type || !sameRequestOptions(existing.options, wantedOperation.options)) {
    await must("PATCH", `/operations/${existing.id}`, {
      type: wantedOperation.type,
      options: wantedOperation.options,
    });
    record("updated", `operation ${REQUEST_KEY} on flow ${FLOW_NAME}`);
  } else {
    record("found", `operation ${REQUEST_KEY} on flow ${FLOW_NAME}`);
  }

  if (flow.operation !== existing.id) {
    await must("PATCH", `/flows/${flow.id}`, { operation: existing.id });
    record("updated", `flow ${FLOW_NAME} now starts at ${REQUEST_KEY}`);
  }
}

// ---------------------------------------------------------------------------

async function main() {
  const tokensDirFlag = process.argv.indexOf("--tokens-dir");
  const tokensDir = tokensDirFlag === -1 ? "" : process.argv[tokensDirFlag + 1];
  if (tokensDir) mkdirSync(tokensDir, { recursive: true, mode: 0o700 });

  await login();

  for (const spec of COLLECTIONS) await ensureCollection(spec);
  await ensureCollection(EMAIL_TEMPLATES);
  await ensureEmailTemplates();
  for (const spec of RELATIONS) await ensureRelation(spec);
  await ensurePreviewUrls();

  const publicPolicy = await findPublicPolicy();
  await ensurePermissions(publicPolicy, PUBLIC_PERMISSIONS, "public");

  const editorPolicy = await ensurePolicy(EDITOR_POLICY, {
    app_access: true,
    icon: "edit",
    description: "Writes content and can delete faq_entries, team_members and posts. Legal versions can be created, and edited only while still a draft. No delete on about_page, site_settings, legal_documents or directus_files, and no settings, users, roles or policies.",
  });
  const editorRole = await ensureRole(EDITOR_ROLE, "edit");
  await ensureAccess(editorRole, editorPolicy, EDITOR_ROLE);
  await ensurePermissions(editorPolicy, EDITOR_PERMISSIONS, "editor");

  const previewPolicy = await ensurePolicy(PREVIEW_POLICY, {
    app_access: false,
    icon: "visibility",
    description: "Reads every item whatever its status, for the site's preview mode. Nothing else.",
  });
  const previewRole = await ensureRole(PREVIEW_ROLE, "visibility");
  await ensureAccess(previewRole, previewPolicy, PREVIEW_ROLE);
  await ensurePermissions(previewPolicy, PREVIEW_PERMISSIONS, "preview");

  const previewUser = await ensureUser(PREVIEW_USER_EMAIL, previewRole, { first: "Site", last: "Preview" });
  await ensureStaticToken(previewUser, "preview token", tokensDir);

  await ensureFlow();

  // A static token for the administrator, so a migration or a maintenance
  // script can reach the API without a password and without a sign in step.
  // It is a standing full access credential, so it belongs in pass and nowhere
  // else. Run without --tokens-dir to skip minting one.
  if (tokensDir) {
    const self = await must("GET", "/users/me?fields=id");
    await ensureStaticToken(self.id, "admin token", tokensDir);
  }

  for (const line of lines) console.log(line);
  console.log("");
  console.log(`created ${tally.created}, updated ${tally.updated}, already present ${tally.found}`);
  if (tally.created === 0 && tally.updated === 0) {
    console.log("Nothing changed. The instance already matches the model.");
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
