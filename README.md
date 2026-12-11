# Template Justifikasi GPS

Mengisi otomatis kolom **JUSTIFIKASI** untuk event **Blackzone Alarm, Idle Report, Idle Time, Max Parking** di ElnusaGPS / PetrofinGPS, plus tombol cepat untuk ganti alasan. Skrip **tidak pernah menekan Simpan**: operator tetap menindaklanjuti dan submit sendiri. Event lain tidak disentuh.

## Pasang lewat bookmark (selalu versi terbaru)
Buka https://alvin-puang.github.io/auto-justifikasi-gps/ lalu seret tombol **Template Justifikasi** ke bookmark bar.
Klik bookmark itu sekali setiap kali aplikasi GPS dibuka / di-refresh.

Atau buat bookmark manual dengan URL = isi `bookmarklet.txt`.

## Pasang lewat Tampermonkey (aktif otomatis, update otomatis)
Buka https://raw.githubusercontent.com/alvin-puang/auto-justifikasi-gps/main/auto-justifikasi.user.js dengan Tampermonkey terpasang, lalu klik Install.

## Mengubah default
Edit bagian `PENGATURAN` di `auto-justifikasi.user.js`:
- `default` = alasan yang otomatis terisi
- `pilihan` = tombol cepat
- `kode` = kode alert di aplikasi (jangan diubah)

Teks harus sama persis dengan pilihan dropdown JUSTIFIKASI di aplikasi.
