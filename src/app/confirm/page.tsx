import type { Metadata } from "next";
import { ConfirmAddress } from "@/components/auth/confirm-address";

export const metadata: Metadata = {
  title: "Confirm your email address · Genius",
  robots: { index: false },
};

// Where the link in the "confirm your email address" email lands. The code
// in the address is single use and is handed straight to Firebase.
export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { code } = await searchParams;
  return <ConfirmAddress code={typeof code === "string" ? code : ""} />;
}
