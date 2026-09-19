import { ApplyWizard } from "@/components/apply/wizard";
import { getCreatorContactEmail } from "@/cms/site-settings";
import { GrainBackground } from "@/components/app-shell/grain-background";

export default async function ApplyPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  const { code } = await searchParams;
  const inviteCode = typeof code === "string" ? code.slice(0, 32) : undefined;
  const contactEmail = await getCreatorContactEmail();
  return (
    <>
      <GrainBackground />
      <ApplyWizard inviteCode={inviteCode} contactEmail={contactEmail} />
    </>
  );
}
