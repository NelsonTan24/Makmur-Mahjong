import { prisma } from "@/lib/db/prisma";
import { getSystemSettings, syncReservationStatuses, toTariffConfig } from "@/lib/db/helpers";
import { isHappyHourNow } from "@/lib/tarif/hitungTarif";

export interface PublicTableStatus {
  id: string;
  number: number;
  name: string;
  hourlyRate: number;
  computedStatus: "AVAILABLE" | "RENTED" | "MAINTENANCE";
  maintenanceNote: string | null;
  availableAfterIso: string | null;
}

export interface PublicAvailabilityPayload {
  serverTimeMs: number;
  happyHourActive: boolean;
  settings: {
    businessName: string;
    businessAddress: string;
    regularRate: number;
    happyHourRate: number;
    happyHourStart: string;
    happyHourEnd: string;
    weekdayOpen: string;
    weekdayClose: string;
    weekendOpen: string;
    weekendClose: string;
  };
  summary: {
    totalTables: number;
    availableCount: number;
    rentedCount: number;
    maintenanceCount: number;
  };
  tables: PublicTableStatus[];
}

/**
 * Fetches live 8-table availability strictly without any customer PII
 * for the public landing page and customer booking portal.
 */
export async function getPublicTableAvailability(): Promise<PublicAvailabilityPayload> {
  const now = new Date();
  await syncReservationStatuses(now);

  const settings = await getSystemSettings();
  const happyHourActive = isHappyHourNow(now, toTariffConfig(settings));

  const tables = await prisma.mahjongTable.findMany({
    where: { isActive: true },
    orderBy: { number: "asc" },
    include: {
      reservations: {
        where: {
          status: { in: ["ACTIVE", "SCHEDULED"] },
          startTime: { lte: now },
          endTime: { gt: now },
        },
        select: {
          endTime: true,
        },
      },
    },
  });

  const publicTables: PublicTableStatus[] = tables.map((t) => {
    const activeRes = t.reservations[0];
    const computedStatus: PublicTableStatus["computedStatus"] =
      t.status === "MAINTENANCE"
        ? "MAINTENANCE"
        : activeRes
          ? "RENTED"
          : "AVAILABLE";

    return {
      id: t.id,
      number: t.number,
      name: t.name,
      hourlyRate: t.hourlyRate,
      computedStatus,
      maintenanceNote: t.status === "MAINTENANCE" ? t.maintenanceNote : null,
      availableAfterIso: activeRes ? activeRes.endTime.toISOString() : null,
    };
  });

  return {
    serverTimeMs: now.getTime(),
    happyHourActive,
    settings: {
      businessName: settings.businessName,
      businessAddress: settings.businessAddress,
      regularRate: settings.regularRate,
      happyHourRate: settings.happyHourRate,
      happyHourStart: settings.happyHourStart,
      happyHourEnd: settings.happyHourEnd,
      weekdayOpen: settings.weekdayOpen,
      weekdayClose: settings.weekdayClose,
      weekendOpen: settings.weekendOpen,
      weekendClose: settings.weekendClose,
    },
    summary: {
      totalTables: publicTables.length,
      availableCount: publicTables.filter((t) => t.computedStatus === "AVAILABLE").length,
      rentedCount: publicTables.filter((t) => t.computedStatus === "RENTED").length,
      maintenanceCount: publicTables.filter((t) => t.computedStatus === "MAINTENANCE").length,
    },
    tables: publicTables,
  };
}
