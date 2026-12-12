import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getDefaultRoute } from "@/lib/auth/permissions";
import { SignupClient } from "@/components/features/SignupClient";

export const dynamic = "force-dynamic";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) {
    redirect(getDefaultRoute(user.role));
  }

  const sp = await searchParams;
  return <SignupClient serverTimeMs={Date.now()} nextPath={sp.next} />;
}
