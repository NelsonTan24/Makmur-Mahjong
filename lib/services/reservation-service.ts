import { prisma } from "@/lib/db/prisma";
import { withTableLock } from "@/lib/db/booking-lock";
import { generateNextCode, getSystemSettings, toTariffConfig } from "@/lib/db/helpers";
import { hitungTarif, validateOperatingHours } from "@/lib/tarif/hitungTarif";
import { formatJamWITA, formatTanggalWITA, parseWITAToUtc } from "@/lib/format";
import { writeAuditLog } from "@/lib/audit";

export class BookingError extends Error {
  status: number;
  conflict?: {
    reservationId: string;
    reservationCode: string;
    customerName: string;
    startJam: string;
    endJam: string;
    availableTableNames: string[];
  };

  constructor(
    message: string,
    status = 400,
    conflict?: BookingError["conflict"]
  ) {
    super(message);
    this.status = status;
    this.conflict = conflict;
  }
}

export async function checkAvailabilityAndPrice(params: {
  tableId: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  excludeReservationId?: string;
}) {
  const settings = await getSystemSettings();
  const tariffConfig = toTariffConfig(settings);

  const table = await prisma.mahjongTable.findUnique({
    where: { id: params.tableId },
  });
  if (!table || !table.isActive) {
    throw new BookingError("Meja tidak ditemukan atau tidak aktif.", 404);
  }

  const startUtc = parseWITAToUtc(params.date, params.startTime);
  const endUtc = new Date(startUtc.getTime() + params.durationMinutes * 60_000);

  const opHours = validateOperatingHours(startUtc, endUtc, tariffConfig);
  const tarif = hitungTarif(startUtc, endUtc, tariffConfig, table.hourlyRate);

  if (table.status === "MAINTENANCE") {
    return {
      available: false,
      reason: `${table.name} sedang dalam perawatan (${table.maintenanceNote ?? "perbaikan"}).`,
      tarif,
      startUtc,
      endUtc,
      conflict: undefined,
      operatingHoursValid: opHours.valid,
      operatingHoursMessage: opHours.message,
      conflictingTableIds: [] as string[],
    };
  }

  // Find all overlapping reservations across ALL tables for dropdown conflict awareness
  const allOverlaps = await prisma.reservation.findMany({
    where: {
      id: params.excludeReservationId ? { not: params.excludeReservationId } : undefined,
      status: { notIn: ["CANCELLED", "NO_SHOW"] },
      startTime: { lt: endUtc },
      endTime: { gt: startUtc },
    },
    include: {
      customer: { select: { fullName: true } },
    },
  });

  const conflictingTableIds = Array.from(new Set(allOverlaps.map((r) => r.tableId)));
  const conflictOnSelected = allOverlaps.find((r) => r.tableId === params.tableId);

  if (conflictOnSelected) {
    const allActiveTables = await prisma.mahjongTable.findMany({
      where: { isActive: true, status: "AVAILABLE" },
      orderBy: { number: "asc" },
    });
    const busySet = new Set(conflictingTableIds);
    const availableTableNames = allActiveTables
      .filter((t) => !busySet.has(t.id))
      .map((t) => t.name);

    return {
      available: false,
      reason: `${table.name} sudah dipesan oleh ${conflictOnSelected.customer.fullName} pada pukul ${formatJamWITA(conflictOnSelected.startTime)} – ${formatJamWITA(conflictOnSelected.endTime)} WITA.`,
      tarif,
      startUtc,
      endUtc,
      operatingHoursValid: opHours.valid,
      operatingHoursMessage: opHours.message,
      conflictingTableIds,
      conflict: {
        reservationId: conflictOnSelected.id,
        reservationCode: conflictOnSelected.code,
        customerName: conflictOnSelected.customer.fullName,
        startJam: formatJamWITA(conflictOnSelected.startTime),
        endJam: formatJamWITA(conflictOnSelected.endTime),
        availableTableNames,
      },
    };
  }

  return {
    available: opHours.valid,
    reason: opHours.valid ? undefined : opHours.message,
    tarif,
    startUtc,
    endUtc,
    operatingHoursValid: opHours.valid,
    operatingHoursMessage: opHours.message,
    conflictingTableIds,
    conflict: undefined,
  };
}

