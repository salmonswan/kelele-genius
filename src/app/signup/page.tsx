import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthScreen } from "@/components/auth/auth-screen";

export default async function SignupPage() {
  const store = await cookies();
  if (store.get("__kelele_session")) {
    redirect("/");
  }
  return <AuthScreen initialView="finder" initialMode="signup" />;
}
