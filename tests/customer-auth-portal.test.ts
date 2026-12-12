import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { getPublicTableAvailability } from "@/lib/services/portal-service";
import { createReservationAtomic } from "@/lib/services/reservation-service";

const createdReservationIds: string[] = [];
const createdTransactionIds: string[] = [];

afterAll(async () => {
  if (createdTransactionIds.length > 0) {
    await prisma.transaction.deleteMany({
      where: { id: { in: createdTransactionIds } },
    });
  }
  if (createdReservationIds.length > 0) {
    await prisma.reservation.deleteMany({
      where: { id: { in: createdReservationIds } },
    });
  }
  await prisma.$disconnect();
});

describe("Customer Portal & Public Availability", () => {
  it("returns 8 table statuses without leaking any customer PII", async () => {
    const payload = await getPublicTableAvailability();
    expect(payload.tables.length).toBeGreaterThanOrEqual(8);
    const jsonStr = JSON.stringify(payload);
    expect(jsonStr).not.toContain("Ibu Melani");
    expect(jsonStr).not.toContain("Pak Kevin");
    expect(jsonStr).not.toContain("0812-5400-8812");
  });

  it("prevents double booking when a customer and cashier race for the same slot", async () => {
    const customerUser = await prisma.user.findUniqueOrThrow({
      where: { username: "melani" },
    });
    const cashierUser = await prisma.user.findUniqueOrThrow({
      where: { username: "budi" },
    });
    const table1 = await prisma.mahjongTable.findUniqueOrThrow({
      where: { number: 1 },
    });

    expect(customerUser.role).toBe("CUSTOMER");
    expect(customerUser.customerId).toBeTruthy();

    const testDate = "2027-07-20";
    const [rCust, rStaff] = await Promise.allSettled([
      createReservationAtomic({
        customerId: customerUser.customerId!,
        tableId: table1.id,
        date: testDate,
        startTime: "14:00",
        durationMinutes: 120,
        actorUserId: customerUser.id,
        allowPastForTest: true,
      }),
      createReservationAtomic({
        customerId: customerUser.customerId!,
        tableId: table1.id,
        date: testDate,
        startTime: "14:30",
        durationMinutes: 120,
        actorUserId: cashierUser.id,
        allowPastForTest: true,
      }),
    ]);

    const fulfilled = [rCust, rStaff].filter((r) => r.status === "fulfilled");
    const rejected = [rCust, rStaff].filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const winner = fulfilled[0] as PromiseFulfilledResult<
      Awaited<ReturnType<typeof createReservationAtomic>>
    >;
    createdReservationIds.push(winner.value.reservation.id);
    createdTransactionIds.push(winner.value.transaction.id);
  });
});
