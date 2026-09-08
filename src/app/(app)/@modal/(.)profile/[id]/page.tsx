import { notFound } from "next/navigation";
import { ProfileContent } from "@/components/profile/profile-content";
import { ProfileModal } from "@/components/profile/profile-modal";
import { fetchPublicCreatorServer } from "@/lib/firestore/creators-server";

export const revalidate = 60;

export default async function InterceptedProfilePage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const creator = await fetchPublicCreatorServer(id);
  if (!creator) notFound();

  return (
    <ProfileModal>
      <ProfileContent creator={creator} variant="modal" />
    </ProfileModal>
  );
}
