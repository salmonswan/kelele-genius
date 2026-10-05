// One-off, idempotent seed script. Populates the staging `creators`
// collection with one document per verification case the creator-data-
// exposure plan needs to check against: public, pending, rejected, notYet,
// verified-but-withdrawn, and a pre-userId legacy record. Without this data
// every later staging verification in that plan (Tasks 3, 4, 5, 6) would be
// checking a query against an empty collection, which looks identical
// whether the query is right or wrong.
//
//   GOOGLE_APPLICATION_CREDENTIALS=<path to staging service account json> \
//   node scripts/seed-staging-creators.mjs --project kelele-genius-staging [--apply]
//
// Without --apply it reports what it would write and writes nothing.
import { readFileSync } from "node:fs";
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

// Contact details live in creators/{id}/contact/current, for members only,
// never on the creator document. Must agree with CONTACT_FIELDS in
// src/types/creator-contact.ts.
const CONTACT_FIELDS = [
  "email", "phone", "whatsapp", "website", "behance", "instagram",
  "youtube", "linkedin", "portfolioOther", "externalLinks",
];
function splitContact(data) {
  const creator = { ...data };
  const contact = {};
  for (const f of CONTACT_FIELDS) {
    contact[f] = creator[f] ?? (f === "externalLinks" ? [] : "");
    delete creator[f];
  }
  return { creator, contact };
}

const args = process.argv.slice(2);
const projectFlag = args.indexOf("--project");
const projectId = projectFlag === -1 ? null : args[projectFlag + 1];
const apply = args.includes("--apply");
const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;

const STAGING_PROJECT_ID = "kelele-genius-staging";

if (!projectId) {
  console.error("Missing --project. Pass the Firebase project id.");
  process.exit(1);
}
if (!keyPath) {
  console.error("Missing GOOGLE_APPLICATION_CREDENTIALS.");
  process.exit(1);
}

const sa = JSON.parse(readFileSync(keyPath, "utf8"));
if (sa.project_id !== projectId) {
  // Same guard as the review migration script: running this against the
  // wrong project with the wrong key is otherwise silent.
  console.error(
    `Service account is for ${sa.project_id} but --project says ${projectId}. Refusing.`,
  );
  process.exit(1);
}

// Second, harder guard on top of the service-account match above. This seeds
// throwaway test data, and test data has no reason to exist anywhere but
// staging. Even a correctly-matched production service account and
// --project kelele-genius is refused here, so the script is structurally
// incapable of writing to production: there is no combination of flags or
// credentials that gets past this line for any project other than staging.
if (projectId !== STAGING_PROJECT_ID) {
  console.error(
    `This script only seeds ${STAGING_PROJECT_ID}. Refusing to run against ${projectId}.`,
  );
  process.exit(1);
}

initializeApp({ credential: cert(sa) });
const db = getFirestore();

// test-creative@kelele.test's real staging uid, provisioned by running
// `FIREBASE_SERVICE_ACCOUNT_PATH=<staging key> node scripts/seed-test-users.mjs`
// against kelele-genius-staging. A signed-in user with this uid can exercise
// the Task 6 owner-path check against the pending record below.
const OWNER_TEST_UID = "B7Bj3WG4bFXDwrOcWZITdGniTS73";

// Mirrors src/types/creator.ts's experienceToLevel. Duplicated rather than
// imported: this is a plain .mjs script and that module is TypeScript, which
// Node 20 cannot load without a build step.
function experienceToLevel(years) {
  if (years <= 2) return 1;
  if (years <= 5) return 2;
  return 3;
}

// Builds the same field set src/types/creator.ts's creatorToFirestore
// produces, so these documents read back through creatorFromFirestore
// exactly like a real application would.
function creator({
  name,
  initials,
  companyName = "",
  discipline,
  specification = null,
  yearsOfExperience,
  bio,
  location,
  priceRange = "mid",
  email,
  status,
  isPublic,
  userId = null,
  reviewer = null,
}) {
  const mainSkill = { discipline, specification, yearsOfExperience };
  return {
    userId,
    name,
    initials,
    companyName,
    profilePhotoUrl: "",
    artistName: null,
    companyRole: "none",
    mainSkill,
    sideSkills: [],
    specialties: [],
    software: [],
    services: bio,
    externalLinks: [],
    featuredVideoUrls: [],
    clients: [],
    primarySkill: mainSkill.discipline,
    skills: [mainSkill.discipline],
    level: experienceToLevel(mainSkill.yearsOfExperience),
    priceRange,
    bio,
    location,
    featured: false,
    isPublic,
    email,
    phone: "",
    whatsapp: "",
    status,
    portfolio: [],
    behance: "",
    instagram: "",
    youtube: "",
    linkedin: "",
    website: "",
    portfolioOther: "",
    reviewNotes: reviewer?.reviewNotes ?? "",
    reviewedBy: reviewer?.reviewedBy ?? "",
    reviewedAt: reviewer?.reviewedAt ?? "",
    reapplyAfter: reviewer?.reapplyAfter ?? "",
  };
}

