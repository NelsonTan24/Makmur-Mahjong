import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { cancelReservationSchema } from "@/lib/validators/schemas";
import {
  CancellationError,
  requestCustomerCancellation,
  withdrawCustomerCancelRequest,
} from "@/lib/services/cancellation-service";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("customer_portal:book");
  if (!auth.ok) return auth.response;

  if (!auth.user.customerId) {
    return NextResponse.json(
      { error: "Profil pelanggan tidak ditemukan pada akun ini." },
      { status: 400 }
    );
  }

  try {
    const { id } = await context.params;
    const body: unknown = await req.json();
    const parsed = cancelReservationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Alasan pembatalan wajib diisi." },
        { status: 400 }
      );
    }

    const reservation = await requestCustomerCancellation({
      reservationId: id,
      customerId: auth.user.customerId,
      actorUserId: auth.user.id,
      actorName: auth.user.fullName,
      reason: parsed.data.reason,
    });

    return NextResponse.json({ reservation });
  } catch (err) {
    if (err instanceof CancellationError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "Gagal mengajukan pembatalan booking." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("customer_portal:book");
  if (!auth.ok) return auth.response;

  if (!auth.user.customerId) {
    return NextResponse.json(
      { error: "Profil pelanggan tidak ditemukan pada akun ini." },
      { status: 400 }
    );
  }

  try {
    const { id } = await context.params;
    const reservation = await withdrawCustomerCancelRequest({
      reservationId: id,
      customerId: auth.user.customerId,
      actorUserId: auth.user.id,
      actorName: auth.user.fullName,
    });
    return NextResponse.json({ reservation });
  } catch (err) {
    if (err instanceof CancellationError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "Gagal menarik pengajuan pembatalan." },
      { status: 500 }
    );
  }
}
