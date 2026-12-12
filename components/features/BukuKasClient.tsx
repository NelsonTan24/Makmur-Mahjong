"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Download,
  Plus,
  Search,
  Wallet,
  Check,
  X,
  Edit2,
} from "lucide-react";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import {
  formatJamWITA,
  formatRupiah,
  formatSignedRupiah,
  formatTanggalWITA,
} from "@/lib/format";

export interface CashEntryRow {
  id: string;
  date: string;
  type: "DEBIT" | "KREDIT";
  category: string;
  description: string;
  amount: number;
  runningBalance: number;
  isSystem: boolean;
  notes: string | null;
  recordedBy: { id: string; fullName: string };
}

export interface CashbookPayload {
  periodLabel: string;
  summary: {
    totalDebit: number;
    totalKredit: number;
    netBalance: number;
    entryCount: number;
  };
  categories: string[];
  dailyChart: Array<{ day: string; debit: number; kredit: number }>;
  entries: CashEntryRow[];
}

const DEBIT_CATEGORIES = [
  "Penjualan Minuman / Snack",
  "Turnamen / Event",
  "Setoran Modal",
  "Pendapatan Lain-lain",
];

const KREDIT_CATEGORIES = [
  "Listrik & Air",
  "Konsumsi & Operasional",
  "Perawatan Aset Meja",
  "Gaji & Honor Karyawan",
  "Utilitas Bulanan",
  "Pengeluaran Lain-lain",
];

