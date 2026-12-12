import { prisma } from "@/lib/db/prisma";
import { requirePageAuth } from "@/lib/auth/session";
import { getSystemSettings } from "@/lib/db/helpers";
import { AppShell } from "@/components/layout/AppShell";
import { PengaturanClient } from "@/components/features/PengaturanClient";

export const dynamic = "force-dynamic";

export default async function PengaturanPage() {
  const user = await requirePageAuth("settings:manage");
  const now = new Date();

  const [settings, logs] = await Promise.all([
    getSystemSettings(),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        user: { select: { fullName: true, username: true, role: true } },
      },
    }),
  ]);

  return (
    <AppShell
      user={user}
      serverTimeMs={now.getTime()}
      title="Pengaturan & Audit Log"
      subtitle="Konfigurasi tarif, jam operasional, struk, dan log audit sistem"
    >
      <PengaturanClient
        initialSettings={{
          businessName: settings.businessName,
          businessAddress: settings.businessAddress,
          receiptFooter: settings.receiptFooter,
          regularRate: settings.regularRate,
          happyHourRate: settings.happyHourRate,
          happyHourStart: settings.happyHourStart,
          happyHourEnd: settings.happyHourEnd,
          happyHourDays: settings.happyHourDays,
          weekdayOpen: settings.weekdayOpen,
          weekdayClose: settings.weekdayClose,
          weekendOpen: settings.weekendOpen,
          weekendClose: settings.weekendClose,
          minDurationMinutes: settings.minDurationMinutes,
          durationStepMinutes: settings.durationStepMinutes,
        }}
        initialLogs={logs.map((l) => ({
          id: l.id,
          action: l.action,
          entityType: l.entityType,
          summary: l.summary,
          createdAt: l.createdAt.toISOString(),
          user: l.user,
        }))}
      />
    </AppShell>
  );
}
