"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, Calculator, Printer, CheckCircle2 } from "lucide-react";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { formatJamWITA, formatRupiah, formatTanggalWITA } from "@/lib/format";
import { can, type RoleType } from "@/lib/auth/permissions";

interface ReportData {
  range: string;
  summary: {
    totalRevenue: number;
    transactionCount: number;
    totalHours: number;
  };
  byTable: Array<{
    tableName: string;
    sessions: number;
    hours: number;
    revenue: number;
  }>;
  byCashier: Array<{ name: string; count: number; revenue: number }>;
  byMethod: Array<{ method: string; count: number; amount: number }>;
}

interface ShiftData {
  expectedCashToday: number;
  cashTransactionCount: number;
  shifts: Array<{
    id: string;
    date: string;
    expectedCash: number;
    actualCash: number;
    difference: number;
    notes: string | null;
    cashier: { fullName: string };
  }>;
}

export function LaporanClient({
  userRole,
  initialShiftData,
}: {
  userRole: RoleType;
  initialShiftData: ShiftData;
}) {
  const { showToast } = useToast();
  const canReadReport = can(userRole, "report:read");

  const [range, setRange] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [report, setReport] = useState<ReportData | null>(null);
  const [shiftData, setShiftData] = useState<ShiftData>(initialShiftData);

  const [actualCash, setActualCash] = useState(
    String(initialShiftData.expectedCashToday)
  );
  const [shiftNotes, setShiftNotes] = useState("");
  const [submittingShift, setSubmittingShift] = useState(false);

  const fetchReport = useCallback(async () => {
    if (!canReadReport) return;
    const res = await fetch(`/api/reports?range=${range}`, { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as ReportData;
      setReport(json);
    }
  }, [canReadReport, range]);

  const fetchShifts = useCallback(async () => {
    const res = await fetch("/api/shifts", { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as ShiftData;
      setShiftData(json);
    }
  }, []);

  useEffect(() => {
    void fetchReport();
  }, [fetchReport]);

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingShift(true);
    try {
      const res = await fetch("/api/shifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actualCash: Number(actualCash),
          notes: shiftNotes.trim() || undefined,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal mencatat tutup shift.", "error");
        return;
      }
      showToast("Rekap Tutup Shift Kasir berhasil dicatat.", "success");
      setShiftNotes("");
      await fetchShifts();
    } finally {
      setSubmittingShift(false);
    }
  };

  const diffPreview =
    (Number(actualCash) || 0) - shiftData.expectedCashToday;

  return (
    <div className="space-y-6">
      {/* Tutup Shift Kasir Section (Accessible to Cashier, Manager, Owner) */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-5 rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)]">
          <div className="flex items-center gap-2.5">
            <Calculator className="h-5 w-5 text-brand" />
            <h2 className="text-lg font-extrabold text-ink">
              Tutup Shift / Rekap Kasir
            </h2>
          </div>
          <p className="mt-1 text-xs text-ink-secondary">
            Bandingkan penerimaan tunai di sistem hari ini dengan kas fisik di laci.
          </p>

          <form onSubmit={(e) => void handleCloseShift(e)} className="mt-5 space-y-4">
            <div className="rounded-xl border border-line-subtle bg-muted p-4 text-xs space-y-1">
              <div className="text-ink-secondary">
                Tunai Tercatat Sistem Hari Ini ({shiftData.cashTransactionCount} transaksi)
              </div>
              <div className="text-xl font-extrabold text-brand tabular-nums">
                {formatRupiah(shiftData.expectedCashToday)}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink">
                Uang Tunai Fisik di Laci (Rp) <span className="text-danger">*</span>
              </label>
              <input
                type="number"
                required
                min={0}
                step={1000}
                value={actualCash}
                onChange={(e) => setActualCash(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm font-extrabold tabular-nums"
              />
            </div>

            <div
              className={clsx(
                "flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-extrabold",
                diffPreview === 0
                  ? "border-avail-border bg-avail-bg text-avail-border"
                  : "border-maint-border bg-maint-bg text-maint-text"
              )}
            >
              <span>Selisih Kas</span>
              <span className="text-sm tabular-nums">
                {diffPreview >= 0 ? "+" : ""}
                {formatRupiah(diffPreview)}
              </span>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink">
                Catatan Shift (Opsional)
              </label>
              <input
                type="text"
                placeholder="Contoh: Shift siang selesai, uang diserahkan ke Owner"
                value={shiftNotes}
                onChange={(e) => setShiftNotes(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm"
              />
            </div>

            <Button type="submit" fullWidth loading={submittingShift}>
              <CheckCircle2 className="h-4 w-4" />
              Simpan Rekap Tutup Shift
            </Button>
          </form>
        </div>

        <div className="xl:col-span-7 rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)]">
          <h3 className="text-base font-extrabold text-ink">
            Riwayat Tutup Shift Terbaru
          </h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line-subtle bg-muted text-[11px] font-bold uppercase text-ink-secondary">
                  <th className="px-3 py-2.5">Waktu (WITA)</th>
                  <th className="px-3 py-2.5">Kasir</th>
                  <th className="px-3 py-2.5 text-right">Sistem</th>
                  <th className="px-3 py-2.5 text-right">Fisik</th>
                  <th className="px-3 py-2.5 text-right">Selisih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle">
                {shiftData.shifts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-ink-secondary">
                      Belum ada riwayat tutup shift.
                    </td>
                  </tr>
                ) : (
                  shiftData.shifts.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="font-bold text-ink">
                          {formatTanggalWITA(s.date)}
                        </div>
                        <div className="text-ink-secondary">
                          {formatJamWITA(s.date)} WITA
                        </div>
                      </td>
                      <td className="px-3 py-3 font-semibold text-ink">
                        {s.cashier.fullName}
                        {s.notes && (
                          <div className="text-[11px] text-ink-secondary">
                            {s.notes}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {formatRupiah(s.expectedCash)}
                      </td>
                      <td className="px-3 py-3 text-right font-bold tabular-nums">
                        {formatRupiah(s.actualCash)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <Badge tone={s.difference === 0 ? "green" : "amber"}>
                          {formatRupiah(s.difference)}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Owner/Manager Analytical Reports */}
      {canReadReport && report && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-brand" />
              <h2 className="text-lg font-extrabold text-ink">
                Laporan Okupansi &amp; Pendapatan
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {(
                [
                  ["daily", "Hari Ini"],
                  ["weekly", "7 Hari"],
                  ["monthly", "Bulan Ini"],
                ] as const
              ).map(([r, label]) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={clsx(
                    "min-h-[38px] rounded-xl px-3.5 text-xs font-bold",
                    range === r
                      ? "bg-brand text-surface shadow-[0_3px_0_var(--brand-primary-lip)]"
                      : "border border-line-input bg-surface text-ink-secondary"
                  )}
                >
                  {label}
                </button>
              ))}
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" />
                Cetak
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)]">
              <div className="text-xs font-semibold text-ink-secondary">
                Total Pendapatan Sewa
              </div>
              <div className="mt-1 text-2xl font-extrabold text-brand tabular-nums">
                {formatRupiah(report.summary.totalRevenue)}
              </div>
            </div>
            <div className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)]">
              <div className="text-xs font-semibold text-ink-secondary">
                Transaksi Lunas
              </div>
              <div className="mt-1 text-2xl font-extrabold text-ink tabular-nums">
                {report.summary.transactionCount} Transaksi
              </div>
            </div>
            <div className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)]">
              <div className="text-xs font-semibold text-ink-secondary">
                Total Jam Bermain
              </div>
              <div className="mt-1 text-2xl font-extrabold text-avail-border tabular-nums">
                {report.summary.totalHours} Jam
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)]">
              <h3 className="mb-3 text-sm font-extrabold text-ink">
                Okupansi &amp; Pendapatan per Meja
              </h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line-subtle bg-muted text-[11px] font-bold uppercase text-ink-secondary">
                    <th className="px-3 py-2">Meja</th>
                    <th className="px-3 py-2 text-right">Sesi</th>
                    <th className="px-3 py-2 text-right">Jam</th>
                    <th className="px-3 py-2 text-right">Pendapatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle">
                  {report.byTable.map((row) => (
                    <tr key={row.tableName}>
                      <td className="px-3 py-2.5 font-bold text-ink">
                        {row.tableName}
                      </td>
                      <td className="px-3 py-2.5 text-right">{row.sessions}</td>
                      <td className="px-3 py-2.5 text-right">{row.hours} j</td>
                      <td className="px-3 py-2.5 text-right font-bold text-brand tabular-nums">
                        {formatRupiah(row.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)]">
                <h3 className="mb-3 text-sm font-extrabold text-ink">
                  Rekap per Metode Bayar
                </h3>
                <div className="space-y-2 text-xs">
                  {report.byMethod.length === 0 ? (
                    <p className="text-ink-secondary">Belum ada data.</p>
                  ) : (
                    report.byMethod.map((m) => (
                      <div
                        key={m.method}
                        className="flex items-center justify-between rounded-xl bg-muted px-3.5 py-2.5"
                      >
                        <span className="font-bold text-ink">
                          {m.method} ({m.count}x)
                        </span>
                        <span className="font-extrabold text-brand tabular-nums">
                          {formatRupiah(m.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)]">
                <h3 className="mb-3 text-sm font-extrabold text-ink">
                  Rekap per Kasir
                </h3>
                <div className="space-y-2 text-xs">
                  {report.byCashier.length === 0 ? (
                    <p className="text-ink-secondary">Belum ada data.</p>
                  ) : (
                    report.byCashier.map((c) => (
                      <div
                        key={c.name}
                        className="flex items-center justify-between rounded-xl bg-muted px-3.5 py-2.5"
                      >
                        <span className="font-bold text-ink">
                          {c.name} ({c.count} transaksi)
                        </span>
                        <span className="font-extrabold text-brand tabular-nums">
                          {formatRupiah(c.revenue)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
