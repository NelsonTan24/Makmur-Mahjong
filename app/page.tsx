import { getCurrentUser } from "@/lib/auth/session";
import { getDefaultRoute } from "@/lib/auth/permissions";
import { getPublicTableAvailability } from "@/lib/services/portal-service";
import { LandingClient } from "@/components/features/LandingClient";

export const dynamic = "force-dynamic";

export default async function RootLandingPage() {
  const [availability, user] = await Promise.all([
    getPublicTableAvailability(),
    getCurrentUser(),
  ]);

  return (
    <LandingClient
      initialData={availability}
      currentUser={
        user
          ? {
              fullName: user.fullName,
              role: user.role,
              defaultRoute: getDefaultRoute(user.role),
            }
          : null
      }
    />
  );
}
