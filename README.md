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

## Fitur pop-up (v2.0)
- **Hilang sendiri** kalau event sudah ditindaklanjuti (status CLOSED / sudah ada hasil audit / sudah Followed Up).
- **Nanti** = pop-up muncul lagi setelah `NANTI_MENIT` (default 2 menit) jika event belum ditangani.
- **Warna bahaya**: merah = tinggi (SOS, Crash, Micro Sleep, Overspeed, dll), oranye = sedang (Idle, Parking, dll), biru = rendah (POI, Geofence, RJM). Merah selalu ditaruh paling atas.
- **Waktu tunggu** ⏱ di setiap kartu; lewat `TUNGGU_MENIT` (default 5 menit) kartu berkedip merah.
- **Notifikasi Windows/Chrome** + judul tab berkedip saat tab GPS tidak sedang dilihat. Izinkan lewat tombol di panel 🔔 Pop-up.

## v2.8: sinkron CCTV Auto Pilot (notif ADAS)

Untuk event **ADAS** Yawning, Micro Sleep, Seat-Belt, Phone, dan Smoking, tombol **"Tindak lanjuti"** di pop-up:

1. List Notifications terbuka di tab Notif ADAS, baris event diberi warna kuning, dan Show Detail terbuka.
2. CCTV Auto Pilot dimuat otomatis bila belum aktif, lalu tombol START ditekan supaya Auto Pilot memeriksa insiden yang sedang terbuka.
3. Keputusan **TRUE / FALSE tetap dipilih user** di panel Auto Pilot. Mode DRY-RUN / LIVE dan aturan Auto Pilot tidak diubah.

Bisa dimatikan di pengaturan (⚙ di gear pop-up): hilangkan centang "Notif ADAS … langsung dijalankan di CCTV Auto Pilot".

## v2.9: rentang jam pop-up (Start Time / End Time)

Di pengaturan pop-up ada isian **Start Time** dan **End Time**. Pop-up hanya muncul untuk event yang Start Alert-nya berada di rentang jam itu (contoh 06:00–18:00, atau shift malam 22:00–06:00). Kosongkan (tombol Hapus) supaya pop-up muncul sepanjang hari. Rentang jam yang aktif tampil di tombol gear.

## v2.13: Start Time / End Time pakai kalender

Start Time dan End Time di pengaturan sekarang memakai kalender tanggal + jam (seperti filter di List Notifications). Pop-up hanya muncul untuk event yang Start Alert-nya di antara kedua waktu itu. Salah satu boleh dikosongkan (misalnya hanya Start Time = mulai dari waktu itu). Tombol Hapus = semua waktu.
