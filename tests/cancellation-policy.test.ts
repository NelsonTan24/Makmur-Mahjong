import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { createReservationAtomic } from "@/lib/services/reservation-service";
import {
  CancellationError,
  directCancelReservation,
  requestCustomerCancellation,
  reviewCancelRequest,
  withdrawCustomerCancelRequest,
} from "@/lib/services/cancellation-service";
import { formatTanggalInputWITA } from "@/lib/format";

const createdReservationIds: string[] = [];
const createdTransactionIds: string[] = [];
const createdAuditSummaryMarkers: string[] = [];

afterAll(async () => {
  if (createdTransactionIds.length > 0) {
    await prisma.transaction.deleteMany({
      where: { id: { in: createdTransactionIds } },
    });
  }
  if (createdReservationIds.length > 0) {
    await prisma.auditLog.deleteMany({
      where: { entityId: { in: createdReservationIds } },
    });
    await prisma.reservation.deleteMany({
      where: { id: { in: createdReservationIds } },
    });
  }
  await prisma.$disconnect();
});

describe("Cancellation Request & 24-Hour Owner-Only Policy", () => {
  it("allows customer cancel request >= 24h, supports withdraw, and allows Cashier approval to free slot", async () => {
    const owner = await prisma.user.findUniqueOrThrow({ where: { username: "hendra" } });
    const cashier = await prisma.user.findUniqueOrThrow({ where: { username: "budi" } });
    const custUser = await prisma.user.findUniqueOrThrow({ where: { username: "melani" } });
    const otherCust = await prisma.customer.findUniqueOrThrow({ where: { code: "CUST-002" } });
    const table5 = await prisma.mahjongTable.findUniqueOrThrow({ where: { number: 5 } });

    const futureDate = "2027-09-10";
    const created = await createReservationAtomic({
      customerId: custUser.customerId!,
      tableId: table5.id,
      date: futureDate,
      startTime: "14:00",
      durationMinutes: 120,
      actorUserId: custUser.id,
      allowPastForTest: true,
    });
    createdReservationIds.push(created.reservation.id);
    createdTransactionIds.push(created.transaction.id);
    createdAuditSummaryMarkers.push(created.reservation.code);

    // IDOR attempt by another customer fails 403
    await expect(
      requestCustomerCancellation({
        reservationId: created.reservation.id,
        customerId: otherCust.id,
        actorUserId: custUser.id,
        actorName: "Other",
        reason: "Bukan milik saya",
      })
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    // Customer requests cancel >= 24h -> PENDING
    const requested = await requestCustomerCancellation({
      reservationId: created.reservation.id,
      customerId: custUser.customerId!,
      actorUserId: custUser.id,
      actorName: custUser.fullName,
      reason: "Ingin ganti hari bermain",
    });
    expect(requested.cancelRequestStatus).toBe("PENDING");

    // Slot is still reserved while PENDING -> overlapping booking fails
    await expect(
      createReservationAtomic({
        customerId: otherCust.id,
        tableId: table5.id,
        date: futureDate,
        startTime: "14:00",
        durationMinutes: 120,
        actorUserId: cashier.id,
        allowPastForTest: true,
      })
    ).rejects.toMatchObject({ status: 409 });

    // Customer withdraws request -> NONE
    const withdrawn = await withdrawCustomerCancelRequest({
      reservationId: created.reservation.id,
      customerId: custUser.customerId!,
      actorUserId: custUser.id,
      actorName: custUser.fullName,
    });
    expect(withdrawn.cancelRequestStatus).toBe("NONE");

    // Re-request, then reject once, then re-request and approve by Cashier (> 24h)
    await requestCustomerCancellation({
      reservationId: created.reservation.id,
      customerId: custUser.customerId!,
      actorUserId: custUser.id,
      actorName: custUser.fullName,
      reason: "Berhalangan hadir",
    });
    const rejected = await reviewCancelRequest({
      reservationId: created.reservation.id,
      actorUserId: cashier.id,
      actorRole: "CASHIER",
      decision: "REJECT",
      note: "Konfirmasi ulang ke kasir",
    });
    expect(rejected.cancelRequestStatus).toBe("REJECTED");
    expect(rejected.status).toBe("SCHEDULED");

    // Re-request again and approve by Cashier (> 24h)
    await requestCustomerCancellation({
      reservationId: created.reservation.id,
      customerId: custUser.customerId!,
      actorUserId: custUser.id,
      actorName: custUser.fullName,
      reason: "Jadi batal bermain",
    });
    const approved = await reviewCancelRequest({
      reservationId: created.reservation.id,
      actorUserId: cashier.id,
      actorRole: "CASHIER",
      decision: "APPROVE",
    });
    expect(approved.status).toBe("CANCELLED");
    expect(approved.cancelRequestStatus).toBe("APPROVED");

    const trx = await prisma.transaction.findUniqueOrThrow({
      where: { id: created.transaction.id },
    });
    expect(trx.status).toBe("VOIDED");

    // Slot is now free!
    const rebooked = await createReservationAtomic({
      customerId: otherCust.id,
      tableId: table5.id,
      date: futureDate,
      startTime: "14:00",
      durationMinutes: 120,
      actorUserId: owner.id,
      allowPastForTest: true,
    });
    createdReservationIds.push(rebooked.reservation.id);
    createdTransactionIds.push(rebooked.transaction.id);
    expect(rebooked.reservation.status).toBe("SCHEDULED");
  });

  it("blocks Customer, Cashier, and Manager from cancelling < 24h, while allowing Owner", async () => {
    const owner = await prisma.user.findUniqueOrThrow({ where: { username: "hendra" } });
    const cashier = await prisma.user.findUniqueOrThrow({ where: { username: "budi" } });
    const custUser = await prisma.user.findUniqueOrThrow({ where: { username: "melani" } });
    const table4 = await prisma.mahjongTable.findUniqueOrThrow({ where: { number: 4 } });

    const bookingDate = "2027-09-12";
    const created = await createReservationAtomic({
      customerId: custUser.customerId!,
      tableId: table4.id,
      date: bookingDate,
      startTime: "15:00",
      durationMinutes: 120,
      actorUserId: custUser.id,
      allowPastForTest: true,
    });
    createdReservationIds.push(created.reservation.id);
    createdTransactionIds.push(created.transaction.id);

    // Simulated "now" = 10 hours before startTime (< 24h window)
    const tenHoursBefore = new Date(created.reservation.startTime.getTime() - 10 * 3600_000);

    // Customer blocked < 24h
    await expect(
      requestCustomerCancellation({
        reservationId: created.reservation.id,
        customerId: custUser.customerId!,
        actorUserId: custUser.id,
        actorName: custUser.fullName,
        reason: "Mendadak tidak bisa",
        now: tenHoursBefore,
      })
    ).rejects.toMatchObject({ status: 403, code: "UNDER_24H_OWNER_ONLY" });

    // Cashier blocked < 24h
    await expect(
      directCancelReservation({
        reservationId: created.reservation.id,
        actorUserId: cashier.id,
        actorRole: "CASHIER",
        reason: "Kasir coba batal < 24j",
        now: tenHoursBefore,
      })
    ).rejects.toMatchObject({ status: 403, code: "UNDER_24H_OWNER_ONLY" });

    // Manager also blocked < 24h
    await expect(
      directCancelReservation({
        reservationId: created.reservation.id,
        actorUserId: cashier.id,
        actorRole: "MANAGER",
        reason: "Manajer coba batal < 24j",
        now: tenHoursBefore,
      })
    ).rejects.toBeInstanceOf(CancellationError);

    // Even if a request was submitted earlier (> 24h), Cashier cannot APPROVE once < 24h
    const thirtyHoursBefore = new Date(created.reservation.startTime.getTime() - 30 * 3600_000);
    await requestCustomerCancellation({
      reservationId: created.reservation.id,
      customerId: custUser.customerId!,
      actorUserId: custUser.id,
      actorName: custUser.fullName,
      reason: "Ajukan awal >24j",
      now: thirtyHoursBefore,
    });

    await expect(
      reviewCancelRequest({
        reservationId: created.reservation.id,
        actorUserId: cashier.id,
        actorRole: "CASHIER",
        decision: "APPROVE",
        now: tenHoursBefore,
      })
    ).rejects.toMatchObject({ status: 403, code: "UNDER_24H_OWNER_ONLY" });

    // Owner CAN approve & cancel < 24h!
    const ownerApproved = await reviewCancelRequest({
      reservationId: created.reservation.id,
      actorUserId: owner.id,
      actorRole: "OWNER",
      decision: "APPROVE",
      now: tenHoursBefore,
    });
    expect(ownerApproved.status).toBe("CANCELLED");
    expect(ownerApproved.cancelRequestStatus).toBe("APPROVED");

    // Verify Owner direct cancel < 24h works too
    const tomorrowStr = formatTanggalInputWITA(
      new Date(created.reservation.startTime.getTime() + 24 * 3600_000)
    );
    const created2 = await createReservationAtomic({
      customerId: custUser.customerId!,
      tableId: table4.id,
      date: tomorrowStr,
      startTime: "16:00",
      durationMinutes: 120,
      actorUserId: owner.id,
      allowPastForTest: true,
    });
    createdReservationIds.push(created2.reservation.id);
    createdTransactionIds.push(created2.transaction.id);

    const fiveHoursBefore = new Date(created2.reservation.startTime.getTime() - 5 * 3600_000);
    const ownerDirect = await directCancelReservation({
      reservationId: created2.reservation.id,
      actorUserId: owner.id,
      actorRole: "OWNER",
      reason: "Owner setujui pembatalan darurat",
      now: fiveHoursBefore,
    });
    expect(ownerDirect.status).toBe("CANCELLED");
  });
});
