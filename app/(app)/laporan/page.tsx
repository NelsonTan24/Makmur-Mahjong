import { prisma } from "@/lib/db/prisma";
import { requirePageAuth } from "@/lib/auth/session";
import { formatTanggalInputWITA, parseWITAToUtc } from "@/lib/format";
import { AppShell } from "@/components/layout/AppShell";
import { LaporanClient } from "@/components/features/LaporanClient";

export const dynamic = "force-dynamic";

export default async function LaporanPage() {
  const user = await requirePageAuth("shift:close");
  const now = new Date();
  const todayStr = formatTanggalInputWITA(now);
  const startUtc = parseWITAToUtc(todayStr, "00:00");
  const endUtc = new Date(startUtc.getTime() + 24 * 3600_000);

  const [cashPayments, shifts] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        status: "PAID",
        paymentMethod: "CASH",
        paidAt: { gte: startUtc, lt: endUtc },
      },
      select: { totalAmount: true },
    }),
    prisma.shiftClose.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { cashier: { select: { fullName: true } } },
    }),
  ]);

  const initialShiftData = {
    expectedCashToday: cashPayments.reduce((s, t) => s + t.totalAmount, 0),
    cashTransactionCount: cashPayments.length,
    shifts: shifts.map((s) => ({
      id: s.id,
      date: s.date.toISOString(),
      expectedCash: s.expectedCash,
      actualCash: s.actualCash,
      difference: s.difference,
      notes: s.notes,
      cashier: s.cashier,
    })),
  };

  return (
    <AppShell
      user={user}
      serverTimeMs={now.getTime()}
      title="Laporan & Tutup Shift"
      subtitle="Rekap kas tunai akhir shift, okupansi meja, dan pendapatan usaha"
    >
      <LaporanClient userRole={user.role} initialShiftData={initialShiftData} />
    </AppShell>
  );
}
