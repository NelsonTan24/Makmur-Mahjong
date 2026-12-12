import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getDefaultRoute } from "@/lib/auth/permissions";
import { LoginClient } from "@/components/features/LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string; next?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) {
    redirect(getDefaultRoute(user.role));
  }

  const sp = await searchParams;

  return (
    <LoginClient
      serverTimeMs={Date.now()}
      expiredSession={sp.expired === "1"}
      nextPath={sp.next}
    />
  );
}