export function BukuKasClient({
  initialData,
  initialMonth,
  todayStr,
}: {
  initialData: CashbookPayload;
  initialMonth: string;
  todayStr: string;
}) {
  const { showToast } = useToast();
  const [data, setData] = useState<CashbookPayload>(initialData);
  const [month, setMonth] = useState(initialMonth);
  const [typeFilter, setTypeFilter] = useState<"ALL" | "DEBIT" | "KREDIT">("ALL");
  const [search, setSearch] = useState("");

  // Modal 06: Pemasukan Lain (Debit)
  const [debitOpen, setDebitOpen] = useState(false);
  const [debitDate, setDebitDate] = useState(todayStr);
  const [debitCategory, setDebitCategory] = useState(DEBIT_CATEGORIES[0]!);
  const [debitAmount, setDebitAmount] = useState("");
  const [debitDesc, setDebitDesc] = useState("");
  const [debitSubmitting, setDebitSubmitting] = useState(false);

  // Modal 07: Pengeluaran Operasional (Kredit)
  const [kreditOpen, setKreditOpen] = useState(false);
  const [kreditDate, setKreditDate] = useState(todayStr);
  const [kreditCategory, setKreditCategory] = useState(KREDIT_CATEGORIES[0]!);
  const [kreditAmount, setKreditAmount] = useState("");
  const [kreditDesc, setKreditDesc] = useState("");
  const [kreditSubmitting, setKreditSubmitting] = useState(false);

  // Correction modal for manual entries
  const [editEntry, setEditEntry] = useState<CashEntryRow | null>(null);
  const [editDesc, setEditDesc] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editReason, setEditReason] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);

  const fetchCashbook = useCallback(async () => {
    const params = new URLSearchParams({
      month,
      type: typeFilter,
      q: search,
    });
    const res = await fetch(`/api/cashbook?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const json = (await res.json()) as CashbookPayload;
      setData(json);
    }
  }, [month, typeFilter, search]);

  useEffect(() => {
    void fetchCashbook();
  }, [fetchCashbook]);

  const handleCreateEntry = async (
    e: React.FormEvent,
    kind: "DEBIT" | "KREDIT"
  ) => {
    e.preventDefault();
    const isDebit = kind === "DEBIT";
    if (isDebit) setDebitSubmitting(true);
    else setKreditSubmitting(true);

    try {
      const res = await fetch("/api/cashbook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: isDebit ? debitDate : kreditDate,
          type: kind,
          category: isDebit ? debitCategory : kreditCategory,
          amount: Number(isDebit ? debitAmount : kreditAmount),
          description: isDebit ? debitDesc : kreditDesc,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal mencatat transaksi kas.", "error");
        return;
      }
      showToast(
        isDebit
          ? "Pemasukan lain (Debit) berhasil dicatat."
          : "Pengeluaran operasional (Kredit) berhasil dicatat.",
        "success"
      );
      if (isDebit) {
        setDebitOpen(false);
        setDebitAmount("");
        setDebitDesc("");
      } else {
        setKreditOpen(false);
        setKreditAmount("");
        setKreditDesc("");
      }
      await fetchCashbook();
    } finally {
      if (isDebit) setDebitSubmitting(false);
      else setKreditSubmitting(false);
    }
  };

  const handleCorrectEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editEntry) return;
    setEditSubmitting(true);
    try {
      const res = await fetch(`/api/cashbook/${editEntry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: editEntry.category,
          description: editDesc,
          amount: Number(editAmount),
          reason: editReason,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal mengoreksi entri kas.", "error");
        return;
      }
      showToast("Entri kas manual berhasil dikoreksi.", "success");
      setEditEntry(null);
      await fetchCashbook();
    } finally {
      setEditSubmitting(false);
    }
  };

  const maxDaily = Math.max(
    1,
    ...data.dailyChart.map((d) => Math.max(d.debit, d.kredit))
  );

  return (
    <div className="space-y-6">
      {/* 3 Summary Cards matching Frame 05 */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-line-subtle border-l-4 border-l-avail-border bg-surface p-5 shadow-[var(--shadow-raised)]">
          <div className="text-xs font-semibold text-ink-secondary">
            Total Pemasukan (Debit)
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-avail-border tabular-nums sm:text-3xl">
            + {formatRupiah(data.summary.totalDebit)}
          </div>
          <div className="mt-1 text-xs text-ink-muted">
            Periode: {data.periodLabel} ({data.summary.entryCount} entri)
          </div>
        </div>

        <div className="rounded-2xl border border-line-subtle border-l-4 border-l-danger bg-surface p-5 shadow-[var(--shadow-raised)]">
          <div className="text-xs font-semibold text-ink-secondary">
            Total Pengeluaran (Kredit)
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-danger tabular-nums sm:text-3xl">
            - {formatRupiah(data.summary.totalKredit)}
          </div>
          <div className="mt-1 text-xs text-ink-muted">
            Listrik, minuman, perawatan meja
          </div>
        </div>

        <div className="rounded-2xl border border-line-subtle border-l-4 border-l-brand bg-surface p-5 shadow-[var(--shadow-raised)]">
          <div className="text-xs font-semibold text-ink-secondary">
            Saldo Bersih Kas (Net)
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-brand tabular-nums sm:text-3xl">
            {formatRupiah(data.summary.netBalance)}
          </div>
          <div className="mt-1 text-xs text-ink-muted">
            Debit dikurangi Kredit periode berjalan
          </div>
        </div>
      </section>

      {/* Compact Daily Flow Visualization */}
      {data.dailyChart.length > 0 && (
        <div className="rounded-2xl border border-line-subtle bg-surface p-4 shadow-[var(--shadow-flat)]">
          <div className="mb-3 flex items-center justify-between text-xs">
            <span className="font-bold text-ink">
              Ringkasan Arus Kas Harian ({data.periodLabel})
            </span>
            <div className="flex items-center gap-4 text-[11px] font-semibold text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-avail-border" /> Debit
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-danger" /> Kredit
              </span>
            </div>
          </div>
          <div className="flex items-end gap-3 overflow-x-auto pb-1">
            {data.dailyChart.map((d) => {
              const dh = Math.max(4, Math.round((d.debit / maxDaily) * 56));
              const kh = Math.max(4, Math.round((d.kredit / maxDaily) * 56));
              return (
                <div
                  key={d.day}
                  className="flex min-w-[54px] flex-col items-center gap-1"
                  title={`${d.day}: Debit ${formatRupiah(d.debit)}, Kredit ${formatRupiah(d.kredit)}`}
                >
                  <div className="flex h-14 items-end gap-1">
                    <div
                      style={{ height: `${dh}px` }}
                      className="w-3 rounded-t bg-avail-border"
                    />
                    <div
                      style={{ height: `${kh}px` }}
                      className="w-3 rounded-t bg-danger"
                    />
                  </div>
                  <span className="text-[10px] font-semibold text-ink-muted">
                    {d.day.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter & Action Toolbar matching Frame 05 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            aria-label="Pilih bulan buku kas"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="min-h-[42px] rounded-xl bg-brand px-3.5 text-xs font-bold text-surface shadow-[0_3px_0_var(--brand-primary-lip)] focus:outline-none"
          />

          {(
            [
              ["ALL", "Semua Jenis"],
              ["DEBIT", "Hanya Debit"],
              ["KREDIT", "Hanya Kredit"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTypeFilter(key)}
              className={clsx(
                "min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-bold transition-all",
                typeFilter === key
                  ? "border-2 border-brand bg-avail-bg text-brand"
                  : "border border-line-input bg-surface text-ink-secondary hover:bg-muted"
              )}
            >
              {label}
            </button>
          ))}

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              placeholder="Cari keterangan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-h-[40px] w-44 rounded-xl border border-line-input bg-surface pl-8 pr-3 text-xs text-ink"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline-green"
            size="sm"
            className="min-h-[40px]"
            onClick={() => {
              setDebitDate(todayStr);
              setDebitOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Pemasukan Lain (Debit)
          </Button>
          <Button
            variant="danger"
            size="sm"
            className="min-h-[40px]"
            onClick={() => {
              setKreditDate(todayStr);
              setKreditOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Catat Pengeluaran (Kredit)
          </Button>
          <a
            href={`/api/cashbook/export?month=${encodeURIComponent(month)}`}
            className="tile-btn tile-btn-outline inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line-input px-3.5 text-xs font-bold text-ink hover:bg-muted"
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor CSV
          </a>
        </div>
      </div>

      {/* Cashbook Ledger Table */}
      <div className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)]">
        {data.entries.length === 0 ? (
          <EmptyState
            icon={<Wallet className="h-6 w-6" />}
            title="Belum ada catatan buku kas pada periode ini"
            description="Transaksi lunas akan otomatis masuk sebagai Debit, atau catat pemasukan/pengeluaran manual di atas."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line-subtle bg-muted text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                  <th className="px-3 py-3">Tanggal &amp; Jam (WITA)</th>
                  <th className="px-3 py-3">Keterangan / Kategori</th>
                  <th className="px-3 py-3">Pencatat</th>
                  <th className="px-3 py-3 text-right">Debit (Masuk)</th>
                  <th className="px-3 py-3 text-right">Kredit (Keluar)</th>
                  <th className="px-3 py-3 text-right">Saldo Berjalan</th>
                  <th className="px-3 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle">
                {data.entries.map((e) => (
                  <tr key={e.id} className="hover:bg-muted/50">
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <div className="font-bold text-ink">
                        {formatTanggalWITA(e.date)}
                      </div>
                      <div className="mt-0.5 text-ink-secondary">
                        {formatJamWITA(e.date)} WITA
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="font-bold text-ink">{e.description}</div>
                      <div className="mt-0.5 text-ink-secondary">
                        Kategori: {e.category}
                        {e.notes && ` • ${e.notes}`}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 font-medium text-ink">
                      {e.recordedBy.fullName}
                    </td>
                    <td className="px-3 py-3.5 text-right font-extrabold text-avail-border tabular-nums whitespace-nowrap">
                      {e.type === "DEBIT"
                        ? formatSignedRupiah(e.amount, "DEBIT")
                        : "—"}
                    </td>
                    <td className="px-3 py-3.5 text-right font-extrabold text-danger tabular-nums whitespace-nowrap">
                      {e.type === "KREDIT"
                        ? formatSignedRupiah(e.amount, "KREDIT")
                        : "—"}
                    </td>
                    <td className="px-3 py-3.5 text-right font-extrabold text-ink tabular-nums whitespace-nowrap">
                      {formatRupiah(e.runningBalance)}
                    </td>
                    <td className="px-3 py-3.5 text-right">
                      {!e.isSystem ? (
                        <button
                          type="button"
                          title="Koreksi entri manual"
                          onClick={() => {
                            setEditEntry(e);
                            setEditDesc(e.description);
                            setEditAmount(String(e.amount));
                            setEditReason("");
                          }}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-line-input px-2 text-[11px] font-semibold text-ink-secondary hover:bg-muted"
                        >
                          <Edit2 className="h-3 w-3" />
                          Koreksi
                        </button>
                      ) : (
                        <span className="text-[11px] font-medium text-ink-muted">
                          Otomatis
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal 06: Catat Pemasukan Lain (Debit) */}
      <Modal
        open={debitOpen}
        onClose={() => setDebitOpen(false)}
        title="Catat Pemasukan Lain (Debit)"
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => void handleCreateEntry(e, "DEBIT")}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Tanggal Pemasukan <span className="text-danger">*</span>
            </label>
            <input
              type="date"
              required
              value={debitDate}
              onChange={(e) => setDebitDate(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Kategori <span className="text-danger">*</span>
            </label>
            <select
              value={debitCategory}
              onChange={(e) => setDebitCategory(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink"
            >
              {DEBIT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Nominal Pemasukan (Rp) <span className="text-danger">*</span>
            </label>
            <input
              type="number"
              required
              min={1000}
              step={1000}
              placeholder="Contoh: 100000"
              value={debitAmount}
              onChange={(e) => setDebitAmount(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Keterangan <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              minLength={3}
              placeholder="Contoh: Penjualan minuman dingin hari ini"
              value={debitDesc}
              onChange={(e) => setDebitDesc(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink"
            />
          </div>
          <div className="flex items-center justify-between pt-2">
            <Button variant="outline" onClick={() => setDebitOpen(false)}>
              <X className="h-3.5 w-3.5" />
              Batal
            </Button>
            <Button type="submit" loading={debitSubmitting}>
              <Check className="h-3.5 w-3.5" />
              Simpan Pemasukan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal 07: Catat Pengeluaran Operasional (Kredit) */}
      <Modal
        open={kreditOpen}
        onClose={() => setKreditOpen(false)}
        title="Catat Pengeluaran Operasional (Kredit)"
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => void handleCreateEntry(e, "KREDIT")}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Tanggal Pengeluaran <span className="text-danger">*</span>
            </label>
            <input
              type="date"
              required
              value={kreditDate}
              onChange={(e) => setKreditDate(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Kategori <span className="text-danger">*</span>
            </label>
            <select
              value={kreditCategory}
              onChange={(e) => setKreditCategory(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink"
            >
              {KREDIT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Nominal Pengeluaran (Rp) <span className="text-danger">*</span>
            </label>
            <input
              type="number"
              required
              min={1000}
              step={1000}
              placeholder="Contoh: 50000"
              value={kreditAmount}
              onChange={(e) => setKreditAmount(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Keterangan <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              minLength={3}
              placeholder="Contoh: Beli air galon & tisu meja"
              value={kreditDesc}
              onChange={(e) => setKreditDesc(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink"
            />
          </div>
          <div className="flex items-center justify-between pt-2">
            <Button variant="outline" onClick={() => setKreditOpen(false)}>
              <X className="h-3.5 w-3.5" />
              Batal
            </Button>
            <Button type="submit" variant="danger" loading={kreditSubmitting}>
              <Check className="h-3.5 w-3.5" />
              Simpan Pengeluaran
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Koreksi Entri Manual */}
      <Modal
        open={editEntry !== null}
        onClose={() => setEditEntry(null)}
        title="Koreksi Entri Manual"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleCorrectEntry(e)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Keterangan Baru <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Nominal Baru (Rp) <span className="text-danger">*</span>
            </label>
            <input
              type="number"
              required
              min={1000}
              value={editAmount}
              onChange={(e) => setEditAmount(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Alasan Koreksi <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              minLength={3}
              placeholder="Contoh: Koreksi nominal nota belanja"
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditEntry(null)}>
              Batal
            </Button>
            <Button type="submit" loading={editSubmitting}>
              Simpan Koreksi
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
