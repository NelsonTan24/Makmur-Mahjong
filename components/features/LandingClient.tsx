"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck2,
  Clock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  LogIn,
  Wrench,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import { clsx } from "clsx";
import { MakmurLogo } from "@/components/ui/MakmurLogo";
import { LiveClockWITA } from "@/components/ui/LiveClockWITA";
import { Badge } from "@/components/ui/Card";
import { formatJamWITA, formatRupiah } from "@/lib/format";
import type { PublicAvailabilityPayload } from "@/lib/services/portal-service";

interface LandingUserSummary {
  fullName: string;
  role: string;
}

export function LandingClient({
  initialData,
  currentUser,
}: {
  initialData: PublicAvailabilityPayload;
  currentUser: LandingUserSummary | null;
}) {
  const [data, setData] = useState<PublicAvailabilityPayload>(initialData);
  const [refreshing, setRefreshing] = useState(false);

  const refreshAvailability = useCallback(async () => {
    try {
      setRefreshing(true);
      const res = await fetch("/api/portal/availability", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as PublicAvailabilityPayload;
        setData(json);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      void refreshAvailability();
    }, 30_000);
    return () => clearInterval(id);
  }, [refreshAvailability]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-sidebar-border/40 bg-sidebar felt-texture text-surface shadow-[0_4px_14px_rgba(20,69,47,0.18)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <Link
            href="/"
            className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream"
          >
            <MakmurLogo />
          </Link>

          <nav
            aria-label="Navigasi Beranda"
            className="hidden lg:flex items-center gap-6 text-sm font-semibold text-surface/85"
          >
            <a href="#ketersediaan" className="hover:text-cream transition-colors">
              Ketersediaan Meja
            </a>
            <a href="#tarif" className="hover:text-cream transition-colors">
              Tarif &amp; Promo
            </a>
            <a href="#keunggulan" className="hover:text-cream transition-colors">
              Fasilitas &amp; Layanan
            </a>
            <a href="#lokasi" className="hover:text-cream transition-colors">
              Lokasi &amp; Jam
            </a>
          </nav>

          <div className="flex flex-wrap items-center gap-2.5">
            {currentUser ? (
              <Link
                href="/dashboard"
                className="tile-btn inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-cream px-4 py-2 text-xs font-extrabold text-brand shadow-[0_3px_0_#D9C68A] hover:brightness-95"
              >
                Buka Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <Link
                href="/login"
                className="tile-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-cream px-4 py-2 text-xs font-extrabold text-brand shadow-[0_3px_0_#D9C68A] hover:brightness-95"
              >
                <LogIn className="h-3.5 w-3.5" />
                Masuk Sistem
              </Link>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero Felt-Green Board */}
        <section className="mx-auto max-w-7xl px-4 pt-8 pb-10 sm:px-8 sm:pt-12">
          <div className="grid gap-8 rounded-3xl border border-sidebar-border bg-sidebar felt-texture p-6 text-surface shadow-[var(--shadow-modal)] sm:p-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-sidebar-border bg-sidebar-card px-3.5 py-1.5 text-xs font-bold text-cream">
                <MapPin className="h-3.5 w-3.5" />
                Hotel Makmur, Jl. J. Sudirman — Tarakan
              </div>

              <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-[42px]">
                Ruang Bermain Mahjong Nyaman dengan{" "}
                <span className="text-cream">Ketersediaan Live 8 Meja</span>
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-surface/85 sm:text-base">
                Pantau ketersediaan seluruh 8 meja Mahjong di Hotel Makmur Tarakan secara langsung, nikmati tarif hemat Happy Hour Rp30.000/jam pada hari kerja, dan bermain nyaman bersama Game Master kami.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#ketersediaan"
                  className="tile-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-cream px-6 py-3 text-sm font-extrabold text-brand shadow-[0_4px_0_#D9C68A] hover:brightness-95"
                >
                  <CalendarCheck2 className="h-4 w-4" />
                  Lihat Meja Tersedia
                </a>
                <Link
                  href={currentUser ? "/dashboard" : "/login"}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-sidebar-border bg-sidebar-card px-5 py-3 text-sm font-bold text-surface hover:bg-brand-hover transition-colors"
                >
                  <LogIn className="h-4 w-4" />
                  {currentUser ? "Buka Dashboard Staf" : "Masuk Sistem Internal"}
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-2 text-xs font-semibold text-surface/80">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-cream" />
                  Jadwal Terkelola Anti Double Booking
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-cream" />
                  Game Master Siap Bantu Pemula
                </span>
              </div>
            </div>

            {/* Right Elevated Live Status Tile */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-line-subtle bg-surface p-6 text-ink shadow-[var(--shadow-floating)] space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-line-subtle pb-3">
                  <div>
                    <div className="text-xs font-bold text-ink-secondary">
                      Status Meja Saat Ini
                    </div>
                    <div className="mt-0.5 text-2xl font-extrabold text-avail-border tabular-nums">
                      {data.summary.availableCount} / {data.summary.totalTables} Meja Tersedia
                    </div>
                  </div>
                  <div className="rounded-xl bg-muted px-3 py-2 text-right">
                    <LiveClockWITA initialServerTimeMs={data.serverTimeMs} />
                  </div>
                </div>

                {data.happyHourActive ? (
                  <div className="rounded-xl border border-cream-border/70 bg-cream p-3.5 text-xs">
                    <div className="flex items-center justify-between font-extrabold text-brand">
                      <span className="inline-flex items-center gap-1.5">
                        <Star className="h-3.5 w-3.5" />
                        HAPPY HOUR AKTIF SEKARANG
                      </span>
                      <span className="rounded-md bg-danger px-2 py-0.5 text-surface">
                        {formatRupiah(data.settings.happyHourRate)}/jam
                      </span>
                    </div>
                    <p className="mt-1 text-ink-secondary">
                      Tarif hemat berlaku Senin–Jumat pukul{" "}
                      {data.settings.happyHourStart.replace(":", ".")}–
                      {data.settings.happyHourEnd.replace(":", ".")} WITA.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-line-subtle bg-muted p-3.5 text-xs">
                    <div className="flex items-center justify-between font-extrabold text-ink">
                      <span>Tarif Berlaku Saat Ini</span>
                      <span className="text-brand">
                        {formatRupiah(data.settings.regularRate)}/jam
                      </span>
                    </div>
                    <p className="mt-1 text-ink-secondary">
                      Happy Hour Rp30.000/jam tersedia Senin–Jumat 10.00–17.00 WITA.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-line-subtle bg-muted p-3">
                    <div className="font-semibold text-ink-secondary">Senin – Jumat</div>
                    <div className="mt-0.5 font-extrabold text-ink">
                      {data.settings.weekdayOpen.replace(":", ".")} –{" "}
                      {data.settings.weekdayClose.replace(":", ".")} WITA
                    </div>
                  </div>
                  <div className="rounded-xl border border-line-subtle bg-muted p-3">
                    <div className="font-semibold text-ink-secondary">Sabtu – Minggu</div>
                    <div className="mt-0.5 font-extrabold text-ink">
                      {data.settings.weekendOpen.replace(":", ".")} –{" "}
                      {data.settings.weekendClose.replace(":", ".")} WITA
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Live 8-Table Grid (Privacy-Safe) */}
        <section id="ketersediaan" className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-ink">
                Ketersediaan 8 Meja Mahjong (Live)
              </h2>
              <p className="mt-1 text-sm text-ink-secondary">
                Pantau status meja kosong, sedang digunakan, atau dalam perawatan secara real-time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshAvailability()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line-input bg-surface px-3.5 text-xs font-bold text-ink hover:bg-muted"
            >
              <RefreshCw className={clsx("h-3.5 w-3.5", refreshing && "animate-spin")} />
              Perbarui Status
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {data.tables.map((table) => (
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
                      <Badge tone="red">
                        <Clock className="h-3 w-3" />
                        DIGUNAKAN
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

                  <div className="mt-3 rounded-xl border border-line-subtle bg-surface p-3 text-xs shadow-[var(--shadow-flat)]">
                    {table.computedStatus === "AVAILABLE" && (
                      <>
                        <div className="font-extrabold text-ink">Siap digunakan</div>
                        <div className="mt-0.5 text-ink-secondary">
                          {data.settings.happyHourStart.replace(":", ".")}–
                          {data.settings.happyHourEnd.replace(":", ".")} Happy Hour Rp30rb
                        </div>
                      </>
                    )}
                    {table.computedStatus === "RENTED" && (
                      <>
                        <div className="font-extrabold text-ink">
                          Sedang ada sesi bermain
                        </div>
                        <div className="mt-0.5 text-ink-secondary">
                          {table.availableAfterIso
                            ? `Kosong kembali sekitar pukul ${formatJamWITA(table.availableAfterIso)} WITA`
                            : "Sedang terpakai"}
                        </div>
                      </>
                    )}
                    {table.computedStatus === "MAINTENANCE" && (
                      <>
                        <div className="font-extrabold text-ink">
                          {table.maintenanceNote || "Perawatan rutin meja"}
                        </div>
                        <div className="mt-0.5 text-ink-secondary">
                          Sementara tidak tersedia
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {currentUser && table.computedStatus === "AVAILABLE" && (
                  <div className="mt-4">
                    <Link
                      href={`/pemesanan?tableId=${table.id}`}
                      className="tile-btn tile-btn-primary inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold"
                    >
                      <CalendarCheck2 className="h-3.5 w-3.5" />
                      Catat Pemesanan
                    </Link>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>

        {/* Tarif & Promo Section */}
        <section id="tarif" className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
          <div className="mb-5">
            <h2 className="text-2xl font-extrabold tracking-tight text-ink">
              Tarif Sewa Meja Transparan
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Sistem otomatis menghitung tarif berdasarkan jam bermain WITA — termasuk sesi campuran yang melewati pukul 17.00 WITA.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-2xl border-2 border-cream-border/70 bg-cream p-6 shadow-[var(--shadow-raised)]">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-brand px-3 py-1 text-xs font-extrabold text-surface">
                  PROMO HAPPY HOUR
                </span>
                <span className="text-2xl font-extrabold text-danger">
                  {formatRupiah(data.settings.happyHourRate)} / jam
                </span>
              </div>
              <h3 className="mt-4 text-lg font-extrabold text-ink">
                Senin – Jumat, pukul {data.settings.happyHourStart.replace(":", ".")} –{" "}
                {data.settings.happyHourEnd.replace(":", ".")} WITA
              </h3>
              <p className="mt-1.5 text-sm text-ink-secondary">
                Cocok untuk sesi santai siang hari bersama teman atau komunitas. Tarif promo langsung diterapkan otomatis oleh resepsionis saat pencatatan sewa.
              </p>
            </div>

            <div className="rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)]">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-avail-badge px-3 py-1 text-xs font-extrabold text-avail-border">
                  TARIF REGULER
                </span>
                <span className="text-2xl font-extrabold text-brand">
                  {formatRupiah(data.settings.regularRate)} / jam
                </span>
              </div>
              <h3 className="mt-4 text-lg font-extrabold text-ink">
                Malam Hari (17.00–Tutup) &amp; Akhir Pekan (Sabtu–Minggu)
              </h3>
              <p className="mt-1.5 text-sm text-ink-secondary">
                Harga seragam untuk semua meja standar. Apabila bermain dari pukul 16.00 hingga 18.00 pada hari kerja, tarif dihitung campuran (1 jam promo + 1 jam reguler = Rp80.000).
              </p>
            </div>
          </div>
        </section>

        {/* Keunggulan & Fasilitas */}
        <section id="keunggulan" className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
          <div className="rounded-3xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)] sm:p-8">
            <h2 className="text-2xl font-extrabold tracking-tight text-ink">
              Fasilitas &amp; Layanan Makmur Mahjong
            </h2>
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
              {[
                {
                  step: "01",
                  title: "8 Meja Standar Berkualitas",
                  desc: "Seluruh meja terawat rapi dengan pengecekan status berkala agar kenyamanan bermain selalu terjaga.",
                },
                {
                  step: "02",
                  title: "Reservasi Anti Double Booking",
                  desc: "Jadwal dicatat oleh Kasir / Resepsionis dengan validasi otomatis sehingga tidak pernah terjadi jadwal bentrok.",
                },
                {
                  step: "03",
                  title: "Game Master & Struk Transparan",
                  desc: "Tersedia Game Master yang siap membantu pemain pemula, minuman ringan, serta struk pembayaran Tunai/Transfer yang jelas.",
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-line-subtle bg-muted p-5"
                >
                  <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-xs font-extrabold text-surface">
                    {item.step}
                  </div>
                  <h3 className="mt-3 text-base font-extrabold text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Lokasi & CTA Footer */}
        <section id="lokasi" className="mx-auto max-w-7xl px-4 py-8 pb-14 sm:px-8">
          <div className="grid grid-cols-1 gap-6 rounded-3xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)] md:grid-cols-12 md:items-center sm:p-8">
            <div className="md:col-span-8 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand">
                <MapPin className="h-4 w-4" />
                Lokasi Kami
              </div>
              <h2 className="text-xl font-extrabold text-ink sm:text-2xl">
                {data.settings.businessName} — {data.settings.businessAddress}
              </h2>
              <p className="text-sm text-ink-secondary">
                Datang langsung ke resepsionis Hotel Makmur Tarakan untuk menyewa meja atau melakukan reservasi jadwal bermain.
              </p>
              <div className="pt-2 flex flex-wrap gap-4 text-xs font-semibold text-ink">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-avail-border" />
                  Senin–Jumat: 10.00–22.00 WITA
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-avail-border" />
                  Sabtu–Minggu: 10.00–23.00 WITA
                </span>
              </div>
            </div>

            <div className="md:col-span-4 flex md:justify-end">
              <Link
                href={currentUser ? "/dashboard" : "/login"}
                className="tile-btn tile-btn-primary inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-6 text-sm font-bold"
              >
                <LogIn className="h-4 w-4" />
                {currentUser ? "Ke Dashboard Operasional" : "Masuk Sistem Internal"}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line-subtle bg-surface py-6 text-center text-xs text-ink-secondary">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 flex flex-wrap items-center justify-between gap-3">
          <span>
            &copy; {new Date().getFullYear()} Makmur Mahjong — Hotel Makmur, Tarakan (WITA / UTC+8)
          </span>
          <div className="flex items-center gap-4 font-semibold">
            <Link href={currentUser ? "/dashboard" : "/login"} className="hover:text-brand">
              {currentUser ? "Dashboard Staf" : "Login Karyawan & Pemilik"}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
