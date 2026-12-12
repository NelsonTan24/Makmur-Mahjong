"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CalendarCheck2,
  Clock,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { MakmurLogo } from "@/components/ui/MakmurLogo";
import { TextSizeSlider } from "@/components/ui/TextSizeSlider";
import { LiveClockWITA } from "@/components/ui/LiveClockWITA";
import { Button } from "@/components/ui/Button";

interface SignupClientProps {
  serverTimeMs: number;
  nextPath?: string;
}

export function SignupClient({ serverTimeMs, nextPath }: SignupClientProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Konfirmasi password tidak cocok.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          phone,
          username,
          address: address.trim() || null,
          password,
          confirmPassword,
        }),
      });

      const data = (await res.json()) as { error?: string; redirectTo?: string };
      if (!res.ok) {
        setError(data.error ?? "Pendaftaran gagal. Periksa kembali data Anda.");
        return;
      }

      const safeNext =
        nextPath && nextPath.startsWith("/booking")
          ? nextPath
          : (data.redirectTo ?? "/booking");
      router.push(safeNext);
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server. Coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="border-b border-line-subtle bg-surface px-4 py-3 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-ink">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line-input bg-surface px-3 py-1.5 text-xs font-bold text-brand hover:bg-avail-bg"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Beranda
            </Link>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-brand" aria-hidden="true" />
              <LiveClockWITA initialServerTimeMs={serverTimeMs} inline />
            </div>
          </div>
          <TextSizeSlider />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:py-10">
        <div className="login-board-perspective w-full max-w-[960px]">
          <div className="grid overflow-hidden rounded-3xl border border-line-subtle bg-surface shadow-[var(--shadow-modal)] md:grid-cols-12">
            {/* Left Felt Board */}
            <div className="login-board-tilt bg-sidebar felt-texture p-7 text-surface md:col-span-5 md:p-8 flex flex-col justify-between gap-5">
              <div>
                <MakmurLogo />
                <h2 className="mt-6 text-xl font-extrabold leading-snug text-surface">
                  Daftar Akun Pelanggan
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-surface/85">
                  Pesan meja Mahjong secara mandiri kapan saja, pantau slot kosong real-time, dan lihat riwayat sewa Anda dengan mudah.
                </p>

                <div className="mt-5 space-y-3 rounded-2xl border border-sidebar-border bg-sidebar-card p-4 text-xs">
                  <div className="flex items-start gap-2.5">
                    <CalendarCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-cream" />
                    <span>
                      <strong>Anti Double Booking:</strong> Jadwal langsung terkunci di server saat konfirmasi.
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cream" />
                    <span>
                      <strong>Bayar Fleksibel di Lokasi:</strong> Selesaikan pembayaran Tunai atau Transfer di kasir Hotel Makmur.
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-cream-border/70 bg-cream p-4 text-ink shadow-[0_3px_0_#D9C68A]">
                <div className="text-xs font-extrabold text-brand">
                  SUDAH PUNYA AKUN?
                </div>
                <p className="mt-1 text-xs text-ink-secondary">
                  Masuk menggunakan username atau nomor WhatsApp Anda.
                </p>
                <Link
                  href={nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login"}
                  className="mt-2.5 inline-block text-xs font-extrabold text-brand underline hover:text-brand-hover"
                >
                  Masuk ke Akun Saya &rarr;
                </Link>
              </div>
            </div>

            {/* Right Signup Form */}
            <div className="p-7 sm:p-9 md:col-span-7">
              <h1 className="text-2xl font-extrabold tracking-tight text-ink">
                Buat Akun Baru
              </h1>
              <p className="mt-1 text-sm text-ink-secondary">
                Lengkapi data di bawah ini untuk langsung melakukan booking meja.
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 rounded-xl border border-rented-border bg-rented-bg px-3.5 py-3 text-xs font-semibold text-rented-text"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-3.5">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="signup-fullname"
                      className="mb-1 block text-xs font-bold text-ink"
                    >
                      Nama Lengkap <span className="text-danger">*</span>
                    </label>
                    <input
                      id="signup-fullname"
                      type="text"
                      required
                      minLength={2}
                      placeholder="Contoh: Ko Hendra Wijaya"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="signup-phone"
                      className="mb-1 block text-xs font-bold text-ink"
                    >
                      Nomor WhatsApp / HP <span className="text-danger">*</span>
                    </label>
                    <input
                      id="signup-phone"
                      type="tel"
                      required
                      minLength={9}
                      placeholder="Contoh: 0812-3456-7890"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="signup-username"
                      className="mb-1 block text-xs font-bold text-ink"
                    >
                      Username <span className="text-danger">*</span>
                    </label>
                    <input
                      id="signup-username"
                      type="text"
                      required
                      minLength={3}
                      autoComplete="username"
                      placeholder="Contoh: hendra_tarakan"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="signup-address"
                      className="mb-1 block text-xs font-bold text-ink"
                    >
                      Alamat (Opsional)
                    </label>
                    <input
                      id="signup-address"
                      type="text"
                      placeholder="Boleh dikosongkan"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="signup-password"
                      className="mb-1 block text-xs font-bold text-ink"
                    >
                      Password <span className="text-danger">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="signup-password"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        placeholder="Minimal 6 karakter"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface pl-3.5 pr-20 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[11px] font-bold text-brand hover:bg-avail-bg"
                      >
                        {showPassword ? "Tutup" : "Lihat"}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="signup-confirm"
                      className="mb-1 block text-xs font-bold text-ink"
                    >
                      Konfirmasi Password <span className="text-danger">*</span>
                    </label>
                    <input
                      id="signup-confirm"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      placeholder="Ulangi password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  fullWidth
                  loading={loading}
                  className="mt-2"
                >
                  <UserPlus className="h-4 w-4" />
                  Buat Akun &amp; Mulai Booking
                </Button>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
