import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import type { RoleType } from "@/lib/auth/permissions";

export const CANCEL_WINDOW_HOURS = 24;
export const CANCEL_WINDOW_MS = CANCEL_WINDOW_HOURS * 60 * 60 * 1000;

export function getHoursUntilStart(startTime: Date, now: Date = new Date()): number {
  return (startTime.getTime() - now.getTime()) / (60 * 60 * 1000);
}

export function isWithin24Hours(startTime: Date, now: Date = new Date()): boolean {
  return startTime.getTime() - now.getTime() < CANCEL_WINDOW_MS;
}

export class CancellationError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = "CANCELLATION_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * Customer submits a cancellation request for their own SCHEDULED reservation.
 * Requests within 24 hours of startTime are strictly rejected (Owner-only window).
 */
export async function requestCustomerCancellation(params: {
  reservationId: string;
  customerId: string;
  actorUserId: string;
  actorName: string;
  reason: string;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  const existing = await prisma.reservation.findUnique({
    where: { id: params.reservationId },
    include: {
      table: { select: { name: true } },
      transaction: true,
    },
  });

  if (!existing) {
    throw new CancellationError("Booking tidak ditemukan.", 404, "NOT_FOUND");
  }
  if (existing.customerId !== params.customerId) {
    throw new CancellationError(
      "Anda tidak memiliki akses untuk mengajukan pembatalan booking ini.",
      403,
      "FORBIDDEN"
    );
  }
  if (
    existing.status === "CANCELLED" ||
    existing.status === "COMPLETED" ||
    existing.status === "NO_SHOW"
  ) {
    throw new CancellationError(
      "Booking ini sudah selesai atau sudah dibatalkan.",
      400,
      "INVALID_STATUS"
    );
  }
  if (existing.status === "ACTIVE" || existing.startTime <= now) {
    throw new CancellationError(
      "Sesi sudah dimulai atau sedang berlangsung. Hubungi Owner/Kasir di lokasi.",
      400,
      "ALREADY_STARTED"
    );
  }
  if (existing.transaction?.status === "PAID") {
    throw new CancellationError(
      "Booking sudah dibayar lunas. Silakan hubungi Owner untuk penanganan pembatalan.",
      400,
      "ALREADY_PAID"
    );
  }
  if (existing.cancelRequestStatus === "PENDING") {
    throw new CancellationError(
      "Pengajuan pembatalan untuk booking ini sudah dikirim dan sedang menunggu persetujuan.",
      409,
      "REQUEST_ALREADY_PENDING"
    );
  }
  if (isWithin24Hours(existing.startTime, now)) {
    throw new CancellationError(
      "Pembatalan tidak dapat diajukan karena jadwal kurang dari 24 jam. Hanya Owner yang dapat membatalkan reservasi ini.",
      403,
      "UNDER_24H_OWNER_ONLY"
    );
  }

  const updated = await prisma.reservation.update({
    where: { id: existing.id },
    data: {
      cancelRequestStatus: "PENDING",
      cancelReason: params.reason,
      cancelRequestedAt: now,
      cancelRequestedById: params.actorUserId,
      cancelDecisionAt: null,
      cancelDecisionById: null,
      cancelDecisionNote: null,
    },
    include: {
      table: { select: { id: true, number: true, name: true } },
      transaction: true,
    },
  });

  await writeAuditLog({
    userId: params.actorUserId,
    action: "RESERVATION_CANCEL_REQUESTED",
    entityType: "Reservation",
    entityId: existing.id,
    summary: `Pelanggan ${params.actorName} mengajukan pembatalan ${existing.code} (${existing.table.name}). Alasan: ${params.reason}`,
  });

  return updated;
}

/**
 * Customer withdraws a PENDING cancellation request while reservation is still SCHEDULED.
 */
export async function withdrawCustomerCancelRequest(params: {
  reservationId: string;
  customerId: string;
  actorUserId: string;
  actorName: string;
}) {
  const existing = await prisma.reservation.findUnique({
    where: { id: params.reservationId },
    include: { table: { select: { name: true } } },
  });

  if (!existing) {
    throw new CancellationError("Booking tidak ditemukan.", 404, "NOT_FOUND");
  }
  if (existing.customerId !== params.customerId) {
    throw new CancellationError(
      "Anda tidak memiliki akses terhadap booking ini.",
      403,
      "FORBIDDEN"
    );
  }
  if (existing.cancelRequestStatus !== "PENDING" || existing.status === "CANCELLED") {
    throw new CancellationError(
      "Tidak ada pengajuan pembatalan yang dapat ditarik.",
      400,
      "NO_PENDING_REQUEST"
    );
  }

  const updated = await prisma.reservation.update({
    where: { id: existing.id },
    data: {
      cancelRequestStatus: "NONE",
      cancelReason: null,
      cancelRequestedAt: null,
      cancelRequestedById: null,
    },
  });

  await writeAuditLog({
    userId: params.actorUserId,
    action: "RESERVATION_CANCEL_REQUEST_WITHDRAWN",
    entityType: "Reservation",
    entityId: existing.id,
    summary: `Pelanggan ${params.actorName} menarik pengajuan pembatalan ${existing.code} (${existing.table.name})`,
  });

  return updated;
}

/**
 * Staff / Owner direct cancellation.
 * Bookings within 24 hours of startTime may ONLY be cancelled by OWNER.
 */
export async function directCancelReservation(params: {
  reservationId: string;
  actorUserId: string;
  actorRole: RoleType;
  reason: string;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  const existing = await prisma.reservation.findUnique({
    where: { id: params.reservationId },
    include: {
      table: { select: { name: true } },
      customer: { select: { fullName: true } },
      transaction: true,
    },
  });

  if (!existing) {
    throw new CancellationError("Reservasi tidak ditemukan.", 404, "NOT_FOUND");
  }
  if (existing.status === "CANCELLED") {
    throw new CancellationError("Reservasi sudah dibatalkan.", 400, "ALREADY_CANCELLED");
  }
  if (existing.status === "COMPLETED") {
    throw new CancellationError(
      "Reservasi yang sudah selesai tidak dapat dibatalkan.",
      400,
      "ALREADY_COMPLETED"
    );
  }
  if (existing.transaction?.status === "PAID") {
    throw new CancellationError(
      "Transaksi sudah lunas. Gunakan fitur Void oleh Owner/Manajer pada halaman Transaksi.",
      400,
      "ALREADY_PAID"
    );
  }

  const under24h = isWithin24Hours(existing.startTime, now);
  if (under24h && params.actorRole !== "OWNER") {
    throw new CancellationError(
      "Jadwal sudah kurang dari 24 jam. Pembatalan di bawah 24 jam hanya dapat dilakukan oleh Owner.",
      403,
      "UNDER_24H_OWNER_ONLY"
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.reservation.update({
      where: { id: existing.id },
      data: {
        status: "CANCELLED",
        cancelReason: params.reason,
        cancelledAt: now,
        cancelledById: params.actorUserId,
        ...(existing.cancelRequestStatus === "PENDING"
          ? {
              cancelRequestStatus: "APPROVED" as const,
              cancelDecisionAt: now,
              cancelDecisionById: params.actorUserId,
              cancelDecisionNote: under24h
                ? "Disetujui & dibatalkan langsung oleh Owner (< 24 jam)"
                : "Disetujui & dibatalkan oleh staf",
            }
          : {}),
      },
    });

    if (existing.transaction && existing.transaction.status === "UNPAID") {
      await tx.transaction.update({
        where: { id: existing.transaction.id },
        data: {
          status: "VOIDED",
          voidReason: `Reservasi dibatalkan: ${params.reason}`,
          voidedAt: now,
          voidedById: params.actorUserId,
        },
      });
    }

    return res;
  });

  await writeAuditLog({
    userId: params.actorUserId,
    action: "RESERVATION_CANCELLED",
    entityType: "Reservation",
    entityId: existing.id,
    summary: `Membatalkan ${existing.code} (${existing.table.name}, ${existing.customer.fullName})${under24h ? " [Otorisasi Owner < 24 jam]" : ""}. Alasan: ${params.reason}`,
  });

  return updated;
}

/**
 * Staff / Owner reviews a PENDING customer cancellation request (APPROVE or REJECT).
 * Approving a reservation within 24 hours of startTime is strictly restricted to OWNER.
 */
export async function reviewCancelRequest(params: {
  reservationId: string;
  actorUserId: string;
  actorRole: RoleType;
  decision: "APPROVE" | "REJECT";
  note?: string;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  const existing = await prisma.reservation.findUnique({
    where: { id: params.reservationId },
    include: {
      table: { select: { name: true } },
      customer: { select: { fullName: true } },
      transaction: true,
    },
  });

  if (!existing) {
    throw new CancellationError("Reservasi tidak ditemukan.", 404, "NOT_FOUND");
  }
  if (existing.cancelRequestStatus !== "PENDING") {
    throw new CancellationError(
      "Tidak ada pengajuan pembatalan yang menunggu persetujuan pada reservasi ini.",
      400,
      "NOT_PENDING"
    );
  }
  if (existing.status === "CANCELLED") {
    throw new CancellationError("Reservasi sudah dibatalkan.", 400, "ALREADY_CANCELLED");
  }

  if (params.decision === "REJECT") {
    const rejectNote = params.note?.trim() || "Pengajuan pembatalan ditolak oleh staf.";
    const updated = await prisma.reservation.update({
      where: { id: existing.id },
      data: {
        cancelRequestStatus: "REJECTED",
        cancelDecisionAt: now,
        cancelDecisionById: params.actorUserId,
        cancelDecisionNote: rejectNote,
      },
    });

    await writeAuditLog({
      userId: params.actorUserId,
      action: "RESERVATION_CANCEL_REJECTED",
      entityType: "Reservation",
      entityId: existing.id,
      summary: `Menolak pengajuan pembatalan ${existing.code} (${existing.customer.fullName}). Catatan: ${rejectNote}`,
    });

    return updated;
  }

  // APPROVE
  if (existing.transaction?.status === "PAID") {
    throw new CancellationError(
      "Transaksi sudah lunas. Gunakan Void oleh Owner/Manajer sebelum membatalkan.",
      400,
      "ALREADY_PAID"
    );
  }

  const under24h = isWithin24Hours(existing.startTime, now);
  if (under24h && params.actorRole !== "OWNER") {
    throw new CancellationError(
      "Jadwal sudah di bawah 24 jam. Persetujuan pembatalan di bawah 24 jam hanya dapat dilakukan oleh Owner.",
      403,
      "UNDER_24H_OWNER_ONLY"
    );
  }

  const finalReason = existing.cancelReason || "Pengajuan pembatalan pelanggan disetujui";
  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.reservation.update({
      where: { id: existing.id },
      data: {
        status: "CANCELLED",
        cancelRequestStatus: "APPROVED",
        cancelledAt: now,
        cancelledById: params.actorUserId,
        cancelDecisionAt: now,
        cancelDecisionById: params.actorUserId,
        cancelDecisionNote: params.note?.trim() || null,
      },
    });

    if (existing.transaction && existing.transaction.status === "UNPAID") {
      await tx.transaction.update({
        where: { id: existing.transaction.id },
        data: {
          status: "VOIDED",
          voidReason: `Pengajuan pembatalan disetujui: ${finalReason}`,
          voidedAt: now,
          voidedById: params.actorUserId,
        },
      });
    }

    return res;
  });

  await writeAuditLog({
    userId: params.actorUserId,
    action: "RESERVATION_CANCEL_APPROVED",
    entityType: "Reservation",
    entityId: existing.id,
    summary: `Menyetujui pengajuan pembatalan ${existing.code} (${existing.table.name}, ${existing.customer.fullName})${under24h ? " [Otorisasi Owner < 24 jam]" : ""}`,
  });

  return updated;
}
