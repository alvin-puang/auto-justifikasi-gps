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


## v2.15: klik nopol → Vehicle List GPS

Klik kotak nopol hitam di pop-up: **Vehicle List GPS** tetap menampilkan semua kendaraan, grup kendaraan itu dibuka, barisnya digulir ke tengah dan dipilih (seperti diklik manual), peta fokus ke kendaraan, dan info kendaraan terbuka. (Sejak v2.17; sebelumnya daftar difilter jadi 1 nopol.)

## v2.16: hasil review

- Event dipantau langsung setiap kali daftar notifikasi aplikasi berubah (bukan hanya tiap 2 detik), jadi tidak ada yang terlewat walau notifikasi ramai atau tab sedang tidak dilihat. Diuji: 23 dari 23 event baru tertangkap dalam 51 detik.
- Pop-up disembunyikan sementara saat List Notifications, Show Detail, atau form eskalasi terbuka, supaya tidak menutupi isinya. Muncul lagi setelah ditutup.
- Klik nopol juga berfungsi untuk nopol berakhiran "- GPS".
- Versi Tampermonkey (@version) disamakan supaya update otomatis jalan.

## v2.18: urutan pop-up

Pop-up diurutkan menurut waktu event: **terbaru paling atas, terlama paling bawah** (sebelumnya event berbahaya didahulukan). Warna tingkat bahaya tetap ada. Kartu yang tampil penuh adalah event terbaru, atau kartu yang terakhir diklik.

## v2.19: warna sesuai level SLA

| Level | Warna | Event |
|---|---|---|
| SUPER HIGH | merah tua | Micro Sleep, Yawning, Over Driving |
| HIGH | merah | Merokok, Black Zone, Telepon, Overspeed, Overspeed Instant |
| MEDIUM | kuning | Seatbelt, Parking / Max Parking |
| PRIORITY | hijau | Idling (Idle Report), Idle Time |
| (di luar tabel) | biru | event lain |

Nama level tampil kecil di sebelah judul pop-up. Ubah daftar `LEVEL` di bagian PENGATURAN skrip bila tabelnya berubah.

## v2.20: hitung mundur SLA + pilihan awal tabel SLA

- Setiap pop-up menampilkan hitung mundur SLA dari waktu event (Start Alert): "⏱ sisa 0:54". Lewat SLA: "⚠ lewat 0:21", kartu berkedip merah. SLA per event diatur di `SLA_MENIT` (event di luar tabel: 5 menit).
- Pilihan alert awal = 12 kode event tabel SLA. Pengaturan yang masih kosong otomatis diisi sekali. Tombol **Tabel SLA** di pengaturan mengembalikan pilihan ke standar ini.

## v2.21: rekap Excel

Setiap event yang muncul sebagai pop-up dicatat di browser ini (disimpan 7 hari). Di pengaturan pop-up bagian **📊 Rekap Excel**, pilih tanggal di kalender dan shift (Shift 1 / 2 / 3 / Semua shift), lalu klik **Download Rekap Excel**. Shift 3 dihitung mulai 23.00 di tanggal yang dipilih sampai 07.00 esok harinya. Isi file:

- **Ringkasan**: per shift dan per event: total, Dalam SLA, Lewat SLA, Belum ditindaklanjuti, % Dalam SLA, rata-rata respons.
- **Detail**: satu baris per event: waktu event, nopol, event, level, SLA, waktu muncul, waktu ditindaklanjuti, cara, lama respons, status, alamat.

Lama respons dihitung dari waktu event sampai klik "Tindak lanjuti", atau sampai event terdeteksi selesai bila ditangani tanpa lewat pop-up. Pembagian shift diatur di `SHIFT`: Shift 1 07:00–15:00, Shift 2 15:00–23:00, Shift 3 23:00–07:00.

## v2.24: zona waktu WIB / WITA / WIT

- Jam dari server tanpa zona (mis. "2026-12-12 06:43:19") kini selalu dibaca sebagai WIB, jadi hitung mundur SLA tetap benar walau jam komputer diatur ke WITA/WIT.
- Di bagian Rekap Excel ada dua pilihan (v2.25):
  - **Jadwal shift**: zona jam shift (07–15, 15–23, 23–07). Contoh WIB.
  - **Tampilkan jam**: zona untuk jam di pop-up dan di file Excel. Contoh WITA.
  - Dengan jadwal WIB dan tampilan WITA, Shift 1 = 07:00–15:00 WIB = 08:00–16:00 WITA.

## v2.26: fokus 1 pop-up saat klik nopol

