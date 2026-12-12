"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarCheck2,
  CheckCircle2,
  AlertCircle,
  Clock,
  LogOut,
  User as UserIcon,
  ListChecks,
  Star,
  Home,
  Wrench,
  KeyRound,
  Info,
  Lock,
  Undo2,
} from "lucide-react";
import { clsx } from "clsx";
import { MakmurLogo } from "@/components/ui/MakmurLogo";
import { TextSizeSlider } from "@/components/ui/TextSizeSlider";
import { LiveClockWITA } from "@/components/ui/LiveClockWITA";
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
import { getInitials } from "@/lib/auth/permissions";
import type { PublicAvailabilityPayload } from "@/lib/services/portal-service";

export interface PortalBookingRow {
  id: string;
  code: string;
  tableId: string;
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
  table: { id: string; number: number; name: string };
  transaction: {
    id: string;
    code: string;
    status: string;
    totalAmount: number;
    paymentMethod: string | null;
  } | null;
}

export interface PortalProfile {
  code: string;
  fullName: string;
  phone: string;
  address: string | null;
  username: string;
}

interface PortalCheckResult {
  available: boolean;
  reason?: string;
  conflictingTableIds: string[];
  availableTableNames: string[];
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

export function CustomerPortalClient({
  initialAvailability,
  initialBookings,
  initialProfile,
  preselectedTableId,
}: {
  initialAvailability: PublicAvailabilityPayload;
  initialBookings: PortalBookingRow[];
  initialProfile: PortalProfile;
  preselectedTableId?: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [tab, setTab] = useState<"BOOK" | "HISTORY" | "PROFILE">("BOOK");
  const [availability, setAvailability] =
    useState<PublicAvailabilityPayload>(initialAvailability);
  const [bookings, setBookings] = useState<PortalBookingRow[]>(initialBookings);
  const [profile, setProfile] = useState<PortalProfile>(initialProfile);
  const [nowMs, setNowMs] = useState<number>(initialAvailability.serverTimeMs);

  // Booking Form State
  const todayWita = formatTanggalInputWITA(
    new Date(initialAvailability.serverTimeMs)
  );
  const [tableId, setTableId] = useState<string>(preselectedTableId ?? "");
  const [date, setDate] = useState<string>(todayWita);
  const [startTime, setStartTime] = useState<string>(
    formatJamWITA(new Date(initialAvailability.serverTimeMs + 15 * 60_000))
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(120);
  const [checkResult, setCheckResult] = useState<PortalCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);

  // Cancel Modal
  const [cancelTarget, setCancelTarget] = useState<PortalBookingRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);

  // Profile Edit State
  const [profName, setProfName] = useState(initialProfile.fullName);
  const [profPhone, setProfPhone] = useState(initialProfile.phone);
  const [profAddr, setProfAddr] = useState(initialProfile.address ?? "");
  const [profSaving, setProfSaving] = useState(false);

  // Password Change State
  const [currPw, setCurrPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confPw, setConfPw] = useState("");
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNowMs((p) => p + 1000), 1000);
    return () => clearInterval(id);
  }, []);

  const refreshPortal = useCallback(async () => {
    const [availRes, bookRes] = await Promise.all([
      fetch("/api/portal/availability", { cache: "no-store" }),
      fetch("/api/portal/bookings", { cache: "no-store" }),
    ]);
    if (availRes.ok) {
      const aJson = (await availRes.json()) as PublicAvailabilityPayload;
      setAvailability(aJson);
      setNowMs(aJson.serverTimeMs);
    }
    if (bookRes.ok) {
      const bJson = (await bookRes.json()) as { bookings: PortalBookingRow[] };
      setBookings(bJson.bookings);
    }
  }, []);

  // Real-time check for selected table/slot
  useEffect(() => {
    if (!tableId || !date || !startTime || durationMinutes < 60) {
      setCheckResult(null);
      return;
    }
    let cancelled = false;
    setChecking(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/portal/availability", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tableId, date, startTime, durationMinutes }),
        });
        if (!cancelled && res.ok) {
          const json = (await res.json()) as PortalCheckResult;
          setCheckResult(json);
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

  const handleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tableId || checkResult?.available !== true) return;
    setBookingSubmitting(true);
    try {
      const res = await fetch("/api/portal/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableId, date, startTime, durationMinutes }),
      });
      const json = (await res.json()) as {
        error?: string;
        reservation?: { code: string };
      };
      if (!res.ok) {
        showToast(json.error ?? "Gagal membooking meja.", "error");
        return;
      }
      showToast(
        `Booking ${json.reservation?.code ?? ""} berhasil! Meja telah dikunci untuk Anda.`,
        "success"
      );
      setTableId("");
      setCheckResult(null);
      await refreshPortal();
      setTab("HISTORY");
    } finally {
      setBookingSubmitting(false);
    }
  };

  const handleCancelBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelSubmitting(true);
    try {
      const res = await fetch(`/api/portal/bookings/${cancelTarget.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal mengajukan pembatalan booking.", "error");
        return;
      }
      showToast(
        `Pengajuan pembatalan ${cancelTarget.code} terkirim & menunggu persetujuan.`,
        "success"
      );
      setCancelTarget(null);
      setCancelReason("");
      await refreshPortal();
    } finally {
      setCancelSubmitting(false);
    }
  };

  const handleWithdrawCancelRequest = async (booking: PortalBookingRow) => {
    setWithdrawingId(booking.id);
    try {
      const res = await fetch(`/api/portal/bookings/${booking.id}/cancel`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal menarik pengajuan pembatalan.", "error");
        return;
      }
      showToast(`Pengajuan pembatalan ${booking.code} ditarik kembali.`, "success");
      await refreshPortal();
    } finally {
      setWithdrawingId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfSaving(true);
    try {
      const res = await fetch("/api/portal/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: profName,
          phone: profPhone,
          address: profAddr.trim() || null,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        profile?: PortalProfile;
      };
      if (!res.ok || !json.profile) {
        showToast(json.error ?? "Gagal memperbarui profil.", "error");
        return;
      }
      setProfile(json.profile);
      showToast("Profil pelanggan berhasil diperbarui.", "success");
    } finally {
      setProfSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: currPw,
          newPassword: newPw,
          confirmPassword: confPw,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal mengganti password.", "error");
        return;
      }
      showToast("Password berhasil diperbarui.", "success");
      setCurrPw("");
      setNewPw("");
      setConfPw("");
    } finally {
      setPwSaving(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const selectedTable = availability.tables.find((t) => t.id === tableId);
  const conflictingSet = new Set(checkResult?.conflictingTableIds ?? []);
  const activeOrUpcomingCount = bookings.filter(
    (b) => b.status === "SCHEDULED" || b.status === "ACTIVE"
  ).length;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Customer Portal Header */}
      <header className="sticky top-0 z-40 bg-sidebar felt-texture text-surface shadow-[0_4px_14px_rgba(20,69,47,0.18)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream">
              <MakmurLogo />
            </Link>
            <Link
              href="/"
              className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-sidebar-border bg-sidebar-card px-3 py-1.5 text-xs font-bold text-surface/90 hover:text-cream"
            >
              <Home className="h-3.5 w-3.5" />
              Beranda
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="hidden md:block text-ink">
              <TextSizeSlider />
            </div>

            <div className="hidden sm:flex items-center gap-2 rounded-xl border border-sidebar-border bg-sidebar-card px-3 py-1.5 text-xs">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-cream text-[11px] font-extrabold text-brand">
                {getInitials(profile.fullName)}
              </div>
              <div className="leading-tight">
                <div className="font-bold text-surface">{profile.fullName}</div>
                <div className="text-[10px] text-surface/75">Pelanggan</div>
              </div>
            </div>

            <Button variant="danger" size="sm" onClick={() => void handleLogout()}>
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </Button>
          </div>
        </div>

        {/* Portal Tab Navigation */}
        <div className="border-t border-sidebar-border/60 bg-sidebar-card/70 px-4 sm:px-8">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 py-2">
            <nav aria-label="Menu Pelanggan" className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTab("BOOK")}
                className={clsx(
                  "inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-extrabold transition-all",
                  tab === "BOOK"
                    ? "bg-cream text-brand shadow-[0_2px_0_#D9C68A]"
                    : "text-surface/90 hover:bg-sidebar-card"
                )}
              >
                <CalendarCheck2 className="h-3.5 w-3.5" />
                Booking Meja
              </button>
              <button
                type="button"
                onClick={() => setTab("HISTORY")}
                className={clsx(
                  "inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-extrabold transition-all",
                  tab === "HISTORY"
                    ? "bg-cream text-brand shadow-[0_2px_0_#D9C68A]"
                    : "text-surface/90 hover:bg-sidebar-card"
                )}
              >
                <ListChecks className="h-3.5 w-3.5" />
                Booking Saya ({activeOrUpcomingCount})
              </button>
              <button
                type="button"
                onClick={() => setTab("PROFILE")}
                className={clsx(
                  "inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-extrabold transition-all",
                  tab === "PROFILE"
                    ? "bg-cream text-brand shadow-[0_2px_0_#D9C68A]"
                    : "text-surface/90 hover:bg-sidebar-card"
                )}
              >
                <UserIcon className="h-3.5 w-3.5" />
                Profil &amp; Akun
              </button>
            </nav>

            <div className="hidden sm:block text-surface">
              <div className="text-xs font-bold text-cream tabular-nums">
                {formatJamWITA(new Date(nowMs))} WITA •{" "}
                {formatTanggalWITA(new Date(nowMs))}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
        {tab === "BOOK" && (
          <div className="space-y-6">
            {availability.happyHourActive && (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-cream-border/70 bg-cream px-5 py-3.5 shadow-[var(--shadow-raised)]">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-surface">
                    <Star className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold text-brand">
                      PROMO HAPPY HOUR SEDANG AKTIF
                    </div>
                    <p className="text-xs text-ink-secondary">
                      Tarif promo {formatRupiah(availability.settings.happyHourRate)}/jam berlaku Senin–Jumat pukul{" "}
                      {availability.settings.happyHourStart.replace(":", ".")}–
                      {availability.settings.happyHourEnd.replace(":", ".")} WITA.
                    </p>
                  </div>
                </div>
                <div className="rounded-xl bg-danger px-4 py-2 text-xs font-extrabold text-surface">
                  Hemat 40%
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              {/* Left: Clickable 8-Table Live Status Grid */}
              <section className="xl:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-xl font-extrabold text-ink">
                      Pilih Meja Mahjong (1 – {availability.summary.totalTables})
                    </h1>
                    <p className="text-xs text-ink-secondary">
                      Klik kartu meja di bawah untuk memilih, atau pilih langsung pada formulir di kanan.
                    </p>
                  </div>
                  <div className="sm:hidden">
                    <LiveClockWITA initialServerTimeMs={nowMs} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {availability.tables.map((t) => {
                    const isSelected = tableId === t.id;
                    const isMaint = t.computedStatus === "MAINTENANCE";
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={isMaint}
                        onClick={() => setTableId(t.id)}
                        className={clsx(
                          "mahjong-table-tile text-left rounded-2xl border p-4 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-65 disabled:cursor-not-allowed",
                          t.computedStatus === "AVAILABLE" &&
                            "mahjong-tile-available border-avail-border/60 bg-avail-bg",
                          t.computedStatus === "RENTED" &&
                            "mahjong-tile-rented border-rented-border/70 bg-rented-bg",
                          t.computedStatus === "MAINTENANCE" &&
                            "mahjong-tile-maintenance border-maint-border/70 bg-maint-bg",
                          isSelected && "ring-4 ring-brand/40 border-brand"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-base font-extrabold text-ink">
                            {t.name}
                          </span>
                          {t.computedStatus === "AVAILABLE" && (
                            <Badge tone="green">TERSEDIA</Badge>
                          )}
                          {t.computedStatus === "RENTED" && (
                            <Badge tone="red">DIGUNAKAN</Badge>
                          )}
                          {t.computedStatus === "MAINTENANCE" && (
                            <Badge tone="amber">
                              <Wrench className="h-3 w-3" />
                              PERAWATAN
                            </Badge>
                          )}
                        </div>
                        <div className="mt-1 text-xs font-bold text-ink-secondary">
                          {formatRupiah(t.hourlyRate)} / jam
                        </div>
                        <div className="mt-2.5 rounded-xl border border-line-subtle bg-surface px-3 py-2 text-[11px] text-ink-secondary">
                          {t.computedStatus === "AVAILABLE" &&
                            "Siap dipesan sekarang maupun jam mendatang."}
                          {t.computedStatus === "RENTED" &&
                            (t.availableAfterIso
                              ? `Sedang dipakai s/d ~${formatJamWITA(t.availableAfterIso)} WITA`
                              : "Sedang dipakai. Pilih jam kosong berikutnya.")}
                          {t.computedStatus === "MAINTENANCE" &&
                            (t.maintenanceNote || "Perawatan meja")}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Right: Customer Booking Form */}
              <section className="xl:col-span-5">
                <div className="rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)]">
                  <h2 className="text-lg font-extrabold text-ink">
                    Formulir Booking Meja
                  </h2>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Atas nama: <strong>{profile.fullName}</strong> ({profile.phone})
                  </p>

                  <form
                    onSubmit={(e) => void handleBookSubmit(e)}
                    className="mt-5 space-y-4"
                  >
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-ink">
                        Pilih Meja <span className="text-danger">*</span>
                      </label>
                      <select
                        required
                        value={tableId}
                        onChange={(e) => setTableId(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3 text-sm font-semibold text-ink focus:border-brand focus:outline-none"
                      >
                        <option value="">-- Pilih meja --</option>
                        {availability.tables.map((t) => (
                          <option
                            key={t.id}
                            value={t.id}
                            disabled={t.computedStatus === "MAINTENANCE"}
                          >
                            {t.name}
                            {t.computedStatus === "MAINTENANCE"
                              ? " (Perawatan)"
                              : conflictingSet.has(t.id)
                                ? " (Bentrok di jam ini)"
                                : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-ink">
                          Tanggal Bermain <span className="text-danger">*</span>
                        </label>
                        <input
                          type="date"
                          required
                          min={todayWita}
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                          className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3 text-sm font-semibold text-ink"
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-ink">
                          Jam Mulai (WITA) <span className="text-danger">*</span>
                        </label>
                        <input
                          type="time"
                          required
                          value={startTime}
                          onChange={(e) => setStartTime(e.target.value)}
                          className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3 text-sm font-semibold text-ink"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-ink">
                        Durasi Bermain <span className="text-danger">*</span>
                      </label>
                      <select
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(Number(e.target.value))}
                        className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3 text-sm font-semibold text-ink"
                      >
                        {DURATION_OPTIONS.map((opt) => (
                          <option key={opt.minutes} value={opt.minutes}>
                            {opt.label}{" "}
                            {startTime
                              ? `(s/d ${computeEndTimeText(startTime, opt.minutes)} WITA)`
                              : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    {!tableId || !checkResult ? (
                      <div className="rounded-2xl border border-line-subtle bg-muted p-4 text-xs text-ink-secondary">
                        Pilih meja untuk mengecek ketersediaan jadwal dan melihat estimasi biaya secara otomatis.
                      </div>
                    ) : (
                      <>
                        {checkResult.available ? (
                          <div className="flex items-start gap-2.5 rounded-2xl border border-avail-border bg-avail-bg p-4 text-xs">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-avail-border" />
                            <div>
                              <div className="font-extrabold text-avail-border">
                                JADWAL TERSEDIA
                              </div>
                              <p className="mt-0.5 text-ink">
                                <strong>{selectedTable?.name}</strong> siap dipesan pada pukul{" "}
                                <strong>
                                  {startTime} –{" "}
                                  {computeEndTimeText(startTime, durationMinutes)} WITA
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
                                JADWAL TIDAK TERSEDIA
                              </div>
                              <p className="mt-0.5 text-rented-text">
                                {checkResult.reason}
                                {checkResult.availableTableNames.length > 0 && (
                                  <>
                                    {" "}
                                    Meja kosong di jam ini:{" "}
                                    <strong>
                                      {checkResult.availableTableNames.join(", ")}
                                    </strong>
                                    .
                                  </>
                                )}
                              </p>
                            </div>
                          </div>
                        )}

                        <div className="rounded-2xl border border-avail-border/50 bg-avail-bg/50 p-4 space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-ink-secondary">Tarif</span>
                            <span className="rounded-full border border-cream-border/60 bg-cream px-2.5 py-0.5 font-extrabold text-brand">
                              {checkResult.tarif.badgeText}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-ink-secondary">Rincian</span>
                            <span className="font-bold text-ink">
                              {checkResult.tarif.formulaText}
                            </span>
                          </div>
                          <div className="flex items-center justify-between border-t border-avail-border/30 pt-2">
                            <span className="text-sm font-extrabold text-brand">
                              Estimasi Bayar di Kasir
                            </span>
                            <span className="text-lg font-extrabold text-brand tabular-nums">
                              {formatRupiah(checkResult.tarif.totalAmount)}
                            </span>
                          </div>
                        </div>
                      </>
                    )}

                    <Button
                      type="submit"
                      fullWidth
                      size="lg"
                      loading={bookingSubmitting}
                      disabled={
                        !tableId || checking || checkResult?.available !== true
                      }
                    >
                      Konfirmasi Booking Meja
                    </Button>
                  </form>
                </div>
              </section>
            </div>
          </div>
        )}

        {tab === "HISTORY" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-extrabold text-ink">
                  Riwayat &amp; Booking Aktif Saya
                </h1>
                <p className="text-xs text-ink-secondary">
                  Ajukan pembatalan atau pantau status jadwal bermain Anda.
                </p>
              </div>
              <Button size="sm" onClick={() => setTab("BOOK")}>
                + Booking Meja Lagi
              </Button>
            </div>

            <div className="flex items-start gap-2.5 rounded-2xl border border-info-border bg-info-bg p-4 text-xs text-info-text">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-info-heading" />
              <div>
                <strong className="text-info-heading">Kebijakan Pembatalan 24 Jam:</strong>{" "}
                Pelanggan dapat mengajukan permintaan pembatalan maksimal <strong>24 jam sebelum jam mulai</strong>. Jika jadwal sudah kurang dari 24 jam, pembatalan tidak dapat diajukan dan hanya dapat dilakukan langsung oleh <strong>Owner</strong>.
              </div>
            </div>

            {bookings.length === 0 ? (
              <EmptyState
                icon={<CalendarCheck2 className="h-6 w-6" />}
                title="Belum ada riwayat booking"
                description="Mulai pesan meja Mahjong favorit Anda dari tab Booking Meja."
                action={
                  <Button onClick={() => setTab("BOOK")}>
                    Booking Meja Sekarang
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {bookings.map((b) => {
                  const startMs = new Date(b.startTime).getTime();
                  const endMs = new Date(b.endTime).getTime();
                  const remMin =
                    b.status === "ACTIVE"
                      ? Math.max(0, Math.ceil((endMs - nowMs) / 60_000))
                      : b.status === "SCHEDULED"
                        ? Math.max(0, Math.ceil((startMs - nowMs) / 60_000))
                        : 0;

                  const hoursUntilStart = (startMs - nowMs) / (60 * 60 * 1000);
                  const isUnder24h = hoursUntilStart < 24;
                  const isPendingRequest =
                    b.status === "SCHEDULED" && b.cancelRequestStatus === "PENDING";
                  const canRequestCancel =
                    b.status === "SCHEDULED" &&
                    b.transaction?.status !== "PAID" &&
                    !isPendingRequest &&
                    !isUnder24h;

                  return (
                    <div
                      key={b.id}
                      className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)] space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-ink-muted">
                            {b.code} • {b.transaction?.code ?? "Tagihan"}
                          </div>
                          <h3 className="text-lg font-extrabold text-ink">
                            {b.table.name} ({formatDurasi(b.durationMinutes)})
                          </h3>
                        </div>

                        <div className="flex flex-col items-end gap-1">
                          {b.status === "ACTIVE" && (
                            <Badge tone="red">
                              <Clock className="h-3 w-3" />
                              Sedang Main • Sisa {formatDurasiCountdown(remMin)}
                            </Badge>
                          )}
                          {b.status === "SCHEDULED" && !isPendingRequest && (
                            <Badge tone="green">Dijadwalkan</Badge>
                          )}
                          {isPendingRequest && (
                            <Badge tone="amber">Menunggu Persetujuan Batal</Badge>
                          )}
                          {b.status === "COMPLETED" && (
                            <Badge tone="neutral">Selesai</Badge>
                          )}
                          {(b.status === "CANCELLED" || b.status === "NO_SHOW") && (
                            <Badge tone="red">Dibatalkan</Badge>
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl border border-line-subtle bg-muted p-3 text-xs space-y-1">
                        <div className="flex justify-between">
                          <span className="text-ink-secondary">Jadwal (WITA)</span>
                          <span className="font-bold text-ink">
                            {formatTanggalWITA(b.startTime)} •{" "}
                            {formatJamWITA(b.startTime)}–{formatJamWITA(b.endTime)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ink-secondary">Tarif</span>
                          <span className="font-bold text-ink">{b.tariffLabel}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ink-secondary">Total Biaya</span>
                          <span className="font-extrabold text-brand">
                            {formatRupiah(b.transaction?.totalAmount ?? b.estimatedTotal)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ink-secondary">Status Bayar</span>
                          <span
                            className={clsx(
                              "font-bold",
                              b.transaction?.status === "PAID"
                                ? "text-avail-border"
                                : "text-maint-text"
                            )}
                          >
                            {b.transaction?.status === "PAID"
                              ? "Lunas"
                              : b.status === "CANCELLED"
                                ? "Dibatalkan"
                                : "Bayar di Kasir Hotel Makmur"}
                          </span>
                        </div>
                        {b.cancelReason && (
                          <div className="pt-1 text-[11px] text-ink-secondary">
                            Alasan pengajuan: <strong className="text-ink">{b.cancelReason}</strong>
                          </div>
                        )}
                        {b.cancelRequestStatus === "REJECTED" && b.cancelDecisionNote && (
                          <div className="pt-1 text-[11px] font-semibold text-danger">
                            Pengajuan batal ditolak: {b.cancelDecisionNote}
                          </div>
                        )}
                      </div>

                      {isPendingRequest && (
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] font-medium text-maint-text">
                            Pengajuan sedang ditinjau staf / Owner.
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            loading={withdrawingId === b.id}
                            onClick={() => void handleWithdrawCancelRequest(b)}
                          >
                            <Undo2 className="h-3.5 w-3.5" />
                            Tarik Pengajuan
                          </Button>
                        </div>
                      )}

                      {canRequestCancel && (
                        <div className="flex justify-end">
                          <Button
                            variant="outline-red"
                            size="sm"
                            onClick={() => {
                              setCancelTarget(b);
                              setCancelReason("");
                            }}
                          >
                            Ajukan Pembatalan
                          </Button>
                        </div>
                      )}

                      {b.status === "SCHEDULED" &&
                        b.transaction?.status !== "PAID" &&
                        !isPendingRequest &&
                        isUnder24h && (
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-maint-border/60 bg-maint-bg px-3 py-2 text-[11px] font-semibold text-maint-text">
                            <span className="inline-flex items-center gap-1.5">
                              <Lock className="h-3.5 w-3.5 shrink-0" />
                              Kurang dari 24 jam — Hanya dapat dibatalkan oleh Owner
                            </span>
                          </div>
                        )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === "PROFILE" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)]">
              <h2 className="text-lg font-extrabold text-ink">
                Profil Pelanggan ({profile.code})
              </h2>
              <p className="mt-1 text-xs text-ink-secondary">
                Username login: <strong>@{profile.username}</strong>
              </p>

              <form
                onSubmit={(e) => void handleSaveProfile(e)}
                className="mt-5 space-y-4"
              >
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">
                    Nama Lengkap <span className="text-danger">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={profName}
                    onChange={(e) => setProfName(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-line-input px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">
                    Nomor WhatsApp / HP <span className="text-danger">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    minLength={9}
                    value={profPhone}
                    onChange={(e) => setProfPhone(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-line-input px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">
                    Alamat (Opsional)
                  </label>
                  <input
                    type="text"
                    value={profAddr}
                    onChange={(e) => setProfAddr(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-line-input px-3.5 text-sm"
                  />
                </div>
                <Button type="submit" loading={profSaving}>
                  Simpan Profil
                </Button>
              </form>
            </div>

            <div className="rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)]">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-brand" />
                <h2 className="text-lg font-extrabold text-ink">Ganti Password</h2>
              </div>
              <form
                onSubmit={(e) => void handleChangePassword(e)}
                className="mt-5 space-y-4"
              >
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">
                    Password Saat Ini <span className="text-danger">*</span>
                  </label>
                  <input
                    type="password"
                    required
                    value={currPw}
                    onChange={(e) => setCurrPw(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-line-input px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">
                    Password Baru <span className="text-danger">*</span>
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-line-input px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">
                    Konfirmasi Password Baru <span className="text-danger">*</span>
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confPw}
                    onChange={(e) => setConfPw(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-line-input px-3.5 text-sm"
                  />
                </div>
                <Button type="submit" variant="outline-green" loading={pwSaving}>
                  Perbarui Password
                </Button>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* Request Cancel Booking Modal */}
      <Modal
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        title={`Ajukan Pembatalan ${cancelTarget?.code ?? ""}`}
        maxWidthClass="max-w-md"
      >
        {cancelTarget && (
          <form onSubmit={(e) => void handleCancelBooking(e)} className="space-y-4">
            <div className="rounded-xl border border-rented-border bg-rented-bg/40 p-3.5 text-xs space-y-1">
              <div className="font-extrabold text-danger">
                {cancelTarget.table.name} •{" "}
                {formatHariTanggalWITA(cancelTarget.startTime)}
              </div>
              <div className="text-ink">
                Pukul {formatJamWITA(cancelTarget.startTime)} –{" "}
                {formatJamWITA(cancelTarget.endTime)} WITA (
                {formatDurasi(cancelTarget.durationMinutes)})
              </div>
            </div>

            <p className="text-xs leading-relaxed text-ink-secondary">
              Pengajuan akan ditinjau oleh staf / Owner. Setelah disetujui, reservasi dan tagihan akan dibatalkan otomatis.
            </p>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink">
                Alasan Pengajuan Pembatalan <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                required
                minLength={3}
                placeholder="Contoh: Perubahan rencana / ganti hari bermain"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCancelTarget(null)}>
                Kembali
              </Button>
              <Button type="submit" variant="danger" loading={cancelSubmitting}>
                Kirim Pengajuan Batal
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
