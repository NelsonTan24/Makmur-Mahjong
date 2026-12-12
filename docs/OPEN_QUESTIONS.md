# Pertanyaan Terbuka untuk Owner — Makmur Mahjong

Dokumen ini mencatat pertanyaan bisnis dari `Assets/TODO_MAKMUR_MAHJONG.md` beserta asumsi default yang diterapkan saat ini agar sistem dapat langsung digunakan.

| # | Pertanyaan | Asumsi Default yang Diterapkan |
|---|-----------|--------------------------------|
| 1 | Apakah perlu role **Manajer** dan **Game Master**, atau cukup Owner + Kasir? | Sistem mendukung 4 role (`OWNER`, `MANAGER`, `CASHIER`, `GAME_MASTER`). Seed awal membuat akun Owner (`hendra`) dan Kasir (`budi`, `sari`), dan Owner dapat membuat akun Manajer/Game Master kapan saja. |
| 2 | Durasi minimum dan kelipatan sewa (30 menit atau 1 jam)? | Minimum 1 jam untuk booking awal dengan opsi kelipatan 30 menit (1, 1.5, 2, 2.5, 3, 4, 5 jam) dan perpanjangan mulai 30 menit. Dapat diubah di Pengaturan. |
| 3 | Aturan **DP/pembayaran sebagian** dan kebijakan **pembatalan/refund**? | Pembayaran saat ini bersifat penuh (`Belum Lunas -> Lunas`). Transaksi lunas dikoreksi lewat mekanisme `Void` (Owner/Manajer) yang mencatat pembalikan di Buku Kas. |
| 4 | Apakah ada **penjualan minuman/snack** per transaksi, atau hanya di Buku Kas? | Kedua jalur tersedia: opsi tambahan minuman/snack saat pelunasan transaksi, serta pencatatan langsung di Buku Kas (`Penjualan Minuman / Snack`). |
| 5 | Perlu **pajak/service charge** di struk? | Tidak diterapkan (0%) sesuai contoh struk pada desain 04B/04C. |
| 6 | Printer struk apa (thermal 58mm/80mm, USB/Bluetooth)? | Stylesheet `@media print` diatur untuk lebar thermal `80mm` (kompatibel 58–80mm) via `window.print()`. |
| 7 | Apakah **Sabtu–Minggu** tanpa Happy Hour? | Ya, Happy Hour hanya aktif Senin–Jumat pukul 10.00–17.00 WITA. Sabtu–Minggu menerapkan tarif Reguler Rp50.000/jam sepanjang hari. |
| 8 | Perlu integrasi **WhatsApp** untuk pengingat booking? | Tersedia tautan cepat `wa.me` untuk mengirim struk ke pelanggan dan chat langsung dari Data Pelanggan (tanpa API berbayar pihak ketiga). |
| 9 | Jumlah meja bisa bertambah? Tarif per meja bisa berbeda? | Ya, Owner dapat menambah meja baru melalui modal **+ Kelola Meja** di Dashboard dan menetapkan tarif per jam masing-masing meja. |
| 10 | Hosting dan kebijakan backup? | Aplikasi siap berjalan lokal/VPS maupun cloud dengan database SQLite (`prisma/dev.db`) yang mudah di-backup atau dimigrasi ke PostgreSQL. |
