"use client";

import React, { useState } from "react";
import { Settings, Shield, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { formatJamWITA, formatTanggalWITA } from "@/lib/format";

interface SettingsData {
  businessName: string;
  businessAddress: string;
  receiptFooter: string;
  regularRate: number;
  happyHourRate: number;
  happyHourStart: string;
  happyHourEnd: string;
  happyHourDays: string;
  weekdayOpen: string;
  weekdayClose: string;
  weekendOpen: string;
  weekendClose: string;
  minDurationMinutes: number;
  durationStepMinutes: number;
}

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  summary: string;
  createdAt: string;
  user: { fullName: string; username: string; role: string };
}

export function PengaturanClient({
  initialSettings,
  initialLogs,
}: {
  initialSettings: SettingsData;
  initialLogs: AuditRow[];
}) {
  const { showToast } = useToast();
  const [form, setForm] = useState<SettingsData>(initialSettings);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal menyimpan pengaturan.", "error");
        return;
      }
      showToast("Pengaturan operasional berhasil diperbarui.", "success");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Operational Settings Form */}
      <section className="xl:col-span-5 rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)]">
        <div className="flex items-center gap-2.5">
          <Settings className="h-5 w-5 text-brand" />
          <h2 className="text-lg font-extrabold text-ink">
            Tarif, Jam Operasional &amp; Struk
          </h2>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="mt-5 space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-bold text-ink">Nama Usaha (Struk)</label>
            <input
              type="text"
              required
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-line-input px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-ink">Alamat Usaha (Struk)</label>
            <input
              type="text"
              required
              value={form.businessAddress}
              onChange={(e) => setForm({ ...form, businessAddress: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-line-input px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-ink">Pesan Footer Struk</label>
            <input
              type="text"
              required
              value={form.receiptFooter}
              onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-line-input px-3.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-bold text-ink">Tarif Reguler (Rp/jam)</label>
              <input
                type="number"
                required
                min={10000}
                step={5000}
                value={form.regularRate}
                onChange={(e) =>
                  setForm({ ...form, regularRate: Number(e.target.value) })
                }
                className="w-full min-h-[42px] rounded-xl border border-line-input px-3.5 text-sm font-bold"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-ink">Tarif Happy Hour (Rp/jam)</label>
              <input
                type="number"
                required
                min={5000}
                step={5000}
                value={form.happyHourRate}
                onChange={(e) =>
                  setForm({ ...form, happyHourRate: Number(e.target.value) })
                }
                className="w-full min-h-[42px] rounded-xl border border-line-input px-3.5 text-sm font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-bold text-ink">Happy Hour Mulai</label>
              <input
                type="time"
                required
                value={form.happyHourStart}
                onChange={(e) => setForm({ ...form, happyHourStart: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-line-input px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-ink">Happy Hour Selesai</label>
              <input
                type="time"
                required
                value={form.happyHourEnd}
                onChange={(e) => setForm({ ...form, happyHourEnd: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-line-input px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-bold text-ink">Buka Sen–Jum</label>
              <input
                type="time"
                required
                value={form.weekdayOpen}
                onChange={(e) => setForm({ ...form, weekdayOpen: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-line-input px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-ink">Tutup Sen–Jum</label>
              <input
                type="time"
                required
                value={form.weekdayClose}
                onChange={(e) => setForm({ ...form, weekdayClose: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-line-input px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-bold text-ink">Buka Sab–Min</label>
              <input
                type="time"
                required
                value={form.weekendOpen}
                onChange={(e) => setForm({ ...form, weekendOpen: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-line-input px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-ink">Tutup Sab–Min</label>
              <input
                type="time"
                required
                value={form.weekendClose}
                onChange={(e) => setForm({ ...form, weekendClose: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-line-input px-3 text-sm"
              />
            </div>
          </div>

          <Button type="submit" fullWidth loading={saving}>
            <Save className="h-4 w-4" />
            Simpan Pengaturan
          </Button>
        </form>
      </section>

      {/* Immutable Audit Log Viewer */}
      <section className="xl:col-span-7 rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-brand" />
            <h2 className="text-lg font-extrabold text-ink">
              Audit Log Aktivitas (Read-Only)
            </h2>
          </div>
          <Badge tone="blue">Khusus Owner</Badge>
        </div>
        <p className="mt-1 text-xs text-ink-secondary">
          Setiap pembuatan reservasi, pembatalan, pelunasan, void, koreksi kas, dan perubahan akun tercatat permanen.
        </p>

        <div className="mt-4 max-h-[540px] overflow-y-auto divide-y divide-line-subtle rounded-xl border border-line-subtle">
          {initialLogs.map((log) => (
            <div key={log.id} className="px-4 py-3 text-xs hover:bg-muted/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-brand">{log.action}</span>
                <span className="text-[11px] font-medium text-ink-muted">
                  {formatTanggalWITA(log.createdAt)} • {formatJamWITA(log.createdAt)} WITA
                </span>
              </div>
              <p className="mt-1 font-medium text-ink">{log.summary}</p>
              <div className="mt-1 text-[11px] text-ink-secondary">
                Oleh: <strong>{log.user.fullName}</strong> (@{log.user.username})
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
