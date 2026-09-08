import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ProfileContent } from "@/components/profile/profile-content";
import { fetchPublicCreatorServer } from "@/lib/firestore/creators-server";

export const revalidate = 60;

export async function generateMetadata(props: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await props.params;
  const creator = await fetchPublicCreatorServer(id);
  if (!creator) return { title: "Profile not found — Kelele" };

  const title = `${creator.name} — ${creator.mainSkill.discipline} · Kelele`;
  const description =
    creator.bio.slice(0, 160) ||
    `${creator.mainSkill.discipline} based in ${creator.location}, vetted by Kelele Collective.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "profile",
      images: creator.profilePhotoUrl ? [creator.profilePhotoUrl] : undefined,
    },
  };
}

export default async function ProfilePage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const creator = await fetchPublicCreatorServer(id);
  if (!creator) notFound();

  return <ProfileContent creator={creator} variant="page" />;
}
