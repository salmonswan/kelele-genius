import { ApplyWizard } from "@/components/apply/wizard";
import { getCreatorContactEmail } from "@/cms/site-settings";

export default async function ApplyPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  const { code } = await searchParams;
  const inviteCode = typeof code === "string" ? code.slice(0, 32) : undefined;
  const contactEmail = await getCreatorContactEmail();
  return <ApplyWizard inviteCode={inviteCode} contactEmail={contactEmail} />;
}
