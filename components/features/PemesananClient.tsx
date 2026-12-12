"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  AlertCircle,
  UserPlus,
  CalendarDays,
  Clock,
  Table as TableIcon,
  GanttChart,
  Edit3,
  Search,
  Lock,
  BellRing,
  Check,
  X,
} from "lucide-react";
import { clsx } from "clsx";
import type { RoleType } from "@/lib/auth/permissions";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import {
  formatDurasi,
  formatDurasiCountdown,
  formatHariTanggalWITA,
  formatJamWITA,
  formatRupiah,
  formatTanggalInputWITA,
  formatTanggalWITA,
} from "@/lib/format";

export interface ReservationItem {
  id: string;
  code: string;
  tableId: string;
  customerId: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  status: "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
  tariffLabel: string;
  estimatedTotal: number;
  cancelReason: string | null;
  cancelRequestStatus: "NONE" | "PENDING" | "APPROVED" | "REJECTED";
  cancelRequestedAt: string | null;
  cancelDecisionNote: string | null;
  table: { id: string; number: number; name: string; status: string };
  customer: { id: string; code: string; fullName: string; phone: string };
  transaction: { id: string; code: string; status: string; totalAmount: number } | null;
}

export interface TableOption {
  id: string;
  number: number;
  name: string;
  status: string;
  hourlyRate: number;
}

export interface CustomerOption {
  id: string;
  code: string;
  fullName: string;
  phone: string;
}

interface AvailabilityResponse {
  available: boolean;
  reason?: string;
  operatingHoursValid: boolean;
  operatingHoursMessage?: string;
  conflictingTableIds: string[];
  conflict?: {
    reservationId: string;
    reservationCode: string;
    customerName: string;
    startJam: string;
    endJam: string;
    availableTableNames: string[];
  };
  tarif: {
    totalAmount: number;
    tariffLabel: string;
    badgeText: string;
    formulaText: string;
  };
}

const DURATION_OPTIONS = [
  { minutes: 60, label: "1 Jam" },
  { minutes: 90, label: "1,5 Jam" },
  { minutes: 120, label: "2 Jam" },
  { minutes: 150, label: "2,5 Jam" },
  { minutes: 180, label: "3 Jam" },
  { minutes: 240, label: "4 Jam" },
  { minutes: 300, label: "5 Jam" },
];

