import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth/session";
import { getPublicTableAvailability } from "@/lib/services/portal-service";
import { BookingError, checkAvailabilityAndPrice } from "@/lib/services/reservation-service";

const portalCheckSchema = z.object({
  tableId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  durationMinutes: z.coerce.number().int().min(60).max(480),
});

export async function GET() {
  const payload = await getPublicTableAvailability();
  return NextResponse.json(payload);
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth("customer_portal:book");
  if (!auth.ok) return auth.response;

  try {
    const body: unknown = await req.json();
    const parsed = portalCheckSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Parameter pengecekan jadwal tidak lengkap." },
        { status: 400 }
      );
    }

    const result = await checkAvailabilityAndPrice(parsed.data);

    // Strip any other customer's PII from conflict responses
    const safeReason = result.conflict
      ? `Meja sudah dipesan pada pukul ${result.conflict.startJam} – ${result.conflict.endJam} WITA.`
      : result.reason;

    return NextResponse.json({
      available: result.available,
      reason: safeReason,
      operatingHoursValid: result.operatingHoursValid,
      operatingHoursMessage: result.operatingHoursMessage,
      conflictingTableIds: result.conflictingTableIds,
      availableTableNames: result.conflict?.availableTableNames ?? [],
      tarif: result.tarif,
    });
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
