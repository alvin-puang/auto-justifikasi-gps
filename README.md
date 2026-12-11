# Template Justifikasi GPS

Mengisi otomatis kolom **JUSTIFIKASI** untuk event **Blackzone Alarm, Idle Report, Idle Time, Max Parking** di ElnusaGPS / PetrofinGPS, plus tombol cepat untuk ganti alasan, dan **pop-up + bunyi** setiap ada event baru dari 4 jenis itu (event lama tidak dimunculkan).

Alert type yang dimunculkan sebagai pop-up bisa dipilih sendiri lewat tombol **🔔 Pop-up** di kanan bawah halaman (centang → Simpan). Awalnya tidak ada yang dicentang; pilihan tersimpan di browser.

Tombol **✕** di sebelahnya mematikan semua fitur dan menghilangkannya dari halaman. Klik bookmark lagi untuk mengaktifkan. Skrip **tidak pernah menekan Simpan**: operator tetap menindaklanjuti dan submit sendiri. Event lain tidak disentuh.

## Pasang lewat bookmark (selalu versi terbaru)
1. Tampilkan bookmark bar (Ctrl+Shift+B), klik kanan → *Add page...* / *Tambah halaman*.
2. Nama: `Template Justifikasi`. URL: salin **seluruh** isi `bookmarklet.txt`.
3. Buka elnusagps.com / petrofingps.com, login, lalu klik bookmark itu sekali setiap kali halaman dibuka / di-refresh.

Bookmark mengambil skrip terbaru langsung dari GitHub setiap diklik, jadi perubahan di repo langsung terpakai (langsung, tanpa jeda).

## Pasang lewat Tampermonkey (aktif otomatis, update otomatis)
Buka https://raw.githubusercontent.com/alvin-puang/auto-justifikasi-gps/main/auto-justifikasi.user.js dengan Tampermonkey terpasang, lalu klik Install.

## Mengubah default
Edit bagian `PENGATURAN` di `auto-justifikasi.user.js`:
- `default` = alasan yang otomatis terisi
- `pilihan` = tombol cepat
- `kode` = kode alert di aplikasi (jangan diubah)
- `POPUP_AKTIF` / `POPUP_BUNYI` = nyalakan/matikan pop-up & bunyi

Teks harus sama persis dengan pilihan dropdown JUSTIFIKASI di aplikasi.
