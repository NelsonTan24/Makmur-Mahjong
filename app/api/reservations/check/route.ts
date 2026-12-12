import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth/session";
import { BookingError, checkAvailabilityAndPrice } from "@/lib/services/reservation-service";

const checkSchema = z.object({
  tableId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  durationMinutes: z.coerce.number().int().min(30).max(720),
  excludeReservationId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth("reservation:read");
  if (!auth.ok) return auth.response;

  try {
    const body: unknown = await req.json();
    const parsed = checkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Parameter pengecekan jadwal tidak lengkap." },
        { status: 400 }
      );
    }
    const result = await checkAvailabilityAndPrice(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof BookingError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Gagal memeriksa ketersediaan meja." },
      { status: 500 }
    );
  }
}
