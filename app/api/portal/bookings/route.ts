import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { syncReservationStatuses } from "@/lib/db/helpers";
import { customerBookingSchema } from "@/lib/validators/schemas";
import { BookingError, createReservationAtomic } from "@/lib/services/reservation-service";

export async function GET() {
  const auth = await requireApiAuth("customer_portal:read");
  if (!auth.ok) return auth.response;

  if (!auth.user.customerId) {
    return NextResponse.json({
      serverTimeMs: Date.now(),
      bookings: [],
    });
  }

  const now = new Date();
  await syncReservationStatuses(now);

  const bookings = await prisma.reservation.findMany({
    where: {
      customerId: auth.user.customerId,
    },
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
          paidAt: true,
        },
      },
    },
  });

  return NextResponse.json({
    serverTimeMs: now.getTime(),
    bookings,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth("customer_portal:book");
  if (!auth.ok) return auth.response;

  if (!auth.user.customerId) {
    return NextResponse.json(
      { error: "Profil pelanggan tidak ditemukan pada akun ini." },
      { status: 400 }
    );
  }

  try {
    const body: unknown = await req.json();
    const parsed = customerBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data booking tidak valid." },
        { status: 400 }
      );
    }

    const result = await createReservationAtomic({
      customerId: auth.user.customerId,
      tableId: parsed.data.tableId,
      date: parsed.data.date,
      startTime: parsed.data.startTime,
      durationMinutes: parsed.data.durationMinutes,
      actorUserId: auth.user.id,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof BookingError) {
      // Never expose other customers' names on conflict to a customer user
      const safeMsg = err.conflict
        ? `Jadwal bentrok pada pukul ${err.conflict.startJam}–${err.conflict.endJam} WITA. Silakan pilih meja atau jam lain.`
        : err.message;
      return NextResponse.json({ error: safeMsg }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Gagal menyimpan booking meja." },
      { status: 500 }
    );
  }
}
