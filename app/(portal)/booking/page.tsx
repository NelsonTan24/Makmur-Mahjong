import { prisma } from "@/lib/db/prisma";
import { requirePageAuth } from "@/lib/auth/session";
import { syncReservationStatuses } from "@/lib/db/helpers";
import { getPublicTableAvailability } from "@/lib/services/portal-service";
import {
  CustomerPortalClient,
  type PortalBookingRow,
} from "@/components/features/CustomerPortalClient";

export const dynamic = "force-dynamic";

export default async function CustomerBookingPortalPage({
  searchParams,
}: {
  searchParams: Promise<{ tableId?: string }>;
}) {
  const user = await requirePageAuth("customer_portal:read");
  const now = new Date();
  await syncReservationStatuses(now);

  const [availability, sp, customerRecord, rawBookings] = await Promise.all([
    getPublicTableAvailability(),
    searchParams,
    user.customerId
      ? prisma.customer.findUnique({
          where: { id: user.customerId },
          select: { code: true, fullName: true, phone: true, address: true },
        })
      : Promise.resolve(null),
    user.customerId
      ? prisma.reservation.findMany({
          where: { customerId: user.customerId },
          orderBy: { startTime: "desc" },
          take: 50,
          include: {
            table: { select: { id: true, number: true, name: true } },
            transaction: {
              select: {
                id: true,
                code: true,
                status: true,
                totalAmount: true,
                paymentMethod: true,
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const bookings: PortalBookingRow[] = rawBookings.map((r) => ({
    id: r.id,
    code: r.code,
    tableId: r.tableId,
    startTime: r.startTime.toISOString(),
    endTime: r.endTime.toISOString(),
    durationMinutes: r.durationMinutes,
    status: r.status as PortalBookingRow["status"],
    tariffLabel: r.tariffLabel,
    estimatedTotal: r.estimatedTotal,
    cancelReason: r.cancelReason,
    cancelRequestStatus: r.cancelRequestStatus as PortalBookingRow["cancelRequestStatus"],
    cancelRequestedAt: r.cancelRequestedAt ? r.cancelRequestedAt.toISOString() : null,
    cancelDecisionNote: r.cancelDecisionNote,
    table: r.table,
    transaction: r.transaction,
  }));

  const profile = {
    code: customerRecord?.code ?? user.code,
    fullName: customerRecord?.fullName ?? user.fullName,
    phone: customerRecord?.phone ?? "-",
    address: customerRecord?.address ?? null,
    username: user.username,
  };

  return (
    <CustomerPortalClient
      initialAvailability={availability}
      initialBookings={bookings}
      initialProfile={profile}
      preselectedTableId={sp.tableId}
    />
  );
}