Klik nopol hitam: hanya pop-up itu yang tampil (kartu lain disembunyikan sementara) dan kendaraan dibuka di Vehicle List GPS. Tindak lanjuti, Nanti, dan ✕ tetap berfungsi; setelah salah satunya diklik, atau klik **Tampilkan semua** di bar atas, semua kartu muncul lagi. Event baru tetap dihitung di bar atas selama mode fokus.

## v2.27: arahkan kursor = buka di Vehicle List

Arahkan kursor ke pop-up dan diamkan sekitar 0,6 detik: kendaraannya langsung dibuka di Vehicle List GPS (tanpa mode fokus). Kendaraan yang sama tidak dibuka ulang berkali-kali. Bisa dimatikan di pengaturan (centang "Arahkan kursor ke pop-up …").

## v2.28: kondisi bucket di pop-up

Di bawah nama alert tampil bucket kendaraan dari Vehicle List GPS (mis. Muatan / Kosong / Bongkar / Di Depot) dengan warna bucket-nya. Untuk notif ADAS, bucket dicari lewat nopol kendaraan GPS-nya. Bila kendaraan belum dimasukkan ke bucket tampil "Belum ada bucket". Ikut berubah otomatis bila bucket diganti.

## v2.29: event Open saat aktif + tanda berulang

- Saat bookmark diklik (mis. setelah refresh atau ganti shift), event yang **masih Open dan belum ditangani** sejak awal shift berjalan (minimal 60 menit ke belakang) langsung dimunculkan. Event yang sudah CLOSED / sudah ada hasil audit tidak dimunculkan.
- Kendaraan + event yang sama muncul **3x dalam 15 menit** ditandai "🔁 3x/15m", garis kuning di kartu, dan baris "BERULANG …", disertai bunyi ganda. Ubah `ULANG_JUMLAH` / `ULANG_MENIT` di PENGATURAN bila perlu.

## v2.31: lebih cepat
- Buka Vehicle List lebih cepat: jeda tunggu dipangkas (cek setiap 40 ms, tidak ada lagi jeda tetap 0,5–0,6 detik).
- CCTV Auto Pilot diunduh di belakang 4 detik setelah aktif, jadi saat Tindak lanjuti event ADAS panelnya langsung muncul.
- Timer SLA hanya mengganti angka setiap detik, kartu tidak digambar ulang, sehingga halaman lebih ringan saat banyak pop-up.

## Cek Power Cut Alarm (bookmark terpisah)

Menandai setiap alarm **Power Cut** sebagai TRUE / FALSE berdasarkan data Track Replay kendaraan. Hanya membaca data, tidak mengisi atau menyimpan apa pun di sistem.

Pasang: buat bookmark baru, nama `Cek Power Cut`, URL = seluruh isi `bookmarklet-powercut.txt`. Klik di elnusagps.com setelah login. Skrip `powercut-check.js` diambil langsung dari GitHub setiap diklik.

### Hasil
- **TRUE**: posisi bergeser ≥ 500 m atau kecepatan ≥ 10 km/j selama power terputus.
- **FALSE**: kendaraan diam sampai power kembali, masih diam sampai sekarang, atau ada di depot/garasi.
- **TUNGGU**: alarm < 15 menit lalu, belum ada data lanjutan.
- **CEK**: tidak ada data sama sekali setelah power putus (di luar depot), cek manual.

Setiap alarm dinilai sendiri. Alarm truk yang sama dalam 30 menit digabung jadi satu baris (kolom **Jml**) dan baris itu memakai hasil terburuk.

### Fitur
- **Rentang tanggal**: kolom *Dari* / *s/d*, atau centang *sekarang*. Default hari ini 00:00 sampai sekarang. Data dari Alert History (tidak terbatas notifikasi terakhir).
- **Cek otomatis** tiap 3 menit. Kalau muncul TRUE / CEK baru: bar merah di panel, bunyi notifikasi, judul tab diberi ⚠, dan notifikasi Chrome (kalau diizinkan). Alarm yang sudah ada saat bookmark diklik tidak dimunculkan.
- **Replay**: membuka Track Replay kendaraan itu langsung di jam kejadian (15 menit sebelum sampai ±1 jam sesudah). Kalau jamnya belum terisi, klik bookmark sekali lagi di halaman Track Replay itu.
- **Lokasi depot/garasi** ditandai dari data POI.
- **📋 Salin WA**: ringkasan TRUE dan CEK siap ditempel ke WhatsApp.
- **⬇ Excel**: unduh semua hasil sebagai CSV.
- **Sembunyikan FALSE**, panel bisa digeser (seret judul) dan diubah ukurannya (pojok kanan bawah).

Angka-angka di atas bisa diubah di bagian `PENGATURAN` di awal `powercut-check.js`.
