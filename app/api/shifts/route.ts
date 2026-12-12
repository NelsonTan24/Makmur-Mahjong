import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { formatTanggalInputWITA, parseWITAToUtc } from "@/lib/format";
import { shiftCloseSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  const auth = await requireApiAuth("shift:close");
  if (!auth.ok) return auth.response;

  const now = new Date();
  const todayStr = formatTanggalInputWITA(now);
  const startUtc = parseWITAToUtc(todayStr, "00:00");
  const endUtc = new Date(startUtc.getTime() + 24 * 3600_000);

  const [cashPayments, shifts] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        status: "PAID",
        paymentMethod: "CASH",
        paidAt: { gte: startUtc, lt: endUtc },
      },
      select: { totalAmount: true },
    }),
    prisma.shiftClose.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { cashier: { select: { fullName: true } } },
    }),
  ]);

  const expectedCashToday = cashPayments.reduce((s, t) => s + t.totalAmount, 0);

  return NextResponse.json({
    expectedCashToday,
    cashTransactionCount: cashPayments.length,
    shifts,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth("shift:close");
  if (!auth.ok) return auth.response;

  const body: unknown = await req.json();
  const parsed = shiftCloseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data tutup shift tidak valid." },
      { status: 400 }
    );
  }

  const now = new Date();
  const todayStr = formatTanggalInputWITA(now);
  const startUtc = parseWITAToUtc(todayStr, "00:00");
  const endUtc = new Date(startUtc.getTime() + 24 * 3600_000);

  const cashPayments = await prisma.transaction.findMany({
    where: {
      status: "PAID",
      paymentMethod: "CASH",
      paidAt: { gte: startUtc, lt: endUtc },
    },
    select: { totalAmount: true },
  });

  const expectedCash = cashPayments.reduce((s, t) => s + t.totalAmount, 0);
  const difference = parsed.data.actualCash - expectedCash;

  const shift = await prisma.shiftClose.create({
    data: {
      date: now,
      cashierId: auth.user.id,
      expectedCash,
      actualCash: parsed.data.actualCash,
      difference,
      notes: parsed.data.notes ?? null,
    },
  });

  await writeAuditLog({
    userId: auth.user.id,
    action: "SHIFT_CLOSED",
    entityType: "ShiftClose",
    entityId: shift.id,
    summary: `Tutup shift kasir: Sistem Rp${expectedCash}, Fisik Rp${parsed.data.actualCash}, Selisih Rp${difference}`,
  });

  return NextResponse.json({ shift }, { status: 201 });
}
