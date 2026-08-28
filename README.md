# 📡 Sistem Monitoring TVRI Satuan Transmisi Oben

**Aplikasi Monitoring Mandiri Offline**  
Mencatat, memantau, dan melaporkan operasional pemancar TVRI secara efisien tanpa koneksi internet.

![Status](https://img.shields.io/badge/status-active-brightgreen) ![Versi](https://img.shields.io/badge/version-1.0-blue) ![Lisensi](https://img.shields.io/badge/license-MIT-orange)

---

## ✨ Fitur Utama

- ⚡ **Log Harian Pemancar**  
  Input forward/reflected power, tegangan & arus 3 fasa, suhu ruang, dan operator. Sistem otomatis mengevaluasi status tegangan (BAIK/TIDAK NORMAL) dan susunan operator berdasarkan sif & kehadiran teknisi.

- 🛠️ **Gangguan & Maintenance**  
  Catat gangguan dan perawatan secara terpisah. Tampilkan riwayat lengkap dengan pencarian dan pagination.

- 📑 **Laporan Bulanan**  
  Generate laporan siap cetak (PDF) atau unduh sebagai file Excel (`.xls`) dengan kop surat TVRI dan tabel operasional yang rapi.

- 💾 **Backup & Restore**  
  Backup semua data ke file `.json` dan pulihkan kapan saja. Dukungan **auto-backup ke folder** (via File System Access API) agar data lebih aman.

- 🧠 **Penyimpanan IndexedDB**  
  Data tersimpan di IndexedDB browser—lebih tahan terhadap pembersihan cache dibanding `localStorage`.

---

## 🚀 Teknologi

| Teknologi | Keterangan |
|-----------|------------|
| HTML5     | Struktur semantik, form, tabel |
| CSS3      | Modern, responsif, print stylesheet (landscape A4) |
| JavaScript (ES6+) | Logika aplikasi, manipulasi DOM, IndexedDB wrapper |
| IndexedDB | Penyimpanan data persisten di browser |
| File System Access API | Opsional – auto backup ke folder lokal |

> ✅ Tanpa dependensi eksternal, cukup buka file `index.html` di browser.

---

## 📂 Struktur File
