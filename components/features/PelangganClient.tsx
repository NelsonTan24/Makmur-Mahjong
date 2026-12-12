"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, Users, MessageCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, Pagination } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import {
  formatDurasi,
  formatJamWITA,
  formatRupiah,
  formatTanggalWITA,
  normalizePhone,
} from "@/lib/format";
import { can, type RoleType } from "@/lib/auth/permissions";

export interface CustomerRow {
  id: string;
  code: string;
  fullName: string;
  phone: string;
  phoneNormalized: string;
  address: string | null;
  notes: string | null;
  totalVisits: number;
}

interface CustomerHistory {
  id: string;
  code: string;
  fullName: string;
  phone: string;
  address: string | null;
  totalVisits: number;
  totalSpend: number;
  reservations: Array<{
    id: string;
    code: string;
    startTime: string;
    endTime: string;
    durationMinutes: number;
    status: string;
    estimatedTotal: number;
    table: { name: string };
    transaction: {
      code: string;
      status: string;
      totalAmount: number;
    } | null;
  }>;
}

export function PelangganClient({
  initialCustomers,
  initialTotal,
  userRole,
}: {
  initialCustomers: CustomerRow[];
  initialTotal: number;
  userRole: RoleType;
}) {
  const { showToast } = useToast();
  const [customers, setCustomers] = useState<CustomerRow[]>(initialCustomers);
  const [totalItems, setTotalItems] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [query, setQuery] = useState("");

  // Form Tambah Pelanggan
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Riwayat Drawer/Modal
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState<CustomerHistory | null>(null);

  const canDelete = can(userRole, "customer:delete");

  const fetchCustomers = useCallback(async () => {
    const params = new URLSearchParams({
      q: query,
      page: String(page),
    });
    const res = await fetch(`/api/customers?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const json = (await res.json()) as {
        customers: CustomerRow[];
        pagination: { totalItems: number; totalPages: number };
      };
      setCustomers(json.customers);
      setTotalItems(json.pagination.totalItems);
      setTotalPages(json.pagination.totalPages);
    }
  }, [query, page]);

  useEffect(() => {
    void fetchCustomers();
  }, [fetchCustomers]);

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          phone,
          address: address.trim() || null,
        }),
      });
      const json = (await res.json()) as { error?: string; customer?: CustomerRow };
      if (!res.ok) {
        showToast(json.error ?? "Gagal menambah pelanggan.", "error");
        return;
      }
      showToast(
        `Pelanggan ${json.customer?.fullName ?? ""} berhasil disimpan.`,
        "success"
      );
      setFullName("");
      setPhone("");
      setAddress("");
      await fetchCustomers();
    } finally {
      setSubmitting(false);
    }
  };

  const openHistory = async (custId: string) => {
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryData(null);
    try {
      const res = await fetch(`/api/customers/${custId}/history`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as { customer: CustomerHistory };
        setHistoryData(json.customer);
      }
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleDeleteCustomer = async (c: CustomerRow) => {
    const res = await fetch(`/api/customers/${c.id}`, { method: "DELETE" });
    if (res.ok) {
      showToast(`Pelanggan ${c.fullName} dihapus.`, "success");
      await fetchCustomers();
    } else {
      showToast("Gagal menghapus pelanggan.", "error");
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left Table Section (Frame 08) */}
      <section className="xl:col-span-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              placeholder="Cari nama atau nomor HP pelanggan..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface pl-10 pr-4 text-xs font-medium text-ink focus:border-brand focus:outline-none"
            />
          </div>
          <div className="text-xs font-bold text-ink-secondary">
            Total: <span className="text-ink">{totalItems} Pelanggan Terdaftar</span>
          </div>
        </div>

        <div className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)] space-y-4">
          {customers.length === 0 ? (
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              title="Belum ada data pelanggan"
              description="Tambahkan pelanggan baru menggunakan formulir di sebelah kanan."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line-subtle bg-muted text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                    <th className="px-3 py-3">ID &amp; Nama</th>
                    <th className="px-3 py-3">No. Telepon</th>
                    <th className="px-3 py-3">Alamat (Opsional)</th>
                    <th className="px-3 py-3 text-right">Total Sewa</th>
                    <th className="px-3 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle">
                  {customers.map((c) => {
                    const wa = normalizePhone(c.phone).waNumber;
                    return (
                      <tr key={c.id} className="hover:bg-muted/50">
                        <td className="px-3 py-3.5">
                          <div className="font-bold text-ink">{c.fullName}</div>
                          <div className="mt-0.5 text-[11px] font-semibold text-ink-muted">
                            {c.code}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 font-semibold text-ink whitespace-nowrap">
                          {c.phone}
                        </td>
                        <td className="px-3 py-3.5">
                          {c.address ? (
                            <span className="font-medium text-ink">
                              {c.address}
                            </span>
                          ) : (
                            <span className="italic text-ink-muted">
                              Tidak diisi
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-right font-extrabold text-ink whitespace-nowrap">
                          {c.totalVisits} Kali
                        </td>
                        <td className="px-3 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void openHistory(c.id)}
                            >
                              Riwayat
                            </Button>
                            <a
                              href={`https://wa.me/${wa}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Chat WhatsApp ${c.fullName}`}
                              aria-label={`Chat WhatsApp ${c.fullName}`}
                              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-avail-border bg-surface text-avail-border hover:bg-avail-bg"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                            {canDelete && (
                              <button
                                type="button"
                                title="Hapus pelanggan"
                                aria-label={`Hapus ${c.fullName}`}
                                onClick={() => void handleDeleteCustomer(c)}
                                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-line-input bg-surface text-ink-muted hover:border-rented-border hover:bg-rented-bg hover:text-danger"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={totalItems}
            onPageChange={setPage}
          />
        </div>
      </section>

      {/* Right Add Customer Card (Frame 08) */}
      <section className="xl:col-span-4">
        <div className="rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)]">
          <h2 className="text-lg font-extrabold text-ink">Tambah Pelanggan Baru</h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Cukup masukkan nama dan nomor HP. Alamat boleh dikosongkan.
          </p>

          <form onSubmit={(e) => void handleAddCustomer(e)} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink">
                Nama Lengkap Pelanggan <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                required
                minLength={2}
                placeholder="Contoh: Ko Hendra Wijaya"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink">
                Nomor Telepon / WhatsApp <span className="text-danger">*</span>
              </label>
              <input
                type="tel"
                required
                minLength={9}
                placeholder="Contoh: 0812-XXXX-XXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center gap-2">
                <label className="text-xs font-bold text-ink">Alamat</label>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-ink-secondary">
                  Opsional • Boleh Kosong
                </span>
              </div>
              <textarea
                rows={3}
                placeholder="Masukkan alamat jika pelanggan bersedia (tidak wajib)..."
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-xl border border-line-input bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
              />
            </div>

            <Button type="submit" fullWidth loading={submitting}>
              + Simpan Data Pelanggan
            </Button>
          </form>
        </div>
      </section>

      {/* Modal: Riwayat Sewa Pelanggan */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title={`Riwayat Sewa — ${historyData?.fullName ?? "Memuat..."}`}
        maxWidthClass="max-w-xl"
      >
        {historyLoading || !historyData ? (
          <p className="py-6 text-center text-xs text-ink-secondary">
            Memuat riwayat kunjungan pelanggan...
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 rounded-xl border border-line-subtle bg-muted p-3.5 text-xs">
              <div>
                <div className="text-ink-secondary">Nomor HP</div>
                <div className="mt-0.5 font-bold text-ink">
                  {historyData.phone}
                </div>
              </div>
              <div>
                <div className="text-ink-secondary">Total Kunjungan</div>
                <div className="mt-0.5 font-extrabold text-brand">
                  {historyData.totalVisits} Kali
                </div>
              </div>
              <div>
                <div className="text-ink-secondary">Total Belanja</div>
                <div className="mt-0.5 font-extrabold text-avail-border">
                  {formatRupiah(historyData.totalSpend)}
                </div>
              </div>
            </div>

            {historyData.reservations.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-secondary">
                Belum ada riwayat pemesanan meja.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-line-subtle rounded-xl border border-line-subtle">
                {historyData.reservations.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between px-3.5 py-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-ink">
                        {r.code} • {r.table.name} ({formatDurasi(r.durationMinutes)})
                      </div>
                      <div className="text-ink-secondary">
                        {formatTanggalWITA(r.startTime)} •{" "}
                        {formatJamWITA(r.startTime)}–{formatJamWITA(r.endTime)} WITA
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-extrabold text-ink">
                        {formatRupiah(
                          r.transaction?.totalAmount ?? r.estimatedTotal
                        )}
                      </div>
                      <Badge
                        tone={
                          r.transaction?.status === "PAID"
                            ? "green"
                            : r.status === "CANCELLED"
                              ? "red"
                              : "amber"
                        }
                        className="mt-1"
                      >
                        {r.transaction?.status === "PAID"
                          ? "Lunas"
                          : r.status === "CANCELLED"
                            ? "Dibatalkan"
                            : "Belum Lunas"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