export async function createReservationAtomic(params: {
  customerId: string;
  tableId: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  actorUserId: string;
  allowPastForTest?: boolean;
}) {
  return withTableLock(params.tableId, async () => {
    const settings = await getSystemSettings();
    const tariffConfig = toTariffConfig(settings);

    const startUtc = parseWITAToUtc(params.date, params.startTime);
    const endUtc = new Date(startUtc.getTime() + params.durationMinutes * 60_000);
    const now = new Date();

    if (!params.allowPastForTest && endUtc <= now) {
      throw new BookingError("Waktu pemesanan tidak boleh di masa lalu.", 400);
    }

    const opHours = validateOperatingHours(startUtc, endUtc, tariffConfig);
    if (!opHours.valid) {
      throw new BookingError(opHours.message ?? "Di luar jam operasional.", 400);
    }

    const customer = await prisma.customer.findUnique({
      where: { id: params.customerId },
    });
    if (!customer || customer.isDeleted) {
      throw new BookingError("Pelanggan tidak ditemukan.", 404);
    }

    const result = await prisma.$transaction(async (tx) => {
      const table = await tx.mahjongTable.findUnique({
        where: { id: params.tableId },
      });
      if (!table || !table.isActive) {
        throw new BookingError("Meja tidak ditemukan.", 404);
      }
      if (table.status === "MAINTENANCE") {
        throw new BookingError(
          `${table.name} sedang dalam status Perawatan dan tidak dapat dipesan.`,
          409
        );
      }

      const overlap = await tx.reservation.findFirst({
        where: {
          tableId: params.tableId,
          status: { notIn: ["CANCELLED", "NO_SHOW"] },
          startTime: { lt: endUtc },
          endTime: { gt: startUtc },
        },
        include: { customer: { select: { fullName: true } } },
      });

      if (overlap) {
        throw new BookingError(
          `Jadwal bentrok! ${table.name} sudah dipesan oleh ${overlap.customer.fullName} pada ${formatJamWITA(overlap.startTime)}–${formatJamWITA(overlap.endTime)} WITA.`,
          409,
          {
            reservationId: overlap.id,
            reservationCode: overlap.code,
            customerName: overlap.customer.fullName,
            startJam: formatJamWITA(overlap.startTime),
            endJam: formatJamWITA(overlap.endTime),
            availableTableNames: [],
          }
        );
      }

      const tarif = hitungTarif(startUtc, endUtc, tariffConfig, table.hourlyRate);
      const resCode = await generateNextCode("reservation", tx);
      const trxCode = await generateNextCode("transaction", tx);

      const initialStatus =
        startUtc <= now && endUtc > now ? "ACTIVE" : "SCHEDULED";

      const reservation = await tx.reservation.create({
        data: {
          code: resCode,
          tableId: table.id,
          customerId: customer.id,
          createdById: params.actorUserId,
          startTime: startUtc,
          endTime: endUtc,
          durationMinutes: params.durationMinutes,
          status: initialStatus,
          tariffLabel: tarif.tariffLabel,
          happyHourMinutes: tarif.happyHourMinutes,
          regularMinutes: tarif.regularMinutes,
          happyHourRate: tarif.happyHourRate,
          regularRate: tarif.regularRate,
          estimatedTotal: tarif.totalAmount,
        },
        include: {
          table: true,
          customer: true,
        },
      });

      const hoursText = Number.isInteger(params.durationMinutes / 60)
        ? `${params.durationMinutes / 60} Jam`
        : `${(params.durationMinutes / 60).toFixed(1).replace(".", ",")} Jam`;
      const shortTag =
        tarif.tariffLabel === "Happy Hour"
          ? "HH"
          : tarif.tariffLabel === "Reguler"
            ? "Reg"
            : "Campuran";

      const transaction = await tx.transaction.create({
        data: {
          code: trxCode,
          reservationId: reservation.id,
          tableId: table.id,
          customerId: customer.id,
          cashierId: params.actorUserId,
          durationMinutes: params.durationMinutes,
          tariffLabel: `${hoursText} (${shortTag})`,
          tariffDetail: tarif.badgeText,
          subtotal: tarif.totalAmount,
          totalAmount: tarif.totalAmount,
          status: "UNPAID",
        },
      });

      return { reservation, transaction };
    }, { timeout: 15000 });

    await writeAuditLog({
      userId: params.actorUserId,
      action: "RESERVATION_CREATED",
      entityType: "Reservation",
      entityId: result.reservation.id,
      summary: `Membuat ${result.reservation.code} (${result.reservation.table.name}, ${customer.fullName}, ${formatTanggalWITA(startUtc)} ${formatJamWITA(startUtc)}–${formatJamWITA(endUtc)} WITA)`,
    });

    return result;
  });
}