export function PemesananClient({
  initialReservations,
  initialPendingCancelRequests,
  initialTables,
  initialCustomers,
  initialServerTimeMs,
  userRole,
  preselectedTableId,
}: {
  initialReservations: ReservationItem[];
  initialPendingCancelRequests: ReservationItem[];
  initialTables: TableOption[];
  initialCustomers: CustomerOption[];
  initialServerTimeMs: number;
  userRole: RoleType;
  preselectedTableId?: string;
}) {
  const { showToast } = useToast();
  const [reservations, setReservations] = useState<ReservationItem[]>(initialReservations);
  const [pendingRequests, setPendingRequests] = useState<ReservationItem[]>(
    initialPendingCancelRequests
  );
  const [tables, setTables] = useState<TableOption[]>(initialTables);
  const [customers, setCustomers] = useState<CustomerOption[]>(initialCustomers);
  const [nowMs, setNowMs] = useState<number>(initialServerTimeMs);
  const isOwner = userRole === "OWNER";

  // Filters
  const todayWita = formatTanggalInputWITA(new Date(initialServerTimeMs));
  const [filterDate, setFilterDate] = useState<string>("");
  const [filterTableId, setFilterTableId] = useState<string>("ALL");
  const [showCancelledOnly, setShowCancelledOnly] = useState(false);
  const [viewMode, setViewMode] = useState<"TABLE" | "TIMELINE">("TABLE");

  // Form State
  const [customerId, setCustomerId] = useState<string>("");
  const [customerSearch, setCustomerSearch] = useState<string>("");
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [tableId, setTableId] = useState<string>(preselectedTableId ?? "");
  const [date, setDate] = useState<string>(todayWita);
  const [startTime, setStartTime] = useState<string>(
    formatJamWITA(new Date(initialServerTimeMs + 15 * 60_000))
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(0);

  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Cancel Modal (03D)
  const [cancelTarget, setCancelTarget] = useState<ReservationItem | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  // Reject Cancel Request Modal
  const [rejectTarget, setRejectTarget] = useState<ReservationItem | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  // Quick Add Customer Modal
  const [addCustOpen, setAddCustOpen] = useState(false);
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");
  const [newCustAddr, setNewCustAddr] = useState("");
  const [addCustSubmitting, setAddCustSubmitting] = useState(false);

  // Edit Reservation Modal
  const [editTarget, setEditTarget] = useState<ReservationItem | null>(null);
  const [editTableId, setEditTableId] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editStartTime, setEditStartTime] = useState("");
  const [editDuration, setEditDuration] = useState(120);
  const [editSubmitting, setEditSubmitting] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNowMs((p) => p + 1000), 1000);
    return () => clearInterval(id);
  }, []);

  const refreshReservations = useCallback(async () => {
    const params = new URLSearchParams();
    if (filterDate) params.set("date", filterDate);
    if (filterTableId !== "ALL") params.set("tableId", filterTableId);
    if (showCancelledOnly) params.set("includeCancelled", "1");

    const res = await fetch(`/api/reservations?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const json = (await res.json()) as {
        serverTimeMs: number;
        reservations: ReservationItem[];
        pendingCancelRequests?: ReservationItem[];
        tables: TableOption[];
        customers: CustomerOption[];
      };
      setReservations(json.reservations);
      if (json.pendingCancelRequests) {
        setPendingRequests(json.pendingCancelRequests);
      }
      setTables(json.tables);
      setCustomers(json.customers);
      setNowMs(json.serverTimeMs);
    }
  }, [filterDate, filterTableId, showCancelledOnly]);

  useEffect(() => {
    void refreshReservations();
  }, [refreshReservations]);

  // Real-time conflict & tariff check whenever form values are filled
  useEffect(() => {
    if (!tableId || !date || !startTime || durationMinutes <= 0) {
      setAvailability(null);
      return;
    }

    let cancelled = false;
    setChecking(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/reservations/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tableId, date, startTime, durationMinutes }),
        });
        if (!cancelled && res.ok) {
          const json = (await res.json()) as AvailabilityResponse;
          setAvailability(json);
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [tableId, date, startTime, durationMinutes]);

  const computeEndTimeText = (start: string, mins: number) => {
    const [hStr = "0", mStr = "0"] = start.split(":");
    const total = Number(hStr) * 60 + Number(mStr) + mins;
    const hh = String(Math.floor(total / 60) % 24).padStart(2, "0");
    const mm = String(total % 60).padStart(2, "0");
    return `${hh}:${mm}`;
  };

  const selectedTable = tables.find((t) => t.id === tableId);
  const selectedCustomer = customers.find((c) => c.id === customerId);
  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const conflictingSet = new Set(availability?.conflictingTableIds ?? []);
  const isFormReady =
    Boolean(customerId) &&
    Boolean(tableId) &&
    Boolean(date) &&
    Boolean(startTime) &&
    durationMinutes > 0;
  const canSubmit = isFormReady && availability?.available === true && !checking;

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          tableId,
          date,
          startTime,
          durationMinutes,
        }),
      });
      const json = (await res.json()) as { error?: string; reservation?: { code: string } };
      if (!res.ok) {
        showToast(json.error ?? "Gagal menyimpan pemesanan.", "error");
        return;
      }
      showToast(
        `Pemesanan ${json.reservation?.code ?? ""} berhasil dicatat!`,
        "success"
      );
      setCustomerId("");
      setCustomerSearch("");
      setTableId("");
      setDurationMinutes(0);
      setAvailability(null);
      await refreshReservations();
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelSubmitting(true);
    try {
      const res = await fetch(`/api/reservations/${cancelTarget.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal membatalkan reservasi.", "error");
        return;
      }
      showToast(`Reservasi ${cancelTarget.code} dibatalkan dan slot dibebaskan.`, "success");
      setCancelTarget(null);
      setCancelReason("");
      await refreshReservations();
    } finally {
      setCancelSubmitting(false);
    }
  };

  const handleApproveCancelRequest = async (item: ReservationItem) => {
    setReviewingId(item.id);
    try {
      const res = await fetch(`/api/reservations/${item.id}/cancel-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "APPROVE" }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal menyetujui pembatalan.", "error");
        return;
      }
      showToast(`Pengajuan batal ${item.code} disetujui & slot dibebaskan.`, "success");
      await refreshReservations();
    } finally {
      setReviewingId(null);
    }
  };

  const handleRejectCancelRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setReviewingId(rejectTarget.id);
    try {
      const res = await fetch(`/api/reservations/${rejectTarget.id}/cancel-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "REJECT", note: rejectNote }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal menolak pengajuan pembatalan.", "error");
        return;
      }
      showToast(`Pengajuan pembatalan ${rejectTarget.code} ditolak.`, "success");
      setRejectTarget(null);
      setRejectNote("");
      await refreshReservations();
    } finally {
      setReviewingId(null);
    }
  };

  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddCustSubmitting(true);
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: newCustName,
          phone: newCustPhone,
          address: newCustAddr || null,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        customer?: CustomerOption;
      };
      if (!res.ok || !json.customer) {
        showToast(json.error ?? "Gagal menyimpan pelanggan baru.", "error");
        return;
      }
      setCustomers((prev) => [...prev, json.customer!]);
      setCustomerId(json.customer.id);
      setCustomerSearch(`${json.customer.fullName} — ${json.customer.phone}`);
      setAddCustOpen(false);
      setNewCustName("");
      setNewCustPhone("");
      setNewCustAddr("");
      showToast(`Pelanggan ${json.customer.fullName} ditambahkan.`, "success");
    } finally {
      setAddCustSubmitting(false);
    }
  };

  const openEditModal = (r: ReservationItem) => {
    setEditTarget(r);
    setEditTableId(r.tableId);
    setEditDate(formatTanggalInputWITA(r.startTime));
    setEditStartTime(formatJamWITA(r.startTime));
    setEditDuration(r.durationMinutes);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditSubmitting(true);
    try {
      const res = await fetch(`/api/reservations/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableId: editTableId,
          date: editDate,
          startTime: editStartTime,
          durationMinutes: editDuration,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal memperbarui jadwal.", "error");
        return;
      }
      showToast(`Jadwal ${editTarget.code} berhasil diperbarui.`, "success");
      setEditTarget(null);
      await refreshReservations();
    } finally {
      setEditSubmitting(false);
    }
  };

  const timelineDate = filterDate || todayWita;
  const timelineHours = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left Form Card (Frames 03A / 03B / 03C) */}
      <section className="xl:col-span-5">
        <div className="rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)]">
          <h2 className="text-lg font-extrabold text-ink">Buat Pemesanan Baru</h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Kolom bertanda (<span className="text-danger font-bold">*</span>) wajib diisi agar tidak terjadi kesalahan catat.
          </p>

          <form onSubmit={(e) => void handleSubmitBooking(e)} className="mt-5 space-y-4">
            {/* Searchable Customer Combobox + Quick Add */}
            <div className="relative">
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-bold text-ink">
                  Pilih Pelanggan <span className="text-danger">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setAddCustOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  + Pelanggan Baru
                </button>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <input
                  type="text"
                  placeholder="-- Cari atau pilih pelanggan terdaftar --"
                  value={
                    customerDropdownOpen
                      ? customerSearch
                      : selectedCustomer
                        ? `${selectedCustomer.fullName} — ${selectedCustomer.phone}`
                        : customerSearch
                  }
                  onFocus={() => {
                    setCustomerDropdownOpen(true);
                    setCustomerSearch("");
                  }}
                  onChange={(e) => {
                    setCustomerSearch(e.target.value);
                    setCustomerDropdownOpen(true);
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface pl-10 pr-4 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>

              {customerDropdownOpen && (
                <div className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-line-subtle bg-surface shadow-[var(--shadow-floating)]">
                  {filteredCustomers.length === 0 ? (
                    <div className="p-3 text-xs text-ink-secondary">
                      Pelanggan tidak ditemukan. Klik &ldquo;+ Pelanggan Baru&rdquo;.
                    </div>
                  ) : (
                    filteredCustomers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setCustomerId(c.id);
                          setCustomerSearch(`${c.fullName} — ${c.phone}`);
                          setCustomerDropdownOpen(false);
                        }}
                        className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm hover:bg-avail-bg"
                      >
                        <span className="font-semibold text-ink">{c.fullName}</span>
                        <span className="text-xs text-ink-secondary">{c.phone}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Meja & Tanggal */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink">
                  Pilih Meja <span className="text-danger">*</span>
                </label>
                <select
                  value={tableId}
                  onChange={(e) => setTableId(e.target.value)}
                  className={clsx(
                    "w-full min-h-[44px] rounded-xl border px-3 text-sm font-semibold focus:outline-none focus:ring-2",
                    availability && !availability.available && availability.conflict
                      ? "border-rented-border bg-rented-bg text-danger focus:ring-danger/20"
                      : tableId && availability?.available
                        ? "border-avail-border bg-avail-bg text-ink focus:ring-avail-border/20"
                        : "border-line-input bg-surface text-ink focus:ring-brand/20"
                  )}
                >
                  <option value="">-- Pilih meja (1–{tables.length}) --</option>
                  {tables.map((t) => {
                    const isMaint = t.status === "MAINTENANCE";
                    const isBusy = conflictingSet.has(t.id);
                    return (
                      <option key={t.id} value={t.id} disabled={isMaint}>
                        {t.name}
                        {isMaint
                          ? " (Perawatan)"
                          : isBusy
                            ? " (Bentrok pada jam ini)"
                            : ""}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink">
                  Tanggal Sewa <span className="text-danger">*</span>
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3 text-sm font-semibold text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
            </div>

            {/* Jam Mulai & Durasi */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink">
                  Jam Mulai (WITA) <span className="text-danger">*</span>
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className={clsx(
                    "w-full min-h-[44px] rounded-xl border px-3 text-sm font-semibold focus:outline-none focus:ring-2",
                    availability && !availability.available
                      ? "border-rented-border bg-rented-bg text-danger"
                      : tableId && durationMinutes > 0 && availability?.available
                        ? "border-avail-border bg-avail-bg text-ink"
                        : "border-line-input bg-surface text-ink"
                  )}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink">
                  Durasi Sewa <span className="text-danger">*</span>
                </label>
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3 text-sm font-semibold text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                >
                  <option value={0}>-- Pilih durasi --</option>
                  {DURATION_OPTIONS.map((opt) => (
                    <option key={opt.minutes} value={opt.minutes}>
                      {opt.label}{" "}
                      {startTime
                        ? `(s/d ${computeEndTimeText(startTime, opt.minutes)})`
                        : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Dynamic Validation & Tariff Box (03A Empty / 03B Valid / 03C Conflict) */}
            {!tableId || durationMinutes === 0 || !availability ? (
              <div className="rounded-2xl border border-line-subtle bg-muted p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-ink">
                    Estimasi Total Biaya
                  </span>
                  <span className="text-lg font-extrabold text-ink">Rp0</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  Pilih meja, jam mulai, dan durasi untuk menghitung tarif otomatis (Reguler Rp50.000/jam atau Happy Hour Rp30.000/jam).
                </p>
              </div>
            ) : (
              <>
                {/* Conflict or Valid Availability Banner */}
                {availability.available ? (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-avail-border bg-avail-bg p-4 text-xs">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-avail-border" />
                    <div>
                      <div className="font-extrabold text-avail-border">
                        JADWAL TERSEDIA &amp; AMAN
                      </div>
                      <p className="mt-0.5 text-ink">
                        <strong>{selectedTable?.name}</strong> bebas bentrok pada pukul{" "}
                        <strong>
                          {startTime} – {computeEndTimeText(startTime, durationMinutes)} WITA
                        </strong>
                        .
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-rented-border bg-rented-bg p-4 text-xs">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                    <div>
                      <div className="font-extrabold text-danger">
                        {availability.conflict
                          ? "JADWAL BENTROK TERDETEKSI!"
                          : "JADWAL TIDAK DAPAT DIPROSES"}
                      </div>
                      <p className="mt-0.5 leading-relaxed text-rented-text">
                        {availability.reason}
                        {availability.conflict &&
                          availability.conflict.availableTableNames.length > 0 && (
                            <>
                              {" "}
                              Silakan pilih meja lain (
                              <strong>
                                {availability.conflict.availableTableNames.join(", ")} tersedia
                              </strong>
                              ) atau ubah jam mulai.
                            </>
                          )}
                      </p>
                    </div>
                  </div>
                )}

                {/* Tariff Calculation Box */}
                <div className="rounded-2xl border border-avail-border/60 bg-avail-bg/60 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-ink-secondary">
                      Tarif Diterapkan
                    </span>
                    <span className="rounded-full border border-cream-border/60 bg-cream px-2.5 py-0.5 font-extrabold text-brand">
                      {availability.tarif.badgeText}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-ink-secondary">
                      Perhitungan Otomatis
                    </span>
                    <span className="font-bold text-ink">
                      {availability.tarif.formulaText}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-avail-border/30 pt-2">
                    <span className="text-sm font-extrabold text-brand">
                      Estimasi Total Biaya
                    </span>
                    <span className="text-xl font-extrabold text-brand tabular-nums">
                      {formatRupiah(availability.tarif.totalAmount)}
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* Submit Button */}
            {!isFormReady ? (
              <Button variant="subtle" fullWidth disabled>
                Lengkapi Data Pemesanan
              </Button>
            ) : availability && !availability.available ? (
              <Button variant="outline-red" fullWidth disabled>
                Tidak Dapat Disimpan (Jadwal Bentrok)
              </Button>
            ) : (
              <Button
                type="submit"
                fullWidth
                disabled={!canSubmit}
                loading={submitting}
              >
                Konfirmasi &amp; Simpan Pemesanan
              </Button>
            )}
          </form>
        </div>
      </section>

      {/* Right Schedule Table / Timeline Card */}
      <section className="xl:col-span-7 space-y-5">
        {/* Pending Customer Cancellation Requests Panel */}
        {pendingRequests.length > 0 && (
          <div className="rounded-2xl border border-maint-border bg-maint-bg/70 p-5 shadow-[var(--shadow-raised)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-extrabold text-maint-text">
                <BellRing className="h-4 w-4" />
                Permintaan Pembatalan Pelanggan ({pendingRequests.length})
              </div>
              <span className="text-[11px] font-semibold text-ink-secondary">
                Di bawah 24 jam hanya dapat disetujui oleh Owner
              </span>
            </div>

            <div className="space-y-2.5">
              {pendingRequests.map((reqItem) => {
                const startMs = new Date(reqItem.startTime).getTime();
                const isUnder24h = startMs - nowMs < 24 * 60 * 60 * 1000;
                const lockedForUser = isUnder24h && !isOwner;
                return (
                  <div
                    key={reqItem.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-subtle bg-surface p-3.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 font-extrabold text-ink">
                        <span>
                          {reqItem.code} • {reqItem.table.name} — {reqItem.customer.fullName}
                        </span>
                        {isUnder24h && (
                          <Badge tone="red">
                            <Lock className="h-3 w-3" />
                            &lt; 24 Jam (Khusus Owner)
                          </Badge>
                        )}
                      </div>
                      <div className="text-ink-secondary">
                        Jadwal: {formatTanggalWITA(reqItem.startTime)}{" "}
                        {formatJamWITA(reqItem.startTime)}–{formatJamWITA(reqItem.endTime)} WITA •{" "}
                        Alasan: <strong className="text-ink">{reqItem.cancelReason}</strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={reviewingId === reqItem.id}
                        onClick={() => {
                          setRejectTarget(reqItem);
                          setRejectNote("");
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                        Tolak
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={lockedForUser || reviewingId === reqItem.id}
                        loading={reviewingId === reqItem.id}
                        title={
                          lockedForUser
                            ? "Jadwal kurang dari 24 jam — hanya Owner yang dapat menyetujui pembatalan"
                            : "Setujui dan batalkan reservasi"
                        }
                        onClick={() => void handleApproveCancelRequest(reqItem)}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {lockedForUser ? "Khusus Owner" : "Setujui Batal"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-extrabold text-ink">Jadwal Reservasi</h2>
              <div className="inline-flex rounded-xl border border-line-input bg-muted p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setShowCancelledOnly(false)}
                  className={clsx(
                    "rounded-lg px-2.5 py-1 font-bold",
                    !showCancelledOnly ? "bg-surface text-brand shadow-sm" : "text-ink-secondary"
                  )}
                >
                  Aktif
                </button>
                <button
                  type="button"
                  onClick={() => setShowCancelledOnly(true)}
                  className={clsx(
                    "rounded-lg px-2.5 py-1 font-bold",
                    showCancelledOnly ? "bg-surface text-danger shadow-sm" : "text-ink-secondary"
                  )}
                >
                  Dibatalkan
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-line-input bg-muted p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("TABLE")}
                  className={clsx(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold",
                    viewMode === "TABLE"
                      ? "bg-surface text-brand shadow-sm"
                      : "text-ink-secondary"
                  )}
                >
                  <TableIcon className="h-3.5 w-3.5" />
                  Tabel
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("TIMELINE")}
                  className={clsx(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold",
                    viewMode === "TIMELINE"
                      ? "bg-surface text-brand shadow-sm"
                      : "text-ink-secondary"
                  )}
                >
                  <GanttChart className="h-3.5 w-3.5" />
                  Timeline
                </button>
              </div>

              <input
                type="date"
                aria-label="Filter tanggal reservasi"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="min-h-[38px] rounded-xl border border-line-input bg-surface px-3 text-xs font-semibold text-ink"
              />
              {filterDate && (
                <button
                  type="button"
                  onClick={() => setFilterDate("")}
                  className="text-xs font-bold text-brand hover:underline"
                >
                  Semua
                </button>
              )}

              <select
                aria-label="Filter meja"
                value={filterTableId}
                onChange={(e) => setFilterTableId(e.target.value)}
                className="min-h-[38px] rounded-xl border border-line-input bg-surface px-3 text-xs font-semibold text-ink"
              >
                <option value="ALL">Semua Meja</option>
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {viewMode === "TABLE" ? (
            reservations.length === 0 ? (
              <div className="mt-5">
                <EmptyState
                  icon={<CalendarDays className="h-6 w-6" />}
                  title="Belum ada jadwal reservasi"
                  description="Gunakan formulir di sebelah kiri untuk mencatat pemesanan meja baru."
                />
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-line-subtle bg-muted text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                      <th className="px-3 py-3">Kode &amp; Meja</th>
                      <th className="px-3 py-3">Pelanggan</th>
                      <th className="px-3 py-3">Jadwal (WITA)</th>
                      <th className="px-3 py-3">Tarif &amp; Total</th>
                      <th className="px-3 py-3">Sisa Billing</th>
                      <th className="px-3 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {reservations.map((r) => {
                      const isConflictingRow =
                        availability?.conflict?.reservationId === r.id;
                      const startMs = new Date(r.startTime).getTime();
                      const endMs = new Date(r.endTime).getTime();
                      const isRunning = nowMs >= startMs && nowMs < endMs;
                      const isUpcoming = nowMs < startMs;
                      const remMin = isRunning
                        ? Math.max(0, Math.ceil((endMs - nowMs) / 60_000))
                        : isUpcoming
                          ? Math.max(0, Math.ceil((startMs - nowMs) / 60_000))
                          : 0;

                      return (
                        <tr
                          key={r.id}
                          className={clsx(
                            "transition-colors",
                            isConflictingRow
                              ? "bg-rented-bg"
                              : "hover:bg-muted/60"
                          )}
                        >
                          <td className="px-3 py-3.5 align-top">
                            <div className="font-extrabold text-ink">{r.code}</div>
                            <div
                              className={clsx(
                                "mt-0.5 font-semibold",
                                isConflictingRow ? "text-danger" : "text-ink-secondary"
                              )}
                            >
                              {r.table.name}
                              {isConflictingRow && " (Bentrok)"}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 align-top">
                            <div className="font-bold text-ink">
                              {r.customer.fullName}
                            </div>
                            <div className="mt-0.5 text-ink-secondary">
                              {r.customer.phone}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 align-top whitespace-nowrap">
                            <div className="font-bold text-ink">
                              {formatJamWITA(r.startTime)} – {formatJamWITA(r.endTime)}
                            </div>
                            <div className="mt-0.5 text-ink-secondary">
                              {formatTanggalWITA(r.startTime)} •{" "}
                              {formatDurasi(r.durationMinutes)}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 align-top">
                            <div className="font-extrabold text-ink">
                              {formatRupiah(r.estimatedTotal)}
                            </div>
                            <div
                              className={clsx(
                                "mt-0.5 font-bold",
                                r.tariffLabel === "Happy Hour"
                                  ? "text-maint-text"
                                  : "text-ink-secondary"
                              )}
                            >
                              {r.tariffLabel}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 align-top">
                            {r.status === "CANCELLED" ? (
                              <div>
                                <Badge tone="red">Dibatalkan</Badge>
                                {r.cancelReason && (
                                  <div className="mt-1 text-[11px] text-ink-secondary max-w-[150px] truncate" title={r.cancelReason}>
                                    {r.cancelReason}
                                  </div>
                                )}
                              </div>
                            ) : isRunning ? (
                              <div>
                                <Badge tone="red">
                                  <Clock className="h-3 w-3" />
                                  Sisa {formatDurasiCountdown(remMin)}
                                </Badge>
                                <div className="mt-1 text-[11px] text-ink-secondary">
                                  Sedang main
                                </div>
                              </div>
                            ) : isUpcoming ? (
                              <div className="space-y-1">
                                <Badge tone="green">
                                  <Clock className="h-3 w-3" />
                                  {formatDurasiCountdown(remMin)} lagi
                                </Badge>
                                {r.cancelRequestStatus === "PENDING" ? (
                                  <Badge tone="amber">Req. Batal</Badge>
                                ) : (
                                  <div className="text-[11px] text-ink-secondary">
                                    Belum mulai
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div>
                                <Badge tone="neutral">Selesai</Badge>
                                <div className="mt-1 text-[11px] font-semibold text-ink-secondary">
                                  {r.transaction?.status === "PAID"
                                    ? "Lunas"
                                    : "Belum Lunas"}
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3.5 align-top text-right">
                            {r.status === "CANCELLED" ? (
                              <span className="font-semibold text-danger">Batal</span>
                            ) : r.transaction?.status === "PAID" ? (
                              <span className="font-bold text-avail-border">
                                Lunas
                              </span>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  title="Ubah / perpanjang jadwal"
                                  onClick={() => openEditModal(r)}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-line-input bg-surface px-2.5 text-xs font-bold text-ink hover:bg-muted"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  Ubah
                                </button>
                                {startMs - nowMs < 24 * 60 * 60 * 1000 && !isOwner ? (
                                  <span
                                    title="Jadwal di bawah 24 jam hanya dapat dibatalkan oleh Owner"
                                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-maint-border bg-maint-bg px-2.5 text-[11px] font-bold text-maint-text cursor-not-allowed"
                                  >
                                    <Lock className="h-3 w-3" />
                                    Owner
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCancelTarget(r);
                                      setCancelReason(r.cancelReason ?? "");
                                    }}
                                    className="inline-flex min-h-[34px] items-center rounded-lg border border-rented-border bg-surface px-2.5 text-xs font-bold text-danger hover:bg-rented-bg"
                                  >
                                    Batal
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            /* Timeline View per Table (10.00 - 23.00 WITA) */
            <div className="mt-4 space-y-2 overflow-x-auto">
              <div className="text-xs font-semibold text-ink-secondary">
                Tampilan Timeline Tanggal:{" "}
                <strong className="text-ink">{timelineDate}</strong> (10.00 – 23.00 WITA)
              </div>
              <div className="min-w-[640px] rounded-xl border border-line-subtle bg-muted p-3 space-y-2">
                <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1 pl-22 text-[10px] font-bold text-ink-muted">
                  {timelineHours.map((h) => (
                    <div key={h}>{h}:00</div>
                  ))}
                </div>
                {tables.map((t) => {
                  const dayRows = reservations.filter(
                    (r) =>
                      r.tableId === t.id &&
                      formatTanggalInputWITA(r.startTime) === timelineDate
                  );
                  return (
                    <div key={t.id} className="flex items-center gap-2">
                      <div className="w-20 shrink-0 text-xs font-bold text-ink">
                        {t.name}
                      </div>
                      <div className="relative h-8 flex-1 rounded-lg border border-line-subtle bg-surface">
                        {dayRows.map((r) => {
                          const startJam = formatJamWITA(r.startTime);
                          const [sh = 10, sm = 0] = startJam.split(":").map(Number);
                          const startMinFrom10 = Math.max(0, (sh - 10) * 60 + sm);
                          const totalSpanMin = 13 * 60; // 10:00..23:00
                          const leftPct = (startMinFrom10 / totalSpanMin) * 100;
                          const widthPct = Math.min(
                            100 - leftPct,
                            (r.durationMinutes / totalSpanMin) * 100
                          );
                          return (
                            <div
                              key={r.id}
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                              title={`${r.code} ${r.customer.fullName} (${startJam} - ${formatJamWITA(r.endTime)})`}
                              className={clsx(
                                "absolute top-1 bottom-1 flex items-center overflow-hidden rounded-md px-2 text-[10px] font-bold text-surface",
                                r.status === "ACTIVE" ? "bg-danger" : "bg-brand"
                              )}
                            >
                              <span className="truncate">{r.customer.fullName}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Modal 03D: Batalkan Reservasi? */}
      <Modal
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        title="Batalkan Reservasi?"
        maxWidthClass="max-w-md"
      >
        {cancelTarget && (
          <form onSubmit={(e) => void handleConfirmCancel(e)} className="space-y-4">
            <div className="rounded-xl border border-rented-border bg-rented-bg/40 p-4 text-xs space-y-1">
              <div className="text-sm font-extrabold text-danger">
                {cancelTarget.code} • {cancelTarget.table.name}
              </div>
              <div className="font-semibold text-ink">
                Pelanggan: {cancelTarget.customer.fullName} ({cancelTarget.customer.phone})
              </div>
              <div className="text-ink-secondary">
                Jadwal: {formatHariTanggalWITA(cancelTarget.startTime)} •{" "}
                {formatJamWITA(cancelTarget.startTime)} –{" "}
                {formatJamWITA(cancelTarget.endTime)} WITA (
                {formatDurasi(cancelTarget.durationMinutes)})
              </div>
              <div className="pt-1 font-extrabold text-danger">
                Estimasi Biaya: {formatRupiah(cancelTarget.estimatedTotal)}
              </div>
            </div>

            <p className="text-xs leading-relaxed text-ink-secondary">
              Setelah dibatalkan, slot <strong>{cancelTarget.table.name}</strong> pada jam tersebut langsung tersedia kembali untuk pelanggan lain dan tagihan belum lunas terkait akan dibatalkan.
            </p>

            {new Date(cancelTarget.startTime).getTime() - nowMs < 24 * 60 * 60 * 1000 && (
              <div className="flex items-start gap-2 rounded-xl border border-maint-border bg-maint-bg p-3 text-xs font-semibold text-maint-text">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Otorisasi Khusus Owner: Jadwal berada di bawah 24 jam sebelum mulai.
                </span>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink">
                Alasan Pembatalan <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                required
                minLength={3}
                placeholder="Contoh: Pelanggan batal hadir / pindah hari"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <Button variant="outline" onClick={() => setCancelTarget(null)}>
                Kembali
              </Button>
              <Button type="submit" variant="danger" loading={cancelSubmitting}>
                Ya, Batalkan Reservasi
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Tolak Pengajuan Pembatalan */}
      <Modal
        open={rejectTarget !== null}
        onClose={() => setRejectTarget(null)}
        title={`Tolak Pengajuan Batal — ${rejectTarget?.code ?? ""}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleRejectCancelRequest(e)} className="space-y-4">
          <p className="text-xs text-ink-secondary">
            Reservasi atas nama <strong>{rejectTarget?.customer.fullName}</strong> akan tetap aktif sesuai jadwal semula.
          </p>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Alasan Penolakan <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              minLength={3}
              placeholder="Contoh: Jadwal terlalu mendadak / sudah dikonfirmasi hadir"
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Kembali
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={reviewingId === rejectTarget?.id}
            >
              Tolak Pengajuan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Quick Add Pelanggan Baru */}
      <Modal
        open={addCustOpen}
        onClose={() => setAddCustOpen(false)}
        title="Tambah Pelanggan Baru"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleQuickAddCustomer(e)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Nama Lengkap Pelanggan <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Ko Hendra Wijaya"
              value={newCustName}
              onChange={(e) => setNewCustName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Nomor Telepon / WhatsApp <span className="text-danger">*</span>
            </label>
            <input
              type="tel"
              required
              placeholder="Contoh: 0812-3456-7890"
              value={newCustPhone}
              onChange={(e) => setNewCustPhone(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Alamat (Opsional)
            </label>
            <input
              type="text"
              placeholder="Boleh dikosongkan"
              value={newCustAddr}
              onChange={(e) => setNewCustAddr(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAddCustOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={addCustSubmitting}>
              Simpan &amp; Pilih
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Ubah / Perpanjang Jadwal */}
      <Modal
        open={editTarget !== null}
        onClose={() => setEditTarget(null)}
        title={`Ubah Jadwal — ${editTarget?.code ?? ""}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">Meja</label>
            <select
              value={editTableId}
              onChange={(e) => setEditTableId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3 text-sm"
            >
              {tables.map((t) => (
                <option key={t.id} value={t.id} disabled={t.status === "MAINTENANCE"}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink">Tanggal</label>
              <input
                type="date"
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink">Jam Mulai</label>
              <input
                type="time"
                value={editStartTime}
                onChange={(e) => setEditStartTime(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">Durasi</label>
            <select
              value={editDuration}
              onChange={(e) => setEditDuration(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3 text-sm"
            >
              {DURATION_OPTIONS.map((opt) => (
                <option key={opt.minutes} value={opt.minutes}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditTarget(null)}>
              Batal
            </Button>
            <Button type="submit" loading={editSubmitting}>
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
