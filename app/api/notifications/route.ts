import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { syncReservationStatuses } from "@/lib/db/helpers";
import { formatDurasiCountdown, formatRupiah } from "@/lib/format";

export async function GET() {
  const auth = await requireApiAuth("dashboard:read");
  if (!auth.ok) return auth.response;

  const now = new Date();
  await syncReservationStatuses(now);

  const soonThreshold = new Date(now.getTime() + 15 * 60_000);
  const endingSoon = await prisma.reservation.findMany({
    where: {
      status: "ACTIVE",
      endTime: { gt: now, lte: soonThreshold },
    },
    include: {
      table: { select: { name: true } },
      customer: { select: { fullName: true } },
    },
  });

  const overdueUnpaid = await prisma.transaction.findMany({
    where: {
      status: "UNPAID",
      reservation: {
        endTime: { lt: now },
        status: "COMPLETED",
      },
    },
    include: {
      table: { select: { name: true } },
      customer: { select: { fullName: true } },
    },
  });

  const pendingCancels = await prisma.reservation.findMany({
    where: {
      cancelRequestStatus: "PENDING",
      status: "SCHEDULED",
    },
    include: {
      table: { select: { name: true } },
      customer: { select: { fullName: true } },
    },
  });

  const notifications = [
    ...pendingCancels.map((r) => ({
      id: `cancel-req-${r.id}`,
      kind: "warning" as const,
      title: `Pengajuan Batal ${r.code} (${r.table.name})`,
      detail: `${r.customer.fullName} — Alasan: ${r.cancelReason ?? "-"}`,
      href: "/pemesanan",
    })),
    ...endingSoon.map((r) => {
      const remMin = Math.max(1, Math.ceil((r.endTime.getTime() - now.getTime()) / 60_000));
      return {
        id: `res-soon-${r.id}`,
        kind: "warning" as const,
        title: `${r.table.name} hampir selesai (${formatDurasiCountdown(remMin)})`,
        detail: `Pelanggan: ${r.customer.fullName}. Siapkan tagihan atau tawarkan perpanjangan.`,
        href: "/dashboard",
      };
    }),
    ...overdueUnpaid.map((t) => ({
      id: `trx-due-${t.id}`,
      kind: "danger" as const,
      title: `${t.code} (${t.table.name}) belum lunas`,
      detail: `${t.customer.fullName} — ${formatRupiah(t.totalAmount)}`,
      href: `/transaksi?select=${t.id}`,
    })),
  ];

  return NextResponse.json({ notifications });
}
