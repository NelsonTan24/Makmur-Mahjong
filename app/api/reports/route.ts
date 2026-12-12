import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { formatTanggalInputWITA, parseWITAToUtc } from "@/lib/format";
import { PAYMENT_METHOD_LABELS } from "@/lib/services/transaction-service";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth("report:read");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const range = searchParams.get("range") ?? "monthly"; // daily | weekly | monthly
  const now = new Date();
  const todayStr = formatTanggalInputWITA(now);

  let startUtc: Date;
  let endUtc: Date;
  if (range === "daily") {
    startUtc = parseWITAToUtc(todayStr, "00:00");
    endUtc = new Date(startUtc.getTime() + 24 * 3600_000);
  } else if (range === "weekly") {
    const startDate = new Date(now.getTime() - 6 * 24 * 3600_000);
    startUtc = parseWITAToUtc(formatTanggalInputWITA(startDate), "00:00");
    endUtc = new Date(parseWITAToUtc(todayStr, "00:00").getTime() + 24 * 3600_000);
  } else {
    const monthPrefix = todayStr.slice(0, 7);
    startUtc = parseWITAToUtc(`${monthPrefix}-01`, "00:00");
    endUtc = new Date(parseWITAToUtc(todayStr, "00:00").getTime() + 24 * 3600_000);
  }

  const [paidTransactions, tables] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        status: "PAID",
        paidAt: { gte: startUtc, lt: endUtc },
      },
      include: {
        table: { select: { id: true, name: true, number: true } },
        cashier: { select: { id: true, fullName: true } },
      },
    }),
    prisma.mahjongTable.findMany({
      where: { isActive: true },
      orderBy: { number: "asc" },
    }),
  ]);

  const totalRevenue = paidTransactions.reduce((s, t) => s + t.totalAmount, 0);
  const totalMinutes = paidTransactions.reduce((s, t) => s + t.durationMinutes, 0);

  const byTable = tables.map((tbl) => {
    const rows = paidTransactions.filter((t) => t.tableId === tbl.id);
    return {
      tableName: tbl.name,
      sessions: rows.length,
      hours: Number((rows.reduce((s, r) => s + r.durationMinutes, 0) / 60).toFixed(1)),
      revenue: rows.reduce((s, r) => s + r.totalAmount, 0),
    };
  });

  const cashierMap = new Map<string, { name: string; count: number; revenue: number }>();
  const methodMap = new Map<string, { method: string; count: number; amount: number }>();

  for (const t of paidTransactions) {
    const c = cashierMap.get(t.cashierId) ?? {
      name: t.cashier.fullName,
      count: 0,
      revenue: 0,
    };
    c.count += 1;
    c.revenue += t.totalAmount;
    cashierMap.set(t.cashierId, c);

    const mKey = t.paymentMethod ?? "CASH";
    const m = methodMap.get(mKey) ?? {
      method: PAYMENT_METHOD_LABELS[mKey] ?? mKey,
      count: 0,
      amount: 0,
    };
    m.count += 1;
    m.amount += t.totalAmount;
    methodMap.set(mKey, m);
  }

  return NextResponse.json({
    range,
    summary: {
      totalRevenue,
      transactionCount: paidTransactions.length,
      totalHours: Number((totalMinutes / 60).toFixed(1)),
    },
    byTable,
    byCashier: Array.from(cashierMap.values()),
    byMethod: Array.from(methodMap.values()),
  });
}
