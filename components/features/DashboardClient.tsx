"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Star,
  Plus,
  Wrench,
  Clock,
  SlidersHorizontal,
  AlertTriangle,
  CheckCircle2,
  CalendarPlus,
} from "lucide-react";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { Skeleton, EmptyState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import {
  formatDurasi,
  formatDurasiCountdown,
  formatJamWITA,
  formatRupiah,
  formatTanggalInputWITA,
} from "@/lib/format";
import { can, type RoleType } from "@/lib/auth/permissions";

export interface DashboardTableItem {
  id: string;
  number: number;
  name: string;
  hourlyRate: number;
  dbStatus: "AVAILABLE" | "MAINTENANCE";
  computedStatus: "AVAILABLE" | "RENTED" | "MAINTENANCE";
  maintenanceNote: string | null;
  activeReservation: {
    id: string;
    code: string;
    customerName: string;
    startTime: string;
    endTime: string;
    durationMinutes: number;
    transactionId: string | null;
    transactionCode: string | null;
    transactionStatus: string | null;
  } | null;
  nextReservation: {
    id: string;
    code: string;
    customerName: string;
    startTime: string;
    endTime: string;
  } | null;
}

export interface DashboardPayload {
  serverTimeMs: number;
  happyHourActive: boolean;
  settings: {
    regularRate: number;
    happyHourRate: number;
    happyHourStart: string;
    happyHourEnd: string;
  };
  stats: {
    totalTables: number;
    availableCount: number;
    rentedCount: number;
    rentedNames: string[];
    maintenanceCount: number;
    maintenanceNames: string[];
    todayIncome: number;
    todayPaidCount: number;
  };
  tables: DashboardTableItem[];
}

type FilterMode = "ALL" | "AVAILABLE" | "RENTED" | "MAINTENANCE";

export function DashboardClient({
  initialData,
  userRole,
}: {
  initialData: DashboardPayload;
  userRole: RoleType;
}) {
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardPayload>(initialData);
  const [filter, setFilter] = useState<FilterMode>("ALL");
  const [nowMs, setNowMs] = useState<number>(initialData.serverTimeMs);
  const [loadingRefresh, setLoadingRefresh] = useState(false);

  // Maintenance Modal
  const [maintTarget, setMaintTarget] = useState<DashboardTableItem | null>(null);
  const [maintNote, setMaintNote] = useState("");
  const [maintSubmitting, setMaintSubmitting] = useState(false);

  // Extend Modal
  const [extendTarget, setExtendTarget] = useState<DashboardTableItem | null>(null);
  const [extendMinutes, setExtendMinutes] = useState(60);
  const [extendSubmitting, setExtendSubmitting] = useState(false);

  // Manage Tables Modal (Owner)
  const [manageOpen, setManageOpen] = useState(false);
  const [newTableName, setNewTableName] = useState("");
  const [newTableRate, setNewTableRate] = useState("50000");
  const [manageSubmitting, setManageSubmitting] = useState(false);

  const canManageTables = can(userRole, "table:manage");
  const canBook = can(userRole, "reservation:write");
  const canPay = can(userRole, "transaction:pay");
  const canChangeTableStatus = can(userRole, "table:status");

  const refreshData = useCallback(async () => {
    try {
      setLoadingRefresh(true);
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as DashboardPayload;
        setData(json);
        setNowMs(json.serverTimeMs);
      }
    } finally {
      setLoadingRefresh(false);
    }
  }, []);

  // Poll every 15s + local 1s countdown tick
  useEffect(() => {
    const poll = setInterval(() => {
      void refreshData();
    }, 15_000);
    const tick = setInterval(() => {
      setNowMs((prev) => prev + 1000);
    }, 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refreshData]);

  const handleSetMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maintTarget) return;
    setMaintSubmitting(true);
    try {
      const res = await fetch(`/api/tables/${maintTarget.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "MAINTENANCE", maintenanceNote: maintNote }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal mengubah status meja.", "error");
        return;
      }
      showToast(`${maintTarget.name} ditandai Perawatan.`, "success");
      setMaintTarget(null);
      setMaintNote("");
      await refreshData();
    } finally {
      setMaintSubmitting(false);
    }
  };

  const handleSetAvailable = async (table: DashboardTableItem) => {
    const res = await fetch(`/api/tables/${table.id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "AVAILABLE" }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      showToast(json.error ?? "Gagal mengaktifkan meja.", "error");
      return;
    }
    showToast(`${table.name} kini Tersedia kembali.`, "success");
    await refreshData();
  };

  const handleExtendSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extendTarget?.activeReservation) return;
    setExtendSubmitting(true);
    try {
      const r = extendTarget.activeReservation;
      const startDateObj = new Date(r.startTime);
      const dateStr = formatTanggalInputWITA(startDateObj);
      const startJam = formatJamWITA(startDateObj);
      const nextDuration = r.durationMinutes + extendMinutes;

      const res = await fetch(`/api/reservations/${r.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableId: extendTarget.id,
          date: dateStr,
          startTime: startJam,
          durationMinutes: nextDuration,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal memperpanjang sesi.", "error");
        return;
      }
      showToast(
        `${extendTarget.name} diperpanjang +${extendMinutes} menit.`,
        "success"
      );
      setExtendTarget(null);
      await refreshData();
    } finally {
      setExtendSubmitting(false);
    }
  };

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    setManageSubmitting(true);
    try {
      const res = await fetch("/api/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newTableName,
          hourlyRate: Number(newTableRate),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal menambah meja.", "error");
        return;
      }
      showToast(`${newTableName} berhasil ditambahkan.`, "success");
      setNewTableName("");
      setManageOpen(false);
      await refreshData();
    } finally {
      setManageSubmitting(false);
    }
  };

  const filteredTables = data.tables.filter((t) =>
    filter === "ALL" ? true : t.computedStatus === filter
  );

  return (
    <div className="space-y-6">
      {/* Auto Happy Hour Banner (Frame 02) */}
      {data.happyHourActive && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-cream-border/70 bg-cream px-5 py-3.5 shadow-[var(--shadow-raised)]">
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-surface">
              <Star className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-wide text-brand">
                PROMO HAPPY HOUR SEDANG AKTIF
              </div>
              <p className="text-xs font-medium text-ink-secondary">
                Berlaku Senin–Jumat pukul {data.settings.happyHourStart.replace(":", ".")} –{" "}
                {data.settings.happyHourEnd.replace(":", ".")} WITA. Sistem otomatis menerapkan tarif promo saat booking.
              </p>
            </div>
          </div>
          <div className="rounded-xl bg-danger px-4 py-2 text-sm font-extrabold text-surface shadow-[0_3px_0_var(--danger-lip)]">
            {formatRupiah(data.settings.happyHourRate)} / jam
          </div>
        </div>
      )}

      {/* 4 Summary Stat Cards (Frame 02) */}
      <section aria-label="Ringkasan Status Meja" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)]">
          <div className="text-xs font-semibold text-ink-secondary">Meja Tersedia</div>
          <div className="mt-1.5 text-3xl font-extrabold text-avail-border tabular-nums">
            {data.stats.availableCount} / {data.stats.totalTables}
          </div>
          <div className="mt-1 text-xs font-medium text-ink-muted">
            Siap langsung disewakan
          </div>
        </div>

        <div className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)]">
          <div className="text-xs font-semibold text-ink-secondary">Meja Sedang Disewa</div>
          <div className="mt-1.5 text-3xl font-extrabold text-danger tabular-nums">
            {data.stats.rentedCount} Meja
          </div>
          <div className="mt-1 truncate text-xs font-medium text-ink-muted">
            {data.stats.rentedNames.length > 0
              ? data.stats.rentedNames.join(", ")
              : "Tidak ada meja aktif"}
          </div>
        </div>

        <div className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)]">
          <div className="text-xs font-semibold text-ink-secondary">Dalam Perawatan</div>
          <div className="mt-1.5 text-3xl font-extrabold text-maint-text tabular-nums">
            {data.stats.maintenanceCount} Meja
          </div>
          <div className="mt-1 truncate text-xs font-medium text-ink-muted">
            {data.stats.maintenanceNames.length > 0
              ? data.stats.maintenanceNames.join(", ")
              : "Semua meja siap pakai"}
          </div>
        </div>

        <div className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)]">
          <div className="text-xs font-semibold text-ink-secondary">Pemasukan Hari Ini</div>
          <div className="mt-1.5 text-3xl font-extrabold text-brand tabular-nums">
            {can(userRole, "transaction:read")
              ? formatRupiah(data.stats.todayIncome)
              : "—"}
          </div>
          <div className="mt-1 text-xs font-medium text-ink-muted">
            {can(userRole, "transaction:read")
              ? `${data.stats.todayPaidCount} transaksi lunas hari ini`
              : "Khusus kasir & pemilik"}
          </div>
        </div>
      </section>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-extrabold text-ink">
            Daftar Meja Mahjong (Meja 1 – Meja {data.stats.totalTables})
          </h2>
          {loadingRefresh && <Skeleton className="h-4 w-16" />}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["ALL", `Semua (${data.stats.totalTables})`],
              ["AVAILABLE", `Tersedia (${data.stats.availableCount})`],
              ["RENTED", `Disewa (${data.stats.rentedCount})`],
              ["MAINTENANCE", `Perawatan (${data.stats.maintenanceCount})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={clsx(
                "min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                filter === key
                  ? "bg-brand text-surface shadow-[0_3px_0_var(--brand-primary-lip)]"
                  : "border border-line-input bg-surface text-ink-secondary hover:bg-muted"
              )}
            >
              {label}
            </button>
          ))}

          {canManageTables && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setManageOpen(true)}
              className="min-h-[40px]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              + Kelola Meja
            </Button>
          )}
        </div>
      </div>

      {/* 8-Table Tactile 3D Tile Grid */}
      {filteredTables.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-6 w-6" />}
          title="Tidak ada meja pada filter ini"
          description="Pilih filter 'Semua' untuk melihat seluruh 8 meja Mahjong."
          action={
            <Button variant="outline" onClick={() => setFilter("ALL")}>
              Tampilkan Semua Meja
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {filteredTables.map((table) => {
            const activeRes = table.activeReservation;
            const remainingMin = activeRes
              ? Math.max(
                  0,
                  Math.ceil((new Date(activeRes.endTime).getTime() - nowMs) / 60_000)
                )
              : 0;
            const isAlmostDone = activeRes !== null && remainingMin <= 10;

            return (
              <article
                key={table.id}
                className={clsx(
                  "mahjong-table-tile flex flex-col justify-between rounded-2xl border p-4",
                  table.computedStatus === "AVAILABLE" &&
                    "mahjong-tile-available border-avail-border/60 bg-avail-bg",
                  table.computedStatus === "RENTED" &&
                    "mahjong-tile-rented border-rented-border/70 bg-rented-bg",
                  table.computedStatus === "MAINTENANCE" &&
                    "mahjong-tile-maintenance border-maint-border/70 bg-maint-bg"
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-extrabold text-ink">{table.name}</h3>

                    {table.computedStatus === "AVAILABLE" && (
                      <Badge tone="green">TERSEDIA</Badge>
                    )}
                    {table.computedStatus === "RENTED" && (
                      <Badge
                        tone={isAlmostDone ? "amber" : "red"}
                        className={isAlmostDone ? "ring-2 ring-maint-border" : undefined}
                      >
                        <Clock className="h-3 w-3" />
                        Sisa {formatDurasiCountdown(remainingMin)}
                      </Badge>
                    )}
                    {table.computedStatus === "MAINTENANCE" && (
                      <Badge tone="amber">
                        <Wrench className="h-3 w-3" />
                        PERAWATAN
                      </Badge>
                    )}
                  </div>

                  <div
                    className={clsx(
                      "mt-1 text-sm font-bold",
                      table.computedStatus === "AVAILABLE" && "text-avail-border",
                      table.computedStatus === "RENTED" && "text-danger",
                      table.computedStatus === "MAINTENANCE" && "text-maint-text"
                    )}
                  >
                    {formatRupiah(table.hourlyRate)} / jam
                  </div>

                  {/* White Inset Info Box matching Frame 02 */}
                  <div className="mt-3 rounded-xl border border-line-subtle bg-surface p-3 shadow-[var(--shadow-flat)]">
                    {table.computedStatus === "AVAILABLE" && (
                      <>
                        <div className="text-xs font-extrabold text-ink">
                          Siap digunakan
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-ink-secondary">
                          {data.settings.happyHourStart.replace(":", ".")}–
                          {data.settings.happyHourEnd.replace(":", ".")} Happy Hour Rp30rb
                        </div>
                        {table.nextReservation && (
                          <div className="mt-1.5 border-t border-line-subtle pt-1.5 text-[11px] font-semibold text-brand">
                            Jadwal berikutnya: {formatJamWITA(table.nextReservation.startTime)} ({table.nextReservation.customerName})
                          </div>
                        )}
                      </>
                    )}

                    {table.computedStatus === "RENTED" && activeRes && (
                      <>
                        <div className="text-xs font-extrabold text-ink">
                          Pelanggan: {activeRes.customerName}
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-ink-secondary">
                          {formatJamWITA(activeRes.startTime)} –{" "}
                          {formatJamWITA(activeRes.endTime)} WITA (
                          {formatDurasi(activeRes.durationMinutes)})
                        </div>
                        {isAlmostDone && (
                          <div className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-maint-text">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Waktu bermain &le; 10 menit lagi!
                          </div>
                        )}
                      </>
                    )}

                    {table.computedStatus === "MAINTENANCE" && (
                      <>
                        <div className="text-xs font-extrabold text-ink">
                          Catatan: {table.maintenanceNote || "Perawatan rutin"}
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-ink-secondary">
                          Tidak dapat dibooking sementara
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Action Footer */}
                <div className="mt-4 flex items-center gap-2">
                  {table.computedStatus === "AVAILABLE" && (
                    <>
                      {canBook ? (
                        <Link
                          href={`/pemesanan?tableId=${table.id}`}
                          className="tile-btn tile-btn-primary inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Sewa / Booking
                        </Link>
                      ) : (
                        <div className="flex-1 text-xs font-semibold text-avail-border">
                          Siap dimainkan
                        </div>
                      )}
                      {canChangeTableStatus && (
                        <button
                          type="button"
                          title="Tandai Meja Perawatan"
                          aria-label={`Tandai ${table.name} dalam perawatan`}
                          onClick={() => {
                            setMaintTarget(table);
                            setMaintNote("");
                          }}
                          className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-line-input bg-surface text-ink-secondary hover:bg-maint-bg hover:text-maint-text"
                        >
                          <Wrench className="h-4 w-4" />
                        </button>
                      )}
                    </>
                  )}

                  {table.computedStatus === "RENTED" && activeRes && (
                    <>
                      {canPay ? (
                        <Link
                          href={
                            activeRes.transactionId
                              ? `/transaksi?select=${activeRes.transactionId}`
                              : "/transaksi"
                          }
                          className="tile-btn tile-btn-outline inline-flex min-h-[42px] flex-1 items-center justify-center rounded-xl border border-rented-border px-3 text-xs font-bold text-danger hover:bg-surface"
                        >
                          Bayar / Selesai
                        </Link>
                      ) : (
                        <div className="flex-1 text-xs font-semibold text-danger">
                          Sedang digunakan
                        </div>
                      )}
                      {canBook && (
                        <button
                          type="button"
                          title="Perpanjang durasi bermain"
                          onClick={() => {
                            setExtendTarget(table);
                            setExtendMinutes(60);
                          }}
                          className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-line-input bg-surface px-2.5 text-xs font-bold text-ink hover:bg-muted"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          +Jam
                        </button>
                      )}
                    </>
                  )}

                  {table.computedStatus === "MAINTENANCE" && canChangeTableStatus && (
                    <Button
                      variant="outline-amber"
                      fullWidth
                      size="sm"
                      className="min-h-[42px]"
                      onClick={() => void handleSetAvailable(table)}
                    >
                      Tandai Tersedia
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal: Tandai Perawatan (wajib catatan) */}
      <Modal
        open={maintTarget !== null}
        onClose={() => setMaintTarget(null)}
        title={`Tandai ${maintTarget?.name ?? ""} Perawatan`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleSetMaintenance(e)} className="space-y-4">
          <p className="text-xs text-ink-secondary">
            Meja berstatus Perawatan tidak dapat dipesan sampai ditandai Tersedia kembali.
          </p>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Catatan Perawatan <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              minLength={3}
              placeholder="Contoh: Bersihkan karpet meja / ganti ubin"
              value={maintNote}
              onChange={(e) => setMaintNote(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setMaintTarget(null)}>
              Batal
            </Button>
            <Button type="submit" variant="danger" loading={maintSubmitting}>
              Simpan Status Perawatan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Perpanjang Durasi Sesi Aktif */}
      <Modal
        open={extendTarget !== null}
        onClose={() => setExtendTarget(null)}
        title={`Perpanjang Durasi — ${extendTarget?.name ?? ""}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleExtendSession(e)} className="space-y-4">
          <div className="rounded-xl border border-line-subtle bg-muted p-3.5 text-xs">
            <div className="font-bold text-ink">
              Pelanggan: {extendTarget?.activeReservation?.customerName}
            </div>
            <div className="mt-1 text-ink-secondary">
              Selesai saat ini:{" "}
              {extendTarget?.activeReservation
                ? formatJamWITA(extendTarget.activeReservation.endTime)
                : "-"}{" "}
              WITA
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Tambah Durasi
            </label>
            <select
              value={extendMinutes}
              onChange={(e) => setExtendMinutes(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none"
            >
              <option value={30}>+ 30 Menit</option>
              <option value={60}>+ 1 Jam</option>
              <option value={120}>+ 2 Jam</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setExtendTarget(null)}>
              Batal
            </Button>
            <Button type="submit" loading={extendSubmitting}>
              Konfirmasi Perpanjang
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Kelola Meja (Owner) */}
      <Modal
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        title="Kelola Daftar Meja (Khusus Owner)"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <div className="max-h-56 overflow-y-auto rounded-xl border border-line-subtle divide-y divide-line-subtle">
            {data.tables.map((tbl) => (
              <div
                key={tbl.id}
                className="flex items-center justify-between px-3.5 py-2.5 text-sm"
              >
                <div>
                  <span className="font-bold text-ink">{tbl.name}</span>
                  <span className="ml-2 text-xs text-ink-secondary">
                    {formatRupiah(tbl.hourlyRate)}/jam
                  </span>
                </div>
                <Badge
                  tone={
                    tbl.computedStatus === "AVAILABLE"
                      ? "green"
                      : tbl.computedStatus === "RENTED"
                        ? "red"
                        : "amber"
                  }
                >
                  {tbl.computedStatus === "AVAILABLE"
                    ? "Tersedia"
                    : tbl.computedStatus === "RENTED"
                      ? "Disewa"
                      : "Perawatan"}
                </Badge>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => void handleAddTable(e)}
            className="rounded-xl border border-line-subtle bg-muted p-4 space-y-3"
          >
            <div className="text-xs font-extrabold text-ink">Tambah Meja Baru</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder={`Contoh: Meja ${data.tables.length + 1}`}
                value={newTableName}
                onChange={(e) => setNewTableName(e.target.value)}
                className="min-h-[42px] rounded-xl border border-line-input bg-surface px-3 text-sm text-ink"
              />
              <input
                type="number"
                required
                min={10000}
                step={5000}
                value={newTableRate}
                onChange={(e) => setNewTableRate(e.target.value)}
                className="min-h-[42px] rounded-xl border border-line-input bg-surface px-3 text-sm text-ink"
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="sm" loading={manageSubmitting}>
                <Plus className="h-3.5 w-3.5" />
                Tambah Meja
              </Button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
