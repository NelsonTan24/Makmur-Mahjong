# Sistem Internal & Portal Booking Makmur Mahjong

Aplikasi manajemen penyewaan meja Mahjong dan portal booking pelanggan untuk **Makmur Mahjong — Hotel Makmur, Jl. J. Sudirman, Tarakan** (WITA / UTC+8).

## Halaman Utama
- **Landing Page Publik (`/`):** Informasi tarif & promo Happy Hour, jam operasional, dan status live 8 meja Mahjong.
- **Pendaftaran Pelanggan (`/signup`):** Pendaftaran akun mandiri (`CUSTOMER`) dengan nomor WhatsApp & username.
- **Login Terpadu (`/login`):** Autentikasi dengan username atau nomor HP untuk Pelanggan maupun Staf (Owner, Manajer, Kasir, Game Master).
- **Portal Booking Pelanggan (`/booking`):** Pemesanan meja anti double booking, riwayat booking, pembatalan, dan pengaturan profil.
- **Dashboard & Operasional Internal (`/dashboard`, `/pemesanan`, `/transaksi`, `/buku-kas`, `/pelanggan`, `/pengguna`, `/laporan`, `/pengaturan`):** Dilindungi RBAC 3 lapis.

## Akun Demo (Seed)
| Role | Username | Password | Status |
|------|----------|----------|--------|
| Owner / Pemilik | `hendra` | `makmur123` | Aktif (akses penuh) |
| Kasir / Resepsionis | `budi` | `makmur123` | Aktif (tanpa Buku Kas/Pengguna/Pengaturan) |
| Pelanggan (Customer) | `melani` | `makmur123` | Aktif (Portal Booking `/booking`) |
| Kasir / Resepsionis | `sari` | `makmur123` | Nonaktif (login diblokir) |

## Menjalankan Lokal
```bash
pnpm install
pnpm db:push
pnpm db:seed
pnpm dev
```

## Pengujian & Quality Gate
```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```
