import type { Metadata } from "next";
import { ResetPassword } from "@/components/auth/reset-password";

export const metadata: Metadata = {
  title: "Choose a new password · Genius",
  robots: { index: false },
};

// Where the link in the "reset your password" email lands. The code in the
// address is single use and is handed straight to Firebase.
export default async function ResetPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { code } = await searchParams;
  return <ResetPassword code={typeof code === "string" ? code : ""} />;
}
