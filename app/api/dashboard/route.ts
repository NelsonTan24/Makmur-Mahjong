import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { getSystemSettings, syncReservationStatuses, toTariffConfig } from "@/lib/db/helpers";
import { isHappyHourNow } from "@/lib/tarif/hitungTarif";
import { formatTanggalInputWITA, parseWITAToUtc } from "@/lib/format";

export async function GET() {
  const auth = await requireApiAuth("dashboard:read");
  if (!auth.ok) return auth.response;

  const now = new Date();
  await syncReservationStatuses(now);

  const settings = await getSystemSettings();
  const tariffConfig = toTariffConfig(settings);
  const happyHourActive = isHappyHourNow(now, tariffConfig);

  const tables = await prisma.mahjongTable.findMany({
    where: { isActive: true },
    orderBy: { number: "asc" },
    include: {
      reservations: {
        where: {
          status: { in: ["ACTIVE", "SCHEDULED"] },
          endTime: { gt: now },
        },
        orderBy: { startTime: "asc" },
        include: {
          customer: { select: { id: true, fullName: true, phone: true } },
          transaction: { select: { id: true, code: true, status: true, totalAmount: true } },
        },
      },
    },
  });

  // Today's income in WITA
  const todayWitaStr = formatTanggalInputWITA(now);
  const startOfDayUtc = parseWITAToUtc(todayWitaStr, "00:00");
  const endOfDayUtc = new Date(startOfDayUtc.getTime() + 24 * 60 * 60 * 1000);

  const todayPaid = await prisma.transaction.findMany({
    where: {
      status: "PAID",
      paidAt: { gte: startOfDayUtc, lt: endOfDayUtc },
    },
    select: { totalAmount: true },
  });

  const todayIncome = todayPaid.reduce((sum, t) => sum + t.totalAmount, 0);

  const formattedTables = tables.map((t) => {
    const activeRes = t.reservations.find(
      (r) =>
        r.startTime <= now &&
        r.endTime > now &&
        r.status !== "CANCELLED" &&
        r.status !== "NO_SHOW"
    );
    const nextRes = t.reservations.find(
      (r) => r.startTime > now && r.status === "SCHEDULED"
    );

    const computedStatus: "AVAILABLE" | "RESERVED" | "RENTED" | "MAINTENANCE" =
      t.status === "MAINTENANCE"
        ? "MAINTENANCE"
        : activeRes
          ? "RENTED"
          : nextRes
            ? "RESERVED"
            : "AVAILABLE";

    return {
      id: t.id,
      number: t.number,
      name: t.name,
      hourlyRate: t.hourlyRate,
      dbStatus: t.status,
      computedStatus,
      maintenanceNote: t.maintenanceNote,
      activeReservation: activeRes
        ? {
            id: activeRes.id,
            code: activeRes.code,
            customerName: activeRes.customer.fullName,
            startTime: activeRes.startTime.toISOString(),
            endTime: activeRes.endTime.toISOString(),
            durationMinutes: activeRes.durationMinutes,
            notes: activeRes.notes,
            transactionId: activeRes.transaction?.id ?? null,
            transactionCode: activeRes.transaction?.code ?? null,
            transactionStatus: activeRes.transaction?.status ?? null,
          }
        : null,
      nextReservation: nextRes
        ? {
            id: nextRes.id,
            code: nextRes.code,
            customerName: nextRes.customer.fullName,
            startTime: nextRes.startTime.toISOString(),
            endTime: nextRes.endTime.toISOString(),
            notes: nextRes.notes,
          }
        : null,
    };
  });

  const availableTables = formattedTables.filter((t) => t.computedStatus === "AVAILABLE");
  const reservedTables = formattedTables.filter((t) => t.computedStatus === "RESERVED");
  const rentedTables = formattedTables.filter((t) => t.computedStatus === "RENTED");
  const maintenanceTables = formattedTables.filter((t) => t.computedStatus === "MAINTENANCE");

  return NextResponse.json({
    serverTimeMs: now.getTime(),
    happyHourActive,
    settings: {
      regularRate: settings.regularRate,
      happyHourRate: settings.happyHourRate,
      happyHourStart: settings.happyHourStart,
      happyHourEnd: settings.happyHourEnd,
    },
    stats: {
      totalTables: formattedTables.length,
      availableCount: availableTables.length,
      availableNames: availableTables.map((t) => t.name),
      reservedCount: reservedTables.length,
      reservedNames: reservedTables.map((t) => t.name),
      rentedCount: rentedTables.length,
      rentedNames: rentedTables.map((t) => t.name),
      maintenanceCount: maintenanceTables.length,
      maintenanceNames: maintenanceTables.map(
        (t) => `${t.name}${t.maintenanceNote ? ` (${t.maintenanceNote})` : ""}`
      ),
      todayIncome,
      todayPaidCount: todayPaid.length,
    },
    tables: formattedTables,
  });
}