const SEED_DOCUMENTS = [
  // 1-2: verified, public. What the directory, the auth background and
  // bookmarks should see.
  {
    id: "seed-verified-1",
    data: creator({
      name: "Amina Nakato",
      initials: "AN",
      discipline: "Graphic Designer",
      specification: "Brand Identity",
      yearsOfExperience: 6,
      bio: "Brand identity and packaging designer based in Kampala.",
      location: "Kampala",
      priceRange: "mid",
      email: "amina.nakato@example.com",
      status: "verified",
      isPublic: true,
    }),
  },
  {
    id: "seed-verified-2",
    data: creator({
      name: "David Okello",
      initials: "DO",
      discipline: "Photographer",
      specification: "Portrait",
      yearsOfExperience: 8,
      bio: "Portrait and event photographer covering Kampala and Entebbe.",
      location: "Kampala",
      priceRange: "premium",
      email: "david.okello@example.com",
      status: "verified",
      isPublic: true,
    }),
  },
  // 3: verifiedEmerging, public.
  {
    id: "seed-verified-emerging-1",
    data: creator({
      name: "Grace Namutebi",
      initials: "GN",
      discipline: "Illustrator",
      yearsOfExperience: 2,
      bio: "Illustrator working across editorial and children's books.",
      location: "Kampala",
      priceRange: "budget",
      email: "grace.namutebi@example.com",
      status: "verifiedEmerging",
      isPublic: true,
    }),
  },
  // 4: pending, isPublic true. Not a mistake: creatorFromFirestore defaults
  // isPublic to true, so this is exactly the production situation the rule
  // has to catch. Carries the owner-test uid so the Task 6 owner-path check
  // has a non-public record to claim.
  {
    id: "seed-pending-1",
    data: creator({
      name: "Brian Ssentongo",
      initials: "BS",
      discipline: "Cinematographer",
      yearsOfExperience: 3,
      bio: "Documentary and corporate videographer, still under review.",
      location: "Kampala",
      priceRange: "mid",
      email: "brian.ssentongo@example.com",
      status: "pending",
      isPublic: true,
      userId: OWNER_TEST_UID,
    }),
  },
  // 5: rejected, with all four reviewer fields populated. Task 4 migrates
  // this one out of the document and Task 5 must 404 it.
  {
    id: "seed-rejected-1",
    data: creator({
      name: "Patrick Mugisha",
      initials: "PM",
      discipline: "Content Creator",
      yearsOfExperience: 1,
      bio: "Social media content creator.",
      location: "Kampala",
      priceRange: "budget",
      email: "patrick.mugisha@example.com",
      status: "rejected",
      isPublic: false,
      reviewer: {
        reviewNotes:
          "Portfolio links were broken and the sample reel did not play. Reapply once a working portfolio is available.",
        reviewedBy: "tobi@kelele.com",
        reviewedAt: "2026-06-02T09:15:00.000Z",
        reapplyAfter: "2026-09-02",
      },
    }),
  },
  // 6: notYet, also with the four reviewer fields populated.
  {
    id: "seed-notyet-1",
    data: creator({
      name: "Sarah Nabirye",
      initials: "SN",
      discipline: "Set Designer",
      specification: "Styling",
      yearsOfExperience: 2,
      bio: "Fashion stylist building out a client portfolio.",
      location: "Kampala",
      priceRange: "budget",
      email: "sarah.nabirye@example.com",
      status: "notYet",
      isPublic: false,
      reviewer: {
        reviewNotes:
          "Promising work but only two portfolio pieces so far. Come back with a fuller body of work.",
        reviewedBy: "tobi@kelele.com",
        reviewedAt: "2026-07-14T11:40:00.000Z",
        reapplyAfter: "2026-10-14",
      },
    }),
  },
  // 7: verified, isPublic false. Verified but withdrawn from the directory,
  // so a status-only check does not cover it.
  {
    id: "seed-verified-private-1",
    data: creator({
      name: "Joseph Kato",
      initials: "JK",
      discipline: "Audio Producer",
      yearsOfExperience: 10,
      bio: "Audio engineer and music producer, currently fully booked.",
      location: "Kampala",
      priceRange: "premium",
      email: "joseph.kato@example.com",
      status: "verified",
      isPublic: false,
    }),
  },
  // 8: userId null, isPublic false, non-public status. Represents the
  // pre-userId records the spec calls out as admin-readable only: no
  // isPublic/status branch of the rule can reach it, and no owner branch can
  // either, because no signed-in uid is ever null.
  {
    id: "seed-legacy-no-userid-1",
    data: creator({
      name: "Esther Auma",
      initials: "EA",
      discipline: "Writer",
      yearsOfExperience: 5,
      bio: "Editorial illustrator, profile predates account linking.",
      location: "Kampala",
      priceRange: "mid",
      email: "esther.auma@example.com",
      status: "pending",
      isPublic: false,
      userId: null,
    }),
  },
];

async function main() {
  console.log(
    `${apply ? "Writing" : "Would write"} ${SEED_DOCUMENTS.length} document(s) to ${projectId}/creators`,
  );

  let written = 0;
  for (const { id, data } of SEED_DOCUMENTS) {
    console.log(`  ${id.padEnd(28)} status=${data.status.padEnd(16)} isPublic=${data.isPublic} userId=${data.userId ?? "null"}`);
    if (apply) {
      // Fixed ids + merge: true make this idempotent. Re-running never
      // duplicates a document, it only overwrites the same one.
      const { creator, contact } = splitContact(data);
      const ref = db.collection("creators").doc(id);
      await ref.set(creator, { merge: true });
      await ref.collection("contact").doc("current").set(contact);
    }
    written += 1;
  }

  // The count is the whole safeguard here: "wrote 8" and "wrote 0" must not
  // look the same on the way out.
  console.log(
    `${apply ? "Wrote" : "Would write"} ${written} document(s).`,
  );
  process.exit(0);
}

await main();
