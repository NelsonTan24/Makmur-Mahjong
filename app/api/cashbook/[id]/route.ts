import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";

const correctSchema = z.object({
  category: z.string().trim().min(2),
  description: z.string().trim().min(3),
  amount: z.coerce.number().int().min(1000),
  reason: z.string().trim().min(3, "Alasan koreksi wajib diisi."),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("cashbook:write");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const existing = await prisma.cashEntry.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Entri kas tidak ditemukan." }, { status: 404 });
  }
  if (existing.isSystem || existing.transactionId) {
    return NextResponse.json(
      { error: "Entri otomatis dari transaksi tidak dapat diubah dari Buku Kas." },
      { status: 403 }
    );
  }

  const body: unknown = await req.json();
  const parsed = correctSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data koreksi tidak valid." },
      { status: 400 }
    );
  }

  const updated = await prisma.cashEntry.update({
    where: { id },
    data: {
      category: parsed.data.category,
      description: parsed.data.description,
      amount: parsed.data.amount,
      notes: `Dikoreksi: ${parsed.data.reason}`,
    },
  });

  await writeAuditLog({
    userId: auth.user.id,
    action: "CASH_ENTRY_CORRECTED",
    entityType: "CashEntry",
    entityId: updated.id,
    summary: `Koreksi entri kas (${existing.description} -> ${updated.description}, Rp${updated.amount}). Alasan: ${parsed.data.reason}`,
  });

  return NextResponse.json({ entry: updated });
}
