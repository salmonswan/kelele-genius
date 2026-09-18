import { LegalDocumentPage } from "@/components/content/legal-page";

// The wording is versioned in the CMS, in legal_documents. This route renders
// per request for the same reason /about does: a publish must show on the very
// next load. See README's section on legal documents.
export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  return <LegalDocumentPage kind="privacy" />;
}
