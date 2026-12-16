// ==UserScript==
// @name         Template Justifikasi Otomatis - ElnusaGPS / PetrofinGPS
// @namespace    elnusagps-justifikasi
// @version      2.31
// @description  Pop-up event baru + mengisi otomatis pilihan JUSTIFIKASI untuk event Blackzone Alarm, Idle Report, Idle Time & Max Parking. Tidak pernah menekan tombol simpan: operator tetap wajib cek & submit sendiri.
// @match        https://elnusagps.com/v3/*
// @match        https://petrofingps.com/v3/*
// @run-at       document-idle
// @grant        none
// @updateURL    https://raw.githubusercontent.com/alvin-puang/auto-justifikasi-gps/main/auto-justifikasi.user.js
// @downloadURL  https://raw.githubusercontent.com/alvin-puang/auto-justifikasi-gps/main/auto-justifikasi.user.js
// ==/UserScript==

(function () {
  'use strict';
  const VERSI = '2.31';
  function toast(msg, color) {
    const t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:2147483647;background:' + (color || '#004AAD') + ';color:#fff;padding:10px 18px;border-radius:8px;font:600 14px system-ui,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.25);';
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }
  if (window.__autoJustifikasi) { toast('✓ Template Justifikasi sudah aktif'); return; }

  // ---- Zona waktu tampilan, shift & rekap (WIB/WITA/WIT). Jam dari server tanpa zona dianggap WIB.
  const ZONA = { WIB: 7, WITA: 8, WIT: 9 };
  const ZONA_KEY = 'autoJustifikasi.zona';
  let zona = localStorage.getItem(ZONA_KEY);
  if (!ZONA[zona]) { const o = -new Date().getTimezoneOffset() / 60; zona = o === 8 ? 'WITA' : o === 9 ? 'WIT' : 'WIB'; }
  const zOff = () => ZONA[zona] * 3600000;
  const zDate = (ms) => new Date(ms + zOff()); // baca dengan getUTC*()
  const zUtc = (y, mo, d, h, mi) => Date.UTC(y, mo, d, h || 0, mi || 0) - zOff(); // jam di zona terpilih -> ms
  // Zona jadwal shift (jam shift 07-15 dst. mengikuti zona ini), terpisah dari zona tampilan.
  const SZONA_KEY = 'autoJustifikasi.zonaShift';
  let zonaShift = localStorage.getItem(SZONA_KEY);
  if (!ZONA[zonaShift]) zonaShift = zona;
  const sOff = () => ZONA[zonaShift] * 3600000;
  const sDate = (ms) => new Date(ms + sOff());
  const sUtc = (y, mo, d, h, mi) => Date.UTC(y, mo, d, h || 0, mi || 0) - sOff();
  function parseWaktu(t) {
    if (t == null || t === '') return NaN;
    if (typeof t === 'number') return t;
    const s = String(t).trim();
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) return new Date(s.replace(' ', 'T') + '+07:00').getTime();
    return new Date(s).getTime();
  }

  // ================== PENGATURAN (boleh diubah) ==================
  // "default" = pilihan yang langsung terisi otomatis.
  // "pilihan" = tombol cepat yang muncul di bawah kolom justifikasi.
  // Teks HARUS sama persis dengan pilihan di dropdown JUSTIFIKASI aplikasi.
  const TEMPLATE = {
    'Blackzone Alarm': {
      kode: '351', // kode alert di aplikasi
      default: 'MACET / PERBAIKAN JALAN',
      pilihan: ['MACET / PERBAIKAN JALAN', 'Lampu merah', 'AMT IZIN ISTIRAHAT', 'MT mengalami kendala', 'GPS DELAY / MENTAL'],
    },
    'Idle Report': {
      kode: '315', // kode alert di aplikasi
      default: 'MACET / PERBAIKAN JALAN',
      pilihan: ['MACET / PERBAIKAN JALAN', 'Lampu merah', 'Gerbang tol', 'DEPOT', 'SPBU Tujuan', 'Rest area'],
    },
    'Idle Time': {
      kode: '415', // kode alert di aplikasi
      default: 'AMT IZIN ISTIRAHAT',
      pilihan: ['AMT IZIN ISTIRAHAT', 'AMT IZIN MAKAN', 'BAK/BAB', 'Rest area', 'DEPOT', 'SPBU Tujuan'],
    },
    'Max Parking': {
      kode: '313', // kode alert di aplikasi
      default: 'AMT IZIN ISTIRAHAT',
      pilihan: ['AMT IZIN ISTIRAHAT', 'MT di Pool', 'DEPOT', 'SPBU Tujuan', 'PERBAIKAN/ MENUJU BENGKEL', 'Rest area'],
    },
  };
  // Pop-up saat event baru masuk (untuk 4 event di atas)
  const POPUP_AKTIF = true;
  const POPUP_BUNYI = true; // bunyi "beep" saat pop-up muncul
  const NANTI_MENIT = 2; // tombol "Nanti": pop-up muncul lagi setelah sekian menit
  const TUNGGU_MENIT = 5; // event belum ditangani lebih dari sekian menit -> kartu berkedip
  const AWAL_MIN_MENIT = 60; // saat diaktifkan: event Open sejak awal shift berjalan (minimal 60 menit ke belakang) ikut dimunculkan
  const ULANG_JUMLAH = 3; // kendaraan + event yang sama sebanyak ini ...
  const ULANG_MENIT = 15; // ... dalam sekian menit -> ditandai "berulang"
  const NOTIF_DESKTOP = true; // notifikasi Windows/Chrome + judul tab berkedip saat tab tidak dilihat
  // Pembagian shift untuk rekap Excel (jam mulai tiap shift).
  const SHIFT = [{ nama: 'Shift 1', mulai: '07:00' }, { nama: 'Shift 2', mulai: '15:00' }, { nama: 'Shift 3', mulai: '23:00' }];
  // Level & warna pop-up mengikuti tabel SLA tindak lanjut. Kode di luar tabel = 'lain' (biru).
  const LEVEL = {
    super: { nama: 'SUPER HIGH', kode: ['402', '160', '314'] }, // Micro Sleep, Yawning, Over Driving
    high: { nama: 'HIGH', kode: ['154', '351', '151', '6', '8'] }, // Merokok, Black Zone, Telepon, Overspeed, Overspeed Instant
    medium: { nama: 'MEDIUM', kode: ['149', '313'] }, // Seatbelt, Parking / Max Parking
    priority: { nama: 'PRIORITY', kode: ['315', '415'] }, // Idling (Idle Report), Idle Time
  };
  // SLA tindak lanjut (menit) per kode alert, dihitung dari waktu event (Start Alert).
  // Event di luar tabel memakai TUNGGU_MENIT.
  const SLA_MENIT = {
    '402': 1, '160': 1, '314': 2, // Micro Sleep, Yawning, Over Driving
    '154': 2, '351': 2, '151': 3, '6': 1, '8': 3, // Merokok, Black Zone, Telepon, Overspeed, Overspeed Instant (<3)
    '149': 3, '313': 4, // Seatbelt, Parking / Max Parking
    '315': 4, '415': 7, // Idling, Idle Time (<7)
  };
  // ===============================================================

  const EVENT_NAMES = Object.keys(TEMPLATE);
  const DONE = '__autoJustifikasiDone';

  // Cari jenis event dari data alert milik komponen induk form
  // (mis. incident / closeEscalationItem). Dicocokkan lewat kode alert dulu,
  // lalu lewat teks alert sebagai cadangan.
  const TEXT_KEYS = ['alert_text', 'alertLabel', 'alarm_name', 'alert_name', 'title'];
  function eventFromAlertObject(obj) {
    const codes = [];
    if (obj.alert != null && typeof obj.alert !== 'object') codes.push(String(obj.alert));
    if (obj.alert_code != null) codes.push(String(obj.alert_code));
    const g = typeof obj.alert_group_id === 'string' && obj.alert_group_id.match(/^[^-]+-(\d+)-/);
    if (g) codes.push(g[1]);
    for (const name of EVENT_NAMES) {
      if (codes.includes(String(TEMPLATE[name].kode))) return name;
    }
    for (const k of TEXT_KEYS) {
      if (typeof obj[k] !== 'string') continue;
      const t = obj[k].toLowerCase();
      const hit = EVENT_NAMES.find((n) => t.includes(n.toLowerCase()));
      if (hit) return hit;
    }
    return null;
  }
  function findEventName(vm) {
    let p = vm.$parent;
    for (let i = 0; p && i < 8; i++, p = p.$parent) {
      for (const src of [p.$props || {}, p.$data || {}]) {
        for (const key of Object.keys(src)) {
          const obj = src[key];
          if (!obj || typeof obj !== 'object' || Array.isArray(obj) || obj._isVue) continue;
          if (!('alert_group_id' in obj) && !TEXT_KEYS.some((k) => k in obj)) continue;
          const r = eventFromAlertObject(obj);
          if (r) return r;
        }
      }
    }
    return null;
  }

  function optionLabels(vm) {
    return (vm.justificationOptions || []).map((o) => o.label || o.value);
  }

  function setJustification(vm, value, info) {
    if (!optionLabels(vm).includes(value)) {
      info.textContent = '⚠ "' + value + '" tidak ada di daftar justifikasi. Ubah PENGATURAN di skrip.';
      return;
    }
    vm.justification = value;
  }

  function buildBar(vm, eventName) {
    const cfg = TEMPLATE[eventName];
    const bar = document.createElement('div');
    bar.className = 'auto-justifikasi-bar';
    bar.style.cssText = 'margin-top:8px;padding:8px 10px;border:1px dashed #004AAD;border-radius:8px;background:#F2F6FC;font-size:12px;';
    const title = document.createElement('div');
    title.style.cssText = 'font-weight:600;color:#004AAD;margin-bottom:6px;';
    title.textContent = 'Template justifikasi: ' + eventName + ' (cek dulu sebelum simpan)';
    const info = document.createElement('div');
    info.style.cssText = 'color:#B54708;margin-top:4px;';
    const chips = document.createElement('div');
    chips.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;';
    const available = optionLabels(vm);
    cfg.pilihan.filter((x) => available.includes(x)).forEach((label) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = 'border:1px solid #004AAD;background:#fff;color:#004AAD;border-radius:999px;padding:3px 10px;cursor:pointer;font-size:12px;';
      b.addEventListener('click', () => setJustification(vm, label, info));
      chips.appendChild(b);
    });
    bar.append(title, chips, info);
    return bar;
  }

  function handleForm(el) {
    const vm = el.__vue__;
    if (!vm || vm[DONE] || !vm.usesJustificationSelect) return;
    // Tunggu daftar justifikasi selesai dimuat dari server.
    if (!vm.justificationOptions || vm.justificationOptions.length === 0) {
      if (!vm.__ajPending) {
        vm.__ajPending = true;
        setTimeout(() => { vm.__ajPending = false; handleForm(el); }, 500);
      }
      return;
    }
    const eventName = findEventName(vm);
    if (!eventName) return; // event lain: biarkan normal
    vm[DONE] = true;
    const bar = buildBar(vm, eventName);
    const anchor = el.querySelector('.vs-select--justification');
    const host = anchor ? anchor.parentElement : el;
    host.appendChild(bar);
    if (!vm.justification) setJustification(vm, TEMPLATE[eventName].default, bar.lastChild);
  }

  // ======================= POP-UP EVENT BARU =======================
  const KODE_KE_EVENT = {};
  EVENT_NAMES.forEach((n) => { KODE_KE_EVENT[String(TEMPLATE[n].kode)] = n; });
  const STORE_KEY = 'autoJustifikasi.popupCodes.v2';
  const DEFAULT_CODES = ['402', '160', '314', '154', '351', '151', '6', '8', '149', '313', '315', '415']; // event di tabel SLA
  function loadCodes() {
    try {
      const v = JSON.parse(localStorage.getItem(STORE_KEY));
      // Sekali saja: pengaturan yang masih kosong diisi otomatis dengan event tabel SLA.
      if (!localStorage.getItem('autoJustifikasi.slaDefault.v1')) {
        localStorage.setItem('autoJustifikasi.slaDefault.v1', '1');
        if (!Array.isArray(v) || v.length === 0) { localStorage.setItem(STORE_KEY, JSON.stringify(DEFAULT_CODES)); return new Set(DEFAULT_CODES); }
      }
      if (Array.isArray(v)) return new Set(v.map(String));
    } catch (e) { /* abaikan */ }
    return new Set(DEFAULT_CODES);
  }
  let popupCodes = loadCodes();
  function saveCodes(set) {
    popupCodes = new Set(set);
    localStorage.setItem(STORE_KEY, JSON.stringify([...popupCodes]));
    updateGearLabel();
  }
  try { localStorage.removeItem('autoJustifikasi.jam'); } catch (e) { /* abaikan */ }
  // Daftar alert type: bawaan (38 jenis) + diperbarui dari server aplikasi.
  const ALERT_TYPES = new Map([["306", "Approaching Checkpoint"], ["351", "Blackzone Alarm"], ["161", "Camera Covering"], ["247", "Crash Detection Alarm"], ["143", "Driver attention has been distracted"], ["154", "Driver has been smoking"], ["160", "Driver has been Yawning"], ["149", "Driver is not using Seat-Belt"], ["151", "Driver is using phone"], ["304", "Enter POI"], ["308", "Enter RJM Area"], ["303", "GPS Blind Zone alarm"], ["41", "Harsh acceleration alarm"], ["48", "Harsh braking alarm"], ["45", "Harsh Cornering Alarm"], ["315", "Idle Report"], ["415", "Idle Time"], ["404", "Illegal shudown"], ["300", "In Geofence"], ["302", "Jamming GPS"], ["318", "Jamming Network"], ["205", "Lane Departure Warning (LDW)"], ["313", "Max Parking"], ["169", "Memory card removed"], ["402", "Micro Sleep"], ["148", "No driver face detected"], ["301", "Out Geofence"], ["312", "Out of Route"], ["305", "Out POI"], ["6", "Over Speed Alarm"], ["314", "Overdriving Alarm"], ["7", "Overspeed By Zone Alarm"], ["8", "Overspeed Instant"], ["355", "POI Without Shipment"], ["2", "Power Cut Alarm"], ["1", "SOS"], ["307", "Stopped at Checkpoint"], ["403", "Video Loss / Channel Loss"]]);
  let alertTypesFetched = false;
  function fetchAlertTypes() {
    if (alertTypesFetched) return Promise.resolve();
    const vm = rootVm();
    let token = '';
    try { token = JSON.parse(localStorage.getItem('userInfo')).token; } catch (e) { /* abaikan */ }
    if (!vm || !vm.$http || !vm.$api || !token) return Promise.resolve();
    return vm.$http.get(vm.$api.endpoint + '/ref_alert/list_alarm_report', { headers: { Authorization: 'Bearer ' + token } })
      .then((r) => {
        const data = r && r.data && r.data.message && r.data.message.data;
        if (Array.isArray(data)) {
          data.forEach((t) => { if (t && t.value != null) ALERT_TYPES.set(String(t.value), String(t.label || t.value).trim()); });
          alertTypesFetched = true;
        }
      })
      .catch(() => { /* pakai daftar bawaan */ });
  }
  // Alert type yang belum ada di daftar (misal FCW / HMW) dipelajari dari data yang masuk, lalu disimpan.
  const LEARN_KEY = 'autoJustifikasi.learnedTypes';
  try { Object.entries(JSON.parse(localStorage.getItem(LEARN_KEY) || '{}')).forEach(([k, v]) => { if (!ALERT_TYPES.has(k)) ALERT_TYPES.set(k, v); }); } catch (e) { /* abaikan */ }
  function learnType(kode, a) {
    if (!kode || ALERT_TYPES.has(kode)) return;
    const nama = String(a.alert_text || a.title || '').trim();
    if (!nama) return;
    const rapi = nama === nama.toUpperCase() ? nama.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()).replace(/\((\w+)\)/g, (m, x) => '(' + x.toUpperCase() + ')') : nama;
    ALERT_TYPES.set(kode, rapi);
    try { const o = JSON.parse(localStorage.getItem(LEARN_KEY) || '{}'); o[kode] = rapi; localStorage.setItem(LEARN_KEY, JSON.stringify(o)); } catch (e) { /* abaikan */ }
  }
  function alertTypeList() {
    EVENT_NAMES.forEach((n) => { if (!ALERT_TYPES.has(String(TEMPLATE[n].kode))) ALERT_TYPES.set(String(TEMPLATE[n].kode), n); });
    return [...ALERT_TYPES.entries()].map(([kode, nama]) => ({ kode, nama })).sort((a, b) => a.nama.localeCompare(b.nama));
  }
  function namaAlert(kode, a) {
    if (KODE_KE_EVENT[kode]) return KODE_KE_EVENT[kode];
    const hit = alertTypeList().find((x) => x.kode === kode);
    return hit ? hit.nama : (a && (a.alert_text || a.title)) || ('Alert ' + kode);
  }

  // ---- Tombol & panel pengaturan pop-up ----
  let gear = null;
  let gearLabel = null;
  function updateGearLabel() {
    if (gearLabel) gearLabel.textContent = '🔔 Pop-up: ' + popupCodes.size + ' alert' + '  ·  v' + VERSI;
  }
  function openSettings() {
    const old = document.getElementById('aj-settings');
    if (old) { old.remove(); return; }
    fetchAlertTypes().then(buildSettings);
  }
  function buildSettings() {
    if (document.getElementById('aj-settings')) return;
    const list = alertTypeList();
    const chosen = new Set(popupCodes);
    const wrap = document.createElement('div');
    wrap.id = 'aj-settings';
    wrap.style.cssText = 'position:fixed;bottom:64px;right:16px;z-index:2147483647;width:340px;max-height:70vh;display:flex;flex-direction:column;background:#fff;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.3);font:13px system-ui,sans-serif;color:#161B22;';
    const head = document.createElement('div');
    head.style.cssText = 'padding:12px 14px;border-bottom:1px solid #EAECF0;';
    head.innerHTML = '<div style="font-weight:700;font-size:15px;color:#004AAD">Pilih alert untuk pop-up</div><div style="color:#667085;font-size:12px;margin-top:2px">Tersimpan di browser ini.</div>';
    const search = document.createElement('input');
    search.placeholder = 'Cari alert type...';
    search.style.cssText = 'margin-top:8px;width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid #D0D5DD;border-radius:6px;';
    head.appendChild(search);
    const body = document.createElement('div');
    body.style.cssText = 'overflow:auto;padding:6px 14px;flex:1;';
    const rows = list.map((x) => {
      const lab = document.createElement('label');
      lab.style.cssText = 'display:flex;align-items:center;gap:8px;padding:5px 0;cursor:pointer;';
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = chosen.has(x.kode);
      cb.addEventListener('change', () => { cb.checked ? chosen.add(x.kode) : chosen.delete(x.kode); });
      const t = document.createElement('span');
      t.textContent = x.nama;
      lab.append(cb, t);
      body.appendChild(lab);
      return { lab, cb, x };
    });
    search.addEventListener('input', () => {
      const q = search.value.toLowerCase();
      rows.forEach((r) => { r.lab.style.display = r.x.nama.toLowerCase().includes(q) ? 'flex' : 'none'; });
    });
    const foot = document.createElement('div');
    foot.style.cssText = 'display:flex;gap:6px;padding:10px 14px;border-top:1px solid #EAECF0;';
    const mk = (label, primary, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.style.cssText = 'flex:1;border-radius:6px;padding:6px;cursor:pointer;font-weight:600;font-size:12px;' + (primary ? 'background:#004AAD;color:#fff;border:none;' : 'background:#fff;color:#004AAD;border:1px solid #004AAD;');
      b.addEventListener('click', fn);
      return b;
    };
    const setAll = (on) => rows.forEach((r) => { if (r.lab.style.display !== 'none') { r.cb.checked = on; on ? chosen.add(r.x.kode) : chosen.delete(r.x.kode); } });
    const apLab = document.createElement('label');
    apLab.style.cssText = 'display:flex;align-items:center;gap:8px;margin:0 14px 8px;padding:8px;border-radius:8px;background:#F0F9FF;cursor:pointer;font-size:12px;';
    const apCb = document.createElement('input');
    apCb.type = 'checkbox'; apCb.checked = apAktif();
    apCb.addEventListener('change', () => localStorage.setItem(AP_KEY, apCb.checked ? '1' : '0'));
    const apT = document.createElement('span');
    apT.textContent = 'Notif ADAS (Yawning, Micro Sleep, Seat-Belt, Phone, Smoking) langsung dijalankan di CCTV Auto Pilot';
    apLab.append(apCb, apT);
    wrap.appendChild(apLab);
    const hvLab = document.createElement('label');
    hvLab.style.cssText = 'display:flex;align-items:center;gap:8px;margin:0 14px 8px;padding:8px;border-radius:8px;background:#F0F9FF;cursor:pointer;font-size:12px;';
    const hvCb = document.createElement('input');
    hvCb.type = 'checkbox'; hvCb.checked = hoverAktif();
    hvCb.addEventListener('change', () => localStorage.setItem(HOVER_KEY, hvCb.checked ? '1' : '0'));
    const hvT = document.createElement('span');
    hvT.textContent = 'Arahkan kursor ke pop-up = kendaraan langsung dibuka di Vehicle List GPS';
    hvLab.append(hvCb, hvT);
    wrap.appendChild(hvLab);
    const rk = document.createElement('div');
    rk.style.cssText = 'margin:0 14px 8px;padding:8px;border-radius:8px;background:#F9FAFB;border:1px solid #EAECF0;';
    const rkT = document.createElement('div');
    rkT.textContent = '📊 Rekap Excel';
    rkT.style.cssText = 'font-weight:700;font-size:12px;color:#004AAD;margin-bottom:6px;';
    const rkRow = document.createElement('div');
    rkRow.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin-bottom:6px;';
    const sekarang = shiftDari(Date.now());
    const tgl = document.createElement('input');
    tgl.type = 'date'; tgl.value = isoTgl(sekarang.mulai);
    tgl.min = isoTgl(Date.now() - 7 * 86400000); tgl.max = isoTgl(Date.now());
    tgl.title = 'Tanggal shift (Shift 3 dimulai 23.00 di tanggal ini)';
    tgl.style.cssText = 'flex:1;padding:5px 6px;border:1px solid #D0D5DD;border-radius:6px;font-size:12px;background:#fff;cursor:pointer;';
    tgl.addEventListener('click', () => { try { tgl.showPicker(); } catch (e) { /* abaikan */ } });
    const per = document.createElement('select');
    per.style.cssText = 'flex:1;padding:5px 6px;border:1px solid #D0D5DD;border-radius:6px;font-size:12px;background:#fff;';
    SHIFT.forEach((sh, i) => { const o = document.createElement('option'); o.value = String(i); o.textContent = sh.nama + ' (' + labelJam(sh.mulai, SHIFT[(i + 1) % SHIFT.length].mulai) + ')'; if (sh.nama === sekarang.nama) o.selected = true; per.appendChild(o); });
    const oAll = document.createElement('option'); oAll.value = 'all'; oAll.textContent = 'Semua shift (1 hari)'; per.appendChild(oAll);
    rkRow.append(tgl, per);
    const mkZona = (label, nilai, simpan) => {
      const row = document.createElement('label');
      row.style.cssText = 'display:flex;align-items:center;gap:6px;margin-bottom:6px;font-size:12px;color:#344054;';
      const sel = document.createElement('select');
      sel.style.cssText = 'flex:1;padding:5px 6px;border:1px solid #D0D5DD;border-radius:6px;font-size:12px;background:#fff;';
      Object.keys(ZONA).forEach((z) => { const o = document.createElement('option'); o.value = z; o.textContent = z + ' (UTC+' + ZONA[z] + ')'; if (z === nilai) o.selected = true; sel.appendChild(o); });
      sel.addEventListener('change', () => { simpan(sel.value); cards.forEach(fillCard); wrap.remove(); buildSettings(); });
      const sp = document.createElement('span'); sp.textContent = label; sp.style.cssText = 'width:96px;';
      row.append(sp, sel);
      return row;
    };
    const zRowS = mkZona('Jadwal shift', zonaShift, (v) => { zonaShift = v; localStorage.setItem(SZONA_KEY, v); });
    const zRow = mkZona('Tampilkan jam', zona, (v) => { zona = v; localStorage.setItem(ZONA_KEY, v); });
    const dl = mk('Download Rekap Excel', true, () => downloadRekap(tgl.value, per.value));
    dl.style.width = '100%';
    rk.append(rkT, zRowS, zRow, rkRow, dl);
    wrap.appendChild(rk);
    if ('Notification' in window && Notification.permission !== 'granted') {
      const nb = mk('🔔 Izinkan notifikasi Windows', false, () => Notification.requestPermission().then((p) => { nb.textContent = p === 'granted' ? '✓ Notifikasi aktif' : 'Notifikasi ditolak di browser'; }));
      nb.style.margin = '0 14px 8px';
      wrap.appendChild(nb);
    }
    foot.append(
      mk('Tabel SLA', false, () => rows.forEach((r) => { const on = DEFAULT_CODES.includes(r.x.kode); r.cb.checked = on; on ? chosen.add(r.x.kode) : chosen.delete(r.x.kode); })),
      mk('Semua', false, () => setAll(true)),
      mk('Kosongkan', false, () => setAll(false)),
      mk('Simpan', true, () => { saveCodes(chosen); wrap.remove(); toast('✓ Pop-up untuk ' + chosen.size + ' alert type disimpan'); })
    );
    wrap.prepend(head, body, foot);
    document.body.appendChild(wrap);
    search.focus();
  }
  function ensureGear() {
    if (gear && document.body.contains(gear)) return;
    gear = document.createElement('div');
    gear.id = 'aj-gear';
    gear.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:2147483646;display:flex;align-items:stretch;background:#004AAD;border-radius:999px;box-shadow:0 4px 12px rgba(0,0,0,.25);overflow:hidden;font:600 12px system-ui,sans-serif;';
    gearLabel = document.createElement('button');
    gearLabel.type = 'button';
    gearLabel.title = 'Pilih alert untuk pop-up';
    gearLabel.style.cssText = 'background:none;color:#fff;border:none;padding:8px 10px 8px 14px;cursor:pointer;font:inherit;';
    gearLabel.addEventListener('click', openSettings);
    const x = document.createElement('button');
    x.type = 'button';
    x.textContent = '✕';
    x.title = 'Matikan Template Justifikasi';
    x.style.cssText = 'background:rgba(255,255,255,.15);color:#fff;border:none;padding:8px 12px;cursor:pointer;font:inherit;';
    x.addEventListener('click', shutdown);
    gear.append(gearLabel, x);
    document.body.appendChild(gear);
    updateGearLabel();
  }
  const seen = new Set();
  let seeded = false;
  let stack = null;

  function rootVm() {
    const el = document.querySelector('#app');
    return el && el.__vue__;
  }
  function collectAlerts() {
    const out = [];
    (function walk(vm, d) {
      if (!vm || d > 40) return;
      const data = vm.$data || {};
      for (const key of ['alertGroupItems', 'notificationList']) {
        if (Array.isArray(data[key])) out.push(...data[key]);
      }
      if (vm.$props && Array.isArray(vm.$props.newNotification)) out.push(...vm.$props.newNotification);
      (vm.$children || []).forEach((c) => walk(c, d + 1));
    })(rootVm(), 0);
    return out;
  }
  function alertCode(a) {
    if (a.alert != null && typeof a.alert !== 'object') return String(a.alert);
    if (a.alert_code != null) return String(a.alert_code);
    const g = typeof a.alert_group_id === 'string' && a.alert_group_id.match(/^[^-]+-(\d+)-/);
    return g ? g[1] : '';
  }
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  function fmtTime(t) {
    const ms = parseWaktu(t);
    if (isNaN(ms)) return t || '';
    const z = zDate(ms);
    return pad(z.getUTCDate()) + ' ' + BLN[z.getUTCMonth()] + ', ' + pad(z.getUTCHours()) + '.' + pad(z.getUTCMinutes()) + '.' + pad(z.getUTCSeconds()) + ' ' + zona;
  }
  function beep() {
    if (!POPUP_BUNYI) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.25].forEach((at) => {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.2, ctx.currentTime + at);
        o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + 0.15);
      });
    } catch (e) { /* abaikan */ }
  }
  // Buka "List Notifications" (tombol 4 kotak), pindah ke tab Notif GPS/ADAS,
  // lalu tandai baris event tersebut.
  function notifComponent() {
    let found = null;
    (function walk(vm, d) {
      if (!vm || d > 40 || found) return;
      if (typeof vm.openTableDrawer === 'function' && typeof vm.switchDeviceType === 'function') { found = vm; return; }
      (vm.$children || []).forEach((c) => walk(c, d + 1));
    })(rootVm(), 0);
    return found;
  }
  function deviceTypeOf(a, comp) {
    if (a.device_type) return String(a.device_type).toLowerCase();
    const n = (comp && comp.newNotification || []).find((x) => x.alert_group_id === a.alert_group_id);
    if (n && n.device_type) return String(n.device_type).toLowerCase();
    const plate = String(a.plate || '');
    if (/-\s*ADAS\s*$/i.test(plate)) return 'adas';
    return 'gps';
  }
  let highlightTimer = null;
  // Buka jendela "Show Detail" (Incident Center) milik aplikasi untuk event ini.
  function openShowDetail(a, comp, dt) {
    if (typeof comp.showDetail !== 'function') return false;
    const pools = [comp.tableNotificationList, comp.newNotification].filter(Array.isArray);
    let item = null;
    for (const p of pools) { item = p.find((x) => x.alert_group_id === a.alert_group_id); if (item) break; }
    if (!item) item = Object.assign({}, a, { title: a.title || a.alert_text, device_type: a.device_type || dt });
    try { comp.showDetail(item, dt); return true; } catch (e) { return false; }
  }
  function goToNotification(a) {
    const comp = notifComponent();
    if (!comp) { openMonitoringPanel(); return; }
    const dt = deviceTypeOf(a, comp);
    if (!comp.tableDrawer) comp.openTableDrawer();
    comp.switchDeviceType(dt);
    openShowDetail(a, comp, dt);
    if (apCocok(a, comp)) syncAutoPilot(a);
    clearInterval(highlightTimer);
    let scrolled = false;
    let tries = 0;
    let lastRow = null;
    highlightTimer = setInterval(() => {
      tries++;
      if (!comp.tableDrawer) { // penanda kuning bertahan sampai List Notifications ditutup
        clearInterval(highlightTimer);
        if (lastRow) { lastRow.style.background = ''; lastRow.style.outline = ''; }
        return;
      }
      const list = comp.tableNotificationList || [];
      const idx = list.findIndex((x) => x.alert_group_id === a.alert_group_id);
      const rows = document.querySelectorAll('.notif-table .el-table__body tr');
      if (lastRow && lastRow !== rows[idx]) { lastRow.style.background = ''; lastRow.style.outline = ''; lastRow = null; }
      if (idx >= 0 && rows[idx]) {
        const row = rows[idx];
        row.style.background = '#FEF0C7';
        row.style.outline = '2px solid #F79009';
        lastRow = row;
        if (!scrolled) { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); scrolled = true; }
      } else if (tries === 12 && !scrolled) {
        toast('Event belum ada di halaman pertama tabel. Gunakan filter atau "Load more".', '#B54708');
      }
    }, 500);
  }

  // ================= SINKRON CCTV AUTO PILOT (notif ADAS) =================
  // Untuk event ADAS yang ditangani CCTV Auto Pilot (Yawning, Micro Sleep, Seat-Belt, Phone, Smoking):
  // "Tindak lanjuti" membuka Show Detail, memuat CCTV Auto Pilot bila belum aktif, lalu menekan START
  // supaya Auto Pilot langsung memeriksa insiden yang sedang terbuka. Keputusan TRUE/FALSE tetap di user.
  const AP_KEY = 'autoJustifikasi.autopilot';
  const AP_KATEGORI = /YAWN|MICRO\s*SLEEP|SEAT[\s-]*BELT|PHONE|SMOK/i;
  const AP_KODE = ['160', '402', '149', '151', '154'];
  const AP_SRC = ['https://alvin-puang.github.io/cctv-autopilot/cctv-autopilot.js?v=' + Date.now(), 'https://cdn.jsdelivr.net/gh/alvin-puang/cctv-autopilot@main/cctv-autopilot.js'];
  const apAktif = () => localStorage.getItem(AP_KEY) !== '0';
  function apCocok(a, comp) {
    if (!apAktif()) return false;
    if (deviceTypeOf(a, comp || notifComponent()) !== 'adas') return false;
    return AP_KODE.includes(alertCode(a)) || AP_KATEGORI.test(String(a.alert_text || a.title || ''));
  }
  let apLoading = null;
  // Kode CCTV Auto Pilot diunduh lebih dulu di latar belakang (tanpa dijalankan), supaya
  // Tindak lanjuti notif ADAS pertama tidak perlu menunggu unduhan.
  let apText = null;
  function prefetchAutoPilot() {
    if (apText || !apAktif() || (window.ElnusaAutoPilot && window.ElnusaAutoPilot.__bm)) return;
    const coba = (i) => { if (i >= AP_SRC.length) return; fetch(AP_SRC[i], { cache: 'no-store' }).then((r) => { if (!r.ok) throw 0; return r.text(); }).then((t) => { if (/ElnusaAutoPilot/.test(t)) apText = t; else throw 0; }).catch(() => coba(i + 1)); };
    coba(0);
  }
  function loadAutoPilot() {
    if (window.ElnusaAutoPilot && window.ElnusaAutoPilot.__bm) return Promise.resolve(window.ElnusaAutoPilot);
    if (apLoading) return apLoading;
    if (apText) {
      try { const s = document.createElement('script'); s.textContent = apText; document.body.appendChild(s); } catch (e) { /* lanjut cara biasa */ }
      if (window.ElnusaAutoPilot) return Promise.resolve(window.ElnusaAutoPilot);
    }
    apLoading = new Promise((resolve, reject) => {
      const tryLoad = (i) => {
        if (i >= AP_SRC.length) { apLoading = null; reject(new Error('CCTV Auto Pilot gagal dimuat')); return; }
        const s = document.createElement('script');
        s.src = AP_SRC[i];
        s.onload = () => { const t0 = Date.now(); const w = setInterval(() => { if (window.ElnusaAutoPilot) { clearInterval(w); resolve(window.ElnusaAutoPilot); } else if (Date.now() - t0 > 5000) { clearInterval(w); tryLoad(i + 1); } }, 100); };
        s.onerror = () => tryLoad(i + 1);
        document.body.appendChild(s);
      };
      tryLoad(0);
    });
    return apLoading;
  }
  const apButton = (teks) => {
    const host = document.getElementById('ecap-host');
    const root = host && host.shadowRoot;
    return root ? [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === teks) : null;
  };
  const incidentVisible = () => { const p = document.querySelector('.incident-detail-panel'); return !!(p && p.offsetParent !== null); };
  async function syncAutoPilot(a) {
    let AP;
    try { AP = await loadAutoPilot(); } catch (e) { toast('CCTV Auto Pilot gagal dimuat. Lanjutkan manual di Show Detail.', '#B42318'); return; }
    try { AP.open(); } catch (e) { /* abaikan */ }
    let st = null;
    try { st = AP.state(); } catch (e) { /* abaikan */ }
    if (st && st.ctrl && st.ctrl.running) {
      toast('CCTV Auto Pilot sedang memproses insiden lain. Selesaikan dulu, lalu klik START.', '#B54708');
      return;
    }
    const t0 = Date.now();
    const w = setInterval(() => {
      if (!window.__autoJustifikasi) { clearInterval(w); return; }
      const rowsOk = document.querySelector('.el-table__body tr.el-table__row button.btn-address');
      if (incidentVisible() && rowsOk) {
        clearInterval(w);
        const start = apButton('START');
        if (start) { start.click(); toast('▶ CCTV Auto Pilot memeriksa ' + (a.plate || 'insiden') + '. Pilih TRUE / FALSE di panel Auto Pilot.', '#067647'); }
        else toast('Panel CCTV Auto Pilot terbuka. Klik START / RESUME di panel.', '#B54708');
      } else if (Date.now() - t0 > 12000) {
        clearInterval(w);
        toast('Show Detail belum terbuka, Auto Pilot tidak dijalankan. Klik START di panel setelah Show Detail terbuka.', '#B54708');
      }
    }, 300);
  }

  // ---- Klik nopol di pop-up: cari kendaraan di Vehicle List GPS (sama seperti mengetik nopol + Enter),
  // lalu klik barisnya supaya peta fokus ke kendaraan dan info kendaraan terbuka.
  function trackingComponent() {
    const el = document.querySelector('.tracking-table-page');
    if (el && el.__vue__ && typeof el.__vue__.search === 'function') return el.__vue__;
    let found = null;
    (function walk(vm, d) {
      if (!vm || d > 40 || found) return;
      if (typeof vm.search === 'function' && typeof vm.toggleSidebar === 'function' && 'temp_keyword' in (vm.$data || {})) { found = vm; return; }
      (vm.$children || []).forEach((ch) => walk(ch, d + 1));
    })(rootVm(), 0);
    return found;
  }
  const rapatkan = (t) => String(t || '').toUpperCase().replace(/\s+/g, '');
  const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
  async function tunggu(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await tidur(40); } return null; }
  // Jalur dari grup teratas sampai kendaraan di pohon Vehicle List (mis. FT SAMARINDA > MOR VI > ... > nopol).
  const teksPolos = (html) => String(html || '').replace(/<[^>]*>/g, ' ');
  function cariJalur(nodes, target, jalur) {
    for (const n of nodes || []) {
      const j = jalur.concat(n);
      if (n.type === 'vehicle' && (rapatkan(n.plate) === target || rapatkan(teksPolos(n.title)) === target)) return j;
      const r = n.children && n.children.length ? cariJalur(n.children, target, j) : null;
      if (r) return r;
    }
    return null;
  }
  const barisGrup = (node) => [...document.querySelectorAll('.sidebar tr.vehicle-table-group-row')].find((r) => {
    const nm = r.querySelector('.vehicle-group-name');
    return nm && rapatkan(nm.textContent) === rapatkan(teksPolos(node.title));
  });
  const barisKendaraan = (target) => [...document.querySelectorAll('.sidebar tr.vehicle-table-row')].find((r) => rapatkan(r.textContent).includes(target));
  let vlBusy = false;
  let lastHoverPlate = '';
  const HOVER_KEY = 'autoJustifikasi.hoverVL';
  const hoverAktif = () => localStorage.getItem(HOVER_KEY) !== '0';
  async function openVehicleList(a) {
    if (vlBusy) return;
    const plate = String(a.plate || a.device_name || '').replace(/\s*-\s*(ADAS|GPS)\s*$/i, '').trim();
    const vm = trackingComponent();
    if (!plate || !vm) { toast('Vehicle List GPS tidak ditemukan di halaman ini.', '#B42318'); return; }
    vlBusy = true;
    try {
      const target = rapatkan(plate);
      lastHoverPlate = target;
      const sb = document.querySelector('.sidebar');
      if (sb) {
        const r = sb.getBoundingClientRect();
        if (r.width < 100 || r.left > window.innerWidth - 60) { try { vm.toggleSidebar(); } catch (e) { /* abaikan */ } await tunggu(() => { const q = sb.getBoundingClientRect(); return q.width >= 100 && q.left <= window.innerWidth - 60; }, 1500); }
      }
      // Kalau daftar sedang hasil pencarian (1 nopol), kembalikan dulu ke daftar semua kendaraan.
      if (vm.keyword) {
        const vsel = [...document.querySelectorAll('.sidebar .v-select')].find((e) => { const d = e.__vue__ && e.__vue__.$vnode && e.__vue__.$vnode.data; return d && d.model && d.model.expression === 'keyword'; });
        const clr = vsel && vsel.querySelector('.vs__clear');
        if (clr) clr.click(); else vm.keyword = null;
        await tunggu(() => !vm.keyword && document.querySelector('.sidebar tr.vehicle-table-group-row'), 5000);
      }
      let jalur = cariJalur(vm.treeData, target, []);
      if (!jalur) { // data pohon belum dimuat: buka grup teratas dulu
        const root = (vm.treeData || [])[0];
        const row = root && barisGrup(root);
        if (row && !root.expanded) { const chev = row.querySelector('.vehicle-group-chevron'); (chev || row).click(); }
        jalur = await tunggu(() => cariJalur(vm.treeData, target, []), 6000);
      }
      if (!jalur) { toast(plate + ' tidak ditemukan di Vehicle List GPS.', '#B54708'); return; }
      const grup = jalur.slice(0, -1);
      for (let i = 0; i < grup.length; i++) { // buka setiap grup di jalurnya
        const row = await tunggu(() => barisGrup(grup[i]), 3000);
        if (!row) break;
        if (row.classList.contains('is-expanded')) continue;
        const chev = row.querySelector('.vehicle-group-chevron');
        (chev || row).click();
        const next = grup[i + 1];
        await tunggu(() => (next ? barisGrup(next) : barisKendaraan(target)), 3000);
      }
      const row = await tunggu(() => barisKendaraan(target), 4000);
      if (!row) { toast(plate + ' tidak terlihat di Vehicle List GPS.', '#B54708'); return; }
      row.scrollIntoView({ block: 'center' });
      row.click(); // sama seperti klik nopol di daftar: dipilih, peta fokus, info kendaraan terbuka
      const old = row.style.outline;
      row.style.outline = '2px solid #F79009';
      setTimeout(() => { row.style.outline = old; }, 2500);
      setTimeout(() => { const r2 = barisKendaraan(target); if (r2) r2.scrollIntoView({ block: 'center' }); }, 700);
    } finally { vlBusy = false; }
  }

  function openMonitoringPanel() {
    const panelOpen = [...document.querySelectorAll('div')].some((d) => d.offsetParent !== null && d.childElementCount < 4 && /^\s*Monitoring Event\s*$/.test(d.textContent));
    if (panelOpen) return;
    const btn = document.querySelector('.btn-alert-monitoring');
    if (btn) btn.click();
  }
  function injectStyle() {
    if (document.getElementById('aj-style')) return;
    const st = document.createElement('style');
    st.id = 'aj-style';
    st.textContent = `
      #aj-stack{position:fixed;z-index:2147483646;display:flex;flex-direction:column;gap:8px;width:340px;max-height:calc(100vh - 120px);overflow-y:auto;padding:4px;font-family:'Inter',system-ui,sans-serif}
      .aj-card{flex:none;background:#fff;border-radius:14px;box-shadow:0 12px 32px rgba(16,24,40,.22),0 2px 6px rgba(16,24,40,.08);overflow:hidden;animation:aj-in .35s cubic-bezier(.2,.9,.3,1.2)}
      .aj-card.aj-out{animation:aj-out .2s ease-in forwards}
      @keyframes aj-in{from{opacity:0;transform:translateX(-40px) scale(.96)}to{opacity:1;transform:none}}
      @keyframes aj-out{to{opacity:0;transform:translateX(-30px)}}
      .aj-card,.aj-sz{--c1:#1849A9;--c2:#2E90FA;--c3:#D1E9FF}.aj-card.aj-super,.aj-sz.aj-super{--c1:#5E1A19;--c2:#943634;--c3:#F2DCDB}.aj-card.aj-high,.aj-sz.aj-high{--c1:#9C0006;--c2:#D92D20;--c3:#FFC7CE}.aj-card.aj-medium,.aj-sz.aj-medium{--c1:#8A5300;--c2:#C88A04;--c3:#FFEB9C}.aj-card.aj-priority,.aj-sz.aj-priority{--c1:#006100;--c2:#2E9E4F;--c3:#C6EFCE}
      .aj-lvl{display:inline-block;white-space:nowrap;margin-left:6px;font-size:9px;font-weight:800;letter-spacing:.4px;padding:1px 6px;border-radius:999px;background:rgba(255,255,255,.25);vertical-align:middle;font-style:normal}
      .aj-compact .aj-lvl{background:var(--c3);color:var(--c1)}
      .aj-head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:linear-gradient(135deg,var(--c1),var(--c2));color:#fff}
      .aj-icon{width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;font-size:18px;flex:none;animation:aj-pulse 1.6s infinite}
      @keyframes aj-pulse{0%,100%{box-shadow:0 0 0 0 rgba(255,255,255,.5)}50%{box-shadow:0 0 0 8px rgba(255,255,255,0)}}
      .aj-title{flex:1;min-width:0}
      .aj-title b{font-size:15px;line-height:1.2}
      .aj-title span{display:block;font-size:11px;opacity:.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .aj-x{background:rgba(255,255,255,.18);border:none;color:#fff;width:26px;height:26px;border-radius:50%;cursor:pointer;font-size:13px;flex:none}
      .aj-x:hover{background:rgba(255,255,255,.35)}
      .aj-body{padding:12px 14px 4px;font-size:13px;color:#344054}
      .aj-plate{cursor:pointer;transition:background .15s}.aj-plate:hover{background:#1849A9}.aj-plate::after{content:' 🔍';font-size:11px}.aj-plate{display:inline-block;background:#101828;color:#fff;font-weight:700;letter-spacing:.5px;padding:4px 10px;border-radius:6px;font-size:13px;margin-bottom:8px}
      .aj-row{display:flex;gap:6px;margin:3px 0;line-height:1.4}
      .aj-row i{font-style:normal;width:18px;flex:none;text-align:center}
      .aj-title .aj-ulang-pill{display:inline;margin-left:6px;padding:0 6px;border-radius:999px;background:#FDB022;color:#101828;font-weight:800}
      .aj-ulang .aj-body{box-shadow:inset 4px 0 0 #FDB022}
      .aj-bucket{display:inline-block;padding:1px 10px;border-radius:999px;font-weight:700;font-size:12px;border:1px solid rgba(16,24,40,.12)}
      .aj-bucket-none{background:#F2F4F7;color:#667085;font-weight:500}
      .aj-note{margin:8px 0 0;padding:6px 10px;background:#FFFAEB;border:1px solid #FEDF89;border-radius:8px;color:#B54708;font-size:12px}
      .aj-btns{display:flex;gap:8px;padding:12px 14px 14px}
      .aj-btn{flex:1;border-radius:8px;padding:9px 10px;cursor:pointer;font-weight:600;font-size:13px;transition:filter .15s}
      .aj-btn:hover{filter:brightness(.95)}
      .aj-btn-primary{background:#004AAD;color:#fff;border:none}
      .aj-btn-ghost{background:#fff;color:#344054;border:1px solid #D0D5DD}
      #aj-cards{display:flex;flex-direction:column;gap:8px}
      #aj-summary{display:none;align-items:center;justify-content:space-between;gap:8px;background:#101828;color:#fff;border-radius:10px;padding:8px 12px;font-size:12px;font-weight:600;flex:none;box-shadow:0 6px 16px rgba(16,24,40,.25)}
      #aj-summary button{white-space:nowrap;background:rgba(255,255,255,.15);color:#fff;border:none;border-radius:6px;padding:4px 10px;cursor:pointer;font:inherit}
      #aj-summary-text{flex:1}
      #aj-snooze-chip{background:#F79009 !important;color:#fff}
      #aj-snoozelist{display:none;flex:none;background:#fff;border-radius:10px;box-shadow:0 6px 16px rgba(16,24,40,.2);padding:6px;max-height:300px;overflow-y:auto}
      .aj-sz{display:flex;align-items:center;gap:6px;padding:6px 8px;border-left:4px solid var(--c2);border-radius:6px;margin:4px 0;background:#F9FAFB}
      .aj-sz-info{flex:1;min-width:0;font-size:12px;color:#344054}
      .aj-sz-info b{display:block;color:#101828;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .aj-sz-info span{display:block;color:#667085;font-size:11px}
      .aj-sz-btn{border:1px solid #D0D5DD;background:#fff;color:#344054;border-radius:6px;padding:4px 7px;font:600 11px system-ui,sans-serif;cursor:pointer;flex:none}
      .aj-sz-primary{background:#004AAD;color:#fff;border-color:#004AAD}
      #aj-more{flex:none;background:#fff;color:#004AAD;border:1px solid #B2CCFF;border-radius:10px;padding:7px;font:600 12px system-ui,sans-serif;cursor:pointer}
      .aj-line{display:flex;align-items:center;gap:6px;min-width:0}
      .aj-line b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .aj-badge{font-style:normal;background:#fff;border-radius:999px;padding:1px 7px;font-size:11px;font-weight:800;flex:none}
      .aj-compact{border-radius:10px;cursor:pointer}
      .aj-compact .aj-body,.aj-compact .aj-btns{display:none}
      .aj-compact .aj-head{padding:7px 10px;background:#fff;color:#101828;border-left:5px solid var(--c2)}
      .aj-compact .aj-head:hover{background:#FEF3F2}
      .aj-compact .aj-icon{width:24px;height:24px;font-size:12px;background:var(--c3);color:var(--c1);animation:none}
      .aj-compact .aj-title b{font-size:13px}
      .aj-compact .aj-title span{color:#475467;opacity:1}
      .aj-compact .aj-badge{background:var(--c2);color:#fff}
      .aj-badge{color:var(--c1)}
      .aj-late{outline:3px solid #F04438;animation:aj-late 1s infinite}
      .aj-late.aj-compact .aj-head{background:#FEF3F2}
      @keyframes aj-late{0%,100%{outline-color:#F04438}50%{outline-color:transparent}}
      .aj-title .aj-wait{display:inline;margin-left:6px;padding:0 6px;border-radius:999px;background:rgba(0,0,0,.18);font-weight:700}
      .aj-compact .aj-title .aj-wait{background:var(--c3);color:var(--c1)}
      .aj-late .aj-title .aj-wait{background:#D92D20;color:#fff}
      .aj-compact .aj-x{background:#F2F4F7;color:#475467;width:22px;height:22px;font-size:11px}
      .aj-flash{animation:aj-flash .6s}
      @keyframes aj-flash{0%,100%{transform:none}30%{transform:translateX(6px)}60%{transform:translateX(-4px)}}
    `;
    document.head.appendChild(st);
  }
  function ensureStack() {
    injectStyle();
    if (!stack || !document.body.contains(stack)) {
      stack = document.createElement('div');
      stack.id = 'aj-stack';
      document.body.appendChild(stack);
    }
    // Posisi: sisi kiri, tepat di sebelah menu samping aplikasi, di bawah tombol Monitoring Mode.
    // Ikuti tepi kiri peta: peta ikut bergeser saat menu kiri dibuka/ditutup.
    const map = document.querySelector('.leaflet-container');
    const mapRect = map && map.getBoundingClientRect();
    let left = mapRect && mapRect.width > 0 ? Math.round(mapRect.left) : 0;
    if (left <= 0) {
      const nav = document.querySelector('.nav-item');
      left = nav ? Math.round(nav.getBoundingClientRect().right) : 80;
    }
    left += 12;
    const btns = document.querySelector('.map-topleft-buttons');
    const top = btns ? Math.round(btns.getBoundingClientRect().bottom) + 12 : 80;
    stack.style.left = left + 'px';
    stack.style.top = top + 'px';
    return stack;
  }
  function relTime(t) {
    const ms = parseWaktu(t);
    if (isNaN(ms)) return '';
    const m = Math.round((Date.now() - ms) / 60000);
    return m <= 0 ? 'baru saja' : m < 60 ? m + ' menit lalu' : Math.round(m / 60) + ' jam lalu';
  }
  // ---- Kartu pop-up: kartu terbaru tampil penuh, sisanya diringkas 1 baris.
  // Event yang sama (kendaraan + jenis event) digabung jadi satu kartu dengan penghitung.
  const MAX_RINGKAS = 6;
  const cards = new Map(); // key -> kartu yang tampil
  const snoozed = new Map(); // key -> kartu yang ditunda ("Nanti")
  let showAll = false;
  function levelOf(kode) {
    for (const k of Object.keys(LEVEL)) if (LEVEL[k].kode.includes(String(kode))) return k;
    return 'lain';
  }
  function cardsHost() {
    const st = ensureStack();
    let host = document.getElementById('aj-cards');
    if (!host) {
      const summary = document.createElement('div');
      summary.id = 'aj-summary';
      const txt = document.createElement('span');
      txt.id = 'aj-summary-text';
      const all = document.createElement('button');
      all.type = 'button'; all.id = 'aj-close-all'; all.textContent = 'Tutup semua';
      all.addEventListener('click', () => { [...cards.values()].forEach((c) => c.box.remove()); cards.clear(); snoozed.clear(); snoozeListOpen = false; layout(); renderSnoozeList(); });
      const chip = document.createElement('button');
      chip.type = 'button'; chip.id = 'aj-snooze-chip';
      chip.addEventListener('click', () => { snoozeListOpen = !snoozeListOpen; layout(); renderSnoozeList(); });
      const fo = document.createElement('button');
      fo.type = 'button'; fo.id = 'aj-focus-off'; fo.textContent = 'Tampilkan semua'; fo.style.display = 'none';
      fo.addEventListener('click', () => { focusKey = null; layout(); });
      summary.append(txt, chip, fo, all);
      host = document.createElement('div');
      host.id = 'aj-cards';
      const more = document.createElement('button');
      more.id = 'aj-more'; more.type = 'button';
      more.addEventListener('click', () => { showAll = !showAll; layout(); });
      const szl = document.createElement('div');
      szl.id = 'aj-snoozelist';
      st.append(summary, szl, host, more);
    }
    return host;
  }
  let openKey = null;
  let focusKey = null;
  function waktuEvent(c) {
    const t = parseWaktu(c.a && (c.a.start_alert || c.a.time));
    return isNaN(t) ? (c.firstShown || c.touched || 0) : t;
  }
  function layout() {
    const host = cardsHost();
    // urutkan menurut waktu event: terbaru paling atas, terlama paling bawah
    const list = [...host.children].sort((x, y) => {
      const cx = x.__aj, cy = y.__aj;
      if (!cx || !cy) return 0;
      return (waktuEvent(cy) - waktuEvent(cx)) || (cy.touched - cx.touched);
    });
    list.forEach((box) => host.appendChild(box));
    // Mode fokus (klik nopol): hanya kartu itu yang tampil, kartu lain disembunyikan sementara.
    if (focusKey && !cards.has(focusKey)) focusKey = null;
    // kartu yang tampil penuh: yang terakhir diklik / event terbaru; sisanya diringkas 1 baris
    let buka = list.findIndex((b) => b.__aj && b.__aj.key === (focusKey || openKey));
    if (buka < 0) buka = 0;
    list.forEach((box, i) => {
      box.classList.toggle('aj-compact', i !== buka);
      box.style.display = focusKey ? (i === buka ? '' : 'none') : (i <= MAX_RINGKAS || i === buka || showAll) ? '' : 'none';
    });
    const summary = document.getElementById('aj-summary');
    const more = document.getElementById('aj-more');
    const total = [...cards.values()].reduce((n, c) => n + c.count, 0);
    summary.style.display = list.length > 1 || snoozed.size || focusKey ? 'flex' : 'none';
    document.getElementById('aj-summary-text').textContent = focusKey ? '🔎 Fokus • ' + (list.length - 1) + ' lainnya' : '🔔 ' + total + ' event • ' + list.length + ' kartu';
    const fb = document.getElementById('aj-focus-off'); if (fb) fb.style.display = focusKey ? '' : 'none'; const tsb = document.getElementById('aj-close-all'); if (tsb) tsb.style.display = focusKey ? 'none' : '';
    const chip = document.getElementById('aj-snooze-chip');
    chip.style.display = snoozed.size ? '' : 'none';
    chip.textContent = '⏸ ' + snoozed.size + ' ditunda ' + (snoozeListOpen ? '▴' : '▾');
    const hidden = list.length - 1 - MAX_RINGKAS;
    more.style.display = hidden > 0 && !focusKey ? 'block' : 'none';
    more.textContent = showAll ? 'Sembunyikan' : '+ ' + hidden + ' lainnya';
    updateTitleBlink();
  }
  function removeCard(c, animate) {
    for (const [k, v] of cards) if (v === c) cards.delete(k);
    if (animate) {
      c.box.classList.add('aj-out');
      setTimeout(() => { c.box.remove(); layout(); }, 200);
    } else { c.box.remove(); layout(); }
  }
  function snoozeCard(c) {
    removeCard(c, true);
    c.snoozeUntil = Date.now() + NANTI_MENIT * 60000;
    snoozed.set(c.key, c);
    setTimeout(() => { layout(); renderSnoozeList(); }, 250);
  }
  function bringToTop(c) {
    c.touched = Date.now();
    openKey = c.key;
    fillCard(c);
    if (!c.box.parentNode) cardsHost().prepend(c.box);
    layout();
  }
  const mmss = (det) => Math.floor(det / 60) + ':' + String(det % 60).padStart(2, '0');
  function slaOf(c) { return SLA_MENIT[String(c.kode)] || TUNGGU_MENIT; }
  function waktuMulaiSla(a) {
    const t = parseWaktu(a && (a.start_alert || a.time));
    return isNaN(t) || t > Date.now() ? Date.now() : t;
  }
  // Kondisi kendaraan dari bucket di Vehicle List GPS (mis. Muatan / Kosong / Bongkar / Di Depot) beserta warnanya.
  function bucketOf(a) {
    const vm = trackingComponent();
    if (!vm || !vm.vehicleBuckets) return null;
    const vb = vm.vehicleBuckets;
    const cand = [a.imei, typeof a.alert_group_id === 'string' ? a.alert_group_id.split('-')[0] : null].filter(Boolean).map(String);
    let b = null;
    for (const k of cand) if (vb[k]) { b = vb[k]; break; }
    if (!b) { // notif ADAS memakai IMEI kamera: cari kendaraan GPS lewat nopol
      const plate = rapatkan(String(a.plate || '').replace(/\s*-\s*(ADAS|GPS)\s*$/i, ''));
      const jalur = plate && cariJalur(vm.treeData, plate, []);
      const node = jalur && jalur[jalur.length - 1];
      if (node && vb[String(node.id)]) b = vb[String(node.id)];
    }
    if (!b) return { nama: 'Belum ada bucket', warna: '' };
    const info = (vm.bucketList || []).find((x) => String(x.id) === String(b.id)) || b;
    const nama = info.name || info.bucket_name || info.label || info.title || b.name || ('Bucket ' + b.id);
    return { nama: String(nama), warna: info.color || b.color || '' };
  }
  function warnaTeks(bg) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(String(bg).trim());
    if (!m) return '#fff';
    const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16));
    return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#101828' : '#fff';
  }
  function fillCard(c) {
    const a = c.a;
    const when = a.start_alert || a.time;
    c.tb.textContent = c.eventName;
    c.badge.textContent = c.count > 1 ? '×' + c.count : '';
    c.badge.style.display = c.count > 1 ? '' : 'none';
    const sla = slaOf(c);
    const sisa = Math.round((c.slaStart + sla * 60000 - Date.now()) / 1000); // detik
    const lewat = sisa < 0;
    c.sub.textContent = (a.plate || a.device_name || a.imei || '-') + ' • ' + (c.reminder ? 'pengingat • ' : '') + relTime(when);
    const w = document.createElement('span');
    w.className = 'aj-wait';
    w.textContent = lewat ? '⚠ lewat ' + mmss(-sisa) : '⏱ sisa ' + mmss(sisa);
    c.sub.appendChild(w);
    c.waitEl = w;
    c.box.classList.toggle('aj-late', lewat);
    const ulang = jumlahUlang(c.key);
    const berulang = ulang >= ULANG_JUMLAH;
    c.box.classList.toggle('aj-ulang', berulang);
    if (berulang) { const u = document.createElement('span'); u.className = 'aj-ulang-pill'; u.textContent = '🔁 ' + ulang + 'x/' + ULANG_MENIT + 'm'; c.sub.appendChild(u); }
    c.plate.textContent = a.plate || a.device_name || a.imei || '-';
    c.rows.innerHTML = '';
    const row = (ic, text) => {
      if (!text) return;
      const r = document.createElement('div'); r.className = 'aj-row';
      const i = document.createElement('i'); i.textContent = ic;
      const sp = document.createElement('span'); sp.textContent = text;
      r.append(i, sp); c.rows.appendChild(r);
    };
    row('🕒', fmtTime(when) + (c.count > 1 ? '  (muncul ' + c.count + 'x)' : ''));
    row('🔔', a.alert_text || a.title);
    if (berulang) row('🔁', 'BERULANG ' + ulang + 'x dalam ' + ULANG_MENIT + ' menit terakhir — perhatikan kendaraan ini!');
    const bk = bucketOf(a);
    if (bk) {
      const r = document.createElement('div'); r.className = 'aj-row';
      const i = document.createElement('i'); i.textContent = '📦';
      const sp = document.createElement('span'); sp.className = 'aj-bucket'; sp.textContent = bk.nama;
      if (bk.warna) { sp.style.background = bk.warna; sp.style.color = warnaTeks(bk.warna); } else sp.classList.add('aj-bucket-none');
      r.append(i, sp); c.rows.appendChild(r);
    }
    row('📍', a.address);
    row('⏱', 'SLA ' + sla + ' menit • ' + (lewat ? 'LEWAT SLA ' + mmss(-sisa) + ' — segera tangani!' : 'sisa ' + mmss(sisa)));
    c.slaEl = c.rows.lastChild && c.rows.lastChild.lastChild;
    c.filledAt = Date.now();
  }
  // Tiap detik: cukup perbarui angka hitung mundur (kartu lengkap digambar ulang tiap 30 detik / saat ada event).
  function tickCard(c) {
    if (!c.waitEl || !c.slaEl || Date.now() - (c.filledAt || 0) > 30000) { fillCard(c); return; }
    const sla = slaOf(c);
    const sisa = Math.round((c.slaStart + sla * 60000 - Date.now()) / 1000);
    const lewat = sisa < 0;
    c.waitEl.textContent = lewat ? '⚠ lewat ' + mmss(-sisa) : '⏱ sisa ' + mmss(sisa);
    c.slaEl.textContent = 'SLA ' + sla + ' menit • ' + (lewat ? 'LEWAT SLA ' + mmss(-sisa) + ' — segera tangani!' : 'sisa ' + mmss(sisa));
    if (c.box.classList.contains('aj-late') !== lewat) c.box.classList.toggle('aj-late', lewat);
  }
  function buildCard(a, eventName, kode, key) {
    const box = document.createElement('div');
    const level = levelOf(kode);
    box.className = 'aj-card aj-' + level;
    const head = document.createElement('div');
    head.className = 'aj-head';
    const icon = document.createElement('div');
    icon.className = 'aj-icon'; icon.textContent = level === 'lain' ? 'ℹ' : '⚠';
    const title = document.createElement('div');
    title.className = 'aj-title';
    const line = document.createElement('div'); line.className = 'aj-line';
    const tb = document.createElement('b');
    const badge = document.createElement('em'); badge.className = 'aj-badge';
    line.append(tb, badge);
    if (LEVEL[level]) { const lv = document.createElement('em'); lv.className = 'aj-lvl'; lv.textContent = LEVEL[level].nama; line.appendChild(lv); }
    const sub = document.createElement('span');
    title.append(line, sub);
    const x = document.createElement('button');
    x.className = 'aj-x'; x.type = 'button'; x.textContent = '✕'; x.title = 'Tutup sementara (muncul lagi ' + NANTI_MENIT + ' menit lagi)';
    head.append(icon, title, x);

    const body = document.createElement('div');
    body.className = 'aj-body';
    const plate = document.createElement('div'); plate.className = 'aj-plate';
    const rows = document.createElement('div');
    const note = document.createElement('div'); note.className = 'aj-note';
    note.textContent = 'Wajib ditindaklanjuti';
    body.append(plate, rows, note);

    const c = { key, box, count: 1, a, ids: new Set(), eventName, kode, level, tb, badge, sub, plate, rows, firstShown: Date.now(), touched: Date.now(), slaStart: waktuMulaiSla(a) };
    box.__aj = c;
    x.addEventListener('click', (e) => { e.stopPropagation(); snoozeCard(c); }); // ✕ = Nanti
    plate.title = 'Klik: fokus ke pop-up ini & buka kendaraan di Vehicle List GPS';
    plate.addEventListener('click', (e) => { e.stopPropagation(); focusKey = c.key; layout(); openVehicleList(c.a); });
    // Arahkan kursor ke pop-up (diam ~0,6 detik) = kendaraannya langsung dibuka di Vehicle List GPS.
    let hoverT = null;
    box.addEventListener('mouseenter', () => {
      if (!hoverAktif()) return;
      clearTimeout(hoverT);
      hoverT = setTimeout(() => {
        const pl = rapatkan(String(c.a.plate || '').replace(/\s*-\s*(ADAS|GPS)\s*$/i, ''));
        if (pl && pl !== lastHoverPlate) { lastHoverPlate = pl; openVehicleList(c.a); }
      }, 600);
    });
    box.addEventListener('mouseleave', () => clearTimeout(hoverT));
    head.addEventListener('click', () => { if (box.classList.contains('aj-compact')) bringToTop(c); });
    const btns = document.createElement('div');
    btns.className = 'aj-btns';
    const b1 = document.createElement('button');
    b1.type = 'button'; b1.className = 'aj-btn aj-btn-primary'; b1.textContent = 'Tindak lanjuti';
    b1.addEventListener('click', () => { catatTindak(c.ids, 'Klik Tindak lanjuti'); simpanRekap(); goToNotification(c.a); removeCard(c, true); });
    const b2 = document.createElement('button');
    b2.type = 'button'; b2.className = 'aj-btn aj-btn-ghost'; b2.textContent = 'Nanti (' + NANTI_MENIT + ' mnt)';
    b2.addEventListener('click', () => snoozeCard(c));
    btns.append(b1, b2);
    box.append(head, body, btns);
    return c;
  }
  // Riwayat event per kendaraan + jenis event, untuk menandai event yang berulang.
  const riwayat = new Map(); // key -> Map(id -> waktu event)
  function catatUlang(key, a) {
    const id = a.alert_group_id || a.id || Math.random();
    let t = parseWaktu(a.start_alert || a.time); if (isNaN(t)) t = Date.now();
    if (!riwayat.has(key)) riwayat.set(key, new Map());
    const m = riwayat.get(key); m.set(id, t);
    const lama = Date.now() - 3 * 3600000;
    m.forEach((v, k) => { if (v < lama) m.delete(k); });
  }
  function jumlahUlang(key) {
    const m = riwayat.get(key); if (!m) return 0;
    const dari = Date.now() - ULANG_MENIT * 60000;
    let n = 0; m.forEach((v) => { if (v >= dari) n++; });
    return n;
  }
  function showPopup(a, eventName, kode) {
    kode = kode != null ? String(kode) : alertCode(a);
    const key = String(a.plate || a.imei || '') + '|' + eventName;
    const sebelum = jumlahUlang(key);
    catatUlang(key, a);
    if (sebelum < ULANG_JUMLAH && jumlahUlang(key) >= ULANG_JUMLAH && seeded) { beep(); setTimeout(beep, 400); }
    const id = a.alert_group_id || a.id;
    const host = cardsHost();
    catatEvent(a, eventName, kode);
    const existing = cards.get(key) || snoozed.get(key);
    if (existing) {
      existing.count++;
      existing.a = a;
      if (id) existing.ids.add(id);
      if (snoozed.has(key)) return; // sedang ditunda: cukup dihitung, muncul lagi saat waktunya
      fillCard(existing);
      existing.box.classList.remove('aj-flash'); void existing.box.offsetWidth; existing.box.classList.add('aj-flash');
      bringToTop(existing);
      return;
    }
    const c = buildCard(a, eventName, kode, key);
    if (id) c.ids.add(id);
    fillCard(c);
    cards.set(key, c);
    host.prepend(c.box);
    openKey = key;
    layout();
  }

  // ---- Cek apakah event sudah ditindaklanjuti (oleh siapa pun)
  function isHandledItem(item, comp) {
    if (!item) return false;
    if (String(item.status || '').toUpperCase() === 'CLOSED') return true;
    if (item.audit_result != null && String(item.audit_result).trim() !== '') return true;
    try { if (comp && comp.isHandled && comp.isHandled(item)) return true; } catch (e) { /* abaikan */ }
    return false;
  }
  // ======================= REKAP (Excel) =======================
  // Setiap event yang muncul sebagai pop-up dicatat di browser ini (7 hari terakhir).
  const REKAP_KEY = 'autoJustifikasi.rekap.v1';
  let rekap = (() => { try { return JSON.parse(localStorage.getItem(REKAP_KEY) || '{}') || {}; } catch (e) { return {}; } })();
  let rekapDirty = false;
  function simpanRekap() {
    if (!rekapDirty) return;
    rekapDirty = false;
    const batas = Date.now() - 7 * 86400000;
    Object.keys(rekap).forEach((id) => { if ((rekap[id].e || rekap[id].m) < batas) delete rekap[id]; });
    try { localStorage.setItem(REKAP_KEY, JSON.stringify(rekap)); } catch (e) { /* penuh: abaikan */ }
  }
  function catatEvent(a, eventName, kode) {
    const id = a.alert_group_id || a.id;
    if (!id || rekap[id]) return;
    const t = parseWaktu(a.start_alert || a.time);
    rekap[id] = { e: isNaN(t) ? Date.now() : t, m: Date.now(), p: String(a.plate || a.device_name || a.imei || ''), n: eventName, k: String(kode), l: levelOf(kode), s: SLA_MENIT[String(kode)] || TUNGGU_MENIT, ad: a.address || '' };
    rekapDirty = true;
  }
  function catatTindak(ids, cara) {
    const now = Date.now();
    ids.forEach((id) => { const r = rekap[id]; if (r && !r.t) { r.t = now; r.c = cara; rekapDirty = true; } });
  }
  function catatSelesai(byId, comp) {
    const batas = Date.now() - 86400000;
    Object.keys(rekap).forEach((id) => {
      const r = rekap[id];
      if (r.d || r.m < batas) return;
      if ((byId.get(id) || []).some((x) => isHandledItem(x, comp))) {
        r.d = Date.now();
        if (!r.t) { r.t = r.d; r.c = 'Selesai (terdeteksi)'; }
        rekapDirty = true;
      }
    });
  }
  function shiftDari(ms) {
    const z = sDate(ms);
    const menit = z.getUTCHours() * 60 + z.getUTCMinutes();
    const awal = SHIFT.map((x) => { const [h, m] = x.mulai.split(':').map(Number); return { nama: x.nama, menit: h * 60 + m }; }).sort((x, y) => x.menit - y.menit);
    let pilih = null;
    for (const sh of awal) if (menit >= sh.menit) pilih = sh;
    let hari = z.getUTCDate();
    if (!pilih) { pilih = awal[awal.length - 1]; hari -= 1; } // lewat tengah malam: masih shift kemarin
    const mulai = sUtc(z.getUTCFullYear(), z.getUTCMonth(), hari, Math.floor(pilih.menit / 60), pilih.menit % 60);
    const sd = sDate(mulai);
    return { nama: pilih.nama, mulai, label: pad(sd.getUTCDate()) + '/' + pad(sd.getUTCMonth() + 1) + '/' + sd.getUTCFullYear() + ' ' + pilih.nama };
  }
  const pad = (n) => String(n).padStart(2, '0');
  // "07:00–15:00 WIB" atau, bila zona tampilan berbeda, "07:00–15:00 WIB = 08:00–16:00 WITA"
  function labelJam(m1, m2) {
    const geser = (hm) => { const [h, m] = hm.split(':').map(Number); const t = (h * 60 + m + (ZONA[zona] - ZONA[zonaShift]) * 60 + 1440) % 1440; return pad(Math.floor(t / 60)) + ':' + pad(t % 60); };
    const dasar = m1 + '–' + m2 + ' ' + zonaShift;
    return zona === zonaShift ? dasar : dasar + ' = ' + geser(m1) + '–' + geser(m2) + ' ' + zona;
  }
  const tglStr = (ms) => { const d = zDate(ms); return pad(d.getUTCDate()) + '/' + pad(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear(); };
  const isoTgl = (ms) => { const d = sDate(ms); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
  const jamStr = (ms) => { const d = zDate(ms); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ':' + pad(d.getUTCSeconds()); };
  const durStr = (det) => (det < 0 ? '-' : '') + Math.floor(Math.abs(det) / 60) + ':' + pad(Math.abs(det) % 60);
  const NAMA_LEVEL = (l) => (LEVEL[l] ? LEVEL[l].nama : '-');
  function statusOf(r) {
    if (!r.t) return 'Belum ditindaklanjuti';
    return (r.t - r.e) / 1000 <= r.s * 60 ? 'Dalam SLA' : 'Lewat SLA';
  }
  // ---- Penulis .xlsx sederhana (tanpa library): zip tanpa kompresi + XML lembar kerja.
  const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    const enc = new TextEncoder(); const parts = []; const central = []; let off = 0;
    const u16 = (v) => [v & 255, (v >>> 8) & 255]; const u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    files.forEach((f) => {
      const name = enc.encode(f.name); const data = enc.encode(f.data); const crc = crc32(data);
      const head = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
      parts.push(new Uint8Array(head), name, data);
      central.push([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off)), name);
      off += head.length + name.length + data.length;
    });
    let size = 0; const cparts = [];
    central.forEach((c) => { const a = c instanceof Uint8Array ? c : new Uint8Array(c); cparts.push(a); size += a.length; });
    const end = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(size), u32(off), u16(0)));
    return new Blob(parts.concat(cparts, [end]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const kol = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  // sel: angka -> angka; string -> teks; {v, s} -> dengan gaya (1 judul, 2 hijau, 3 merah, 4 abu, 5 tebal)
  function sheetXml(rows, lebar) {
    const body = rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((c, ci) => {
      if (c == null || c === '') return '';
      const v = typeof c === 'object' ? c.v : c; const st = typeof c === 'object' && c.s ? ' s="' + c.s + '"' : '';
      const ref = kol(ci) + (ri + 1);
      return typeof v === 'number' ? '<c r="' + ref + '"' + st + '><v>' + v + '</v></c>' : '<c r="' + ref + '"' + st + ' t="inlineStr"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>';
    }).join('') + '</row>').join('');
    const cols = '<cols>' + lebar.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols>';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' + cols + '<sheetData>' + body + '</sheetData></worksheet>';
  }
  function buatXlsx(sheets) {
    const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
    const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet ' + ns + '>'
      + '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
      + '<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
      + '<fill><patternFill patternType="solid"><fgColor rgb="FF004AAD"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFC6EFCE"/></patternFill></fill>'
      + '<fill><patternFill patternType="solid"><fgColor rgb="FFFFC7CE"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAECF0"/></patternFill></fill></fills>'
      + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + '<cellXfs count="6">' + [[0, 0], [1, 2], [0, 3], [0, 4], [0, 5], [2, 0]].map(([f, fi]) => '<xf numFmtId="0" fontId="' + f + '" fillId="' + fi + '" borderId="0" xfId="0"' + (f ? ' applyFont="1"' : '') + (fi ? ' applyFill="1"' : '') + '/>').join('') + '</cellXfs>'
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    const files = [
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((x, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook ' + ns + ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((x, i) => '<sheet name="' + esc(x.nama) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((x, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'xl/styles.xml', data: styles },
    ].concat(sheets.map((x, i) => ({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(x.rows, x.lebar) })));
    return zip(files);
  }
  // Rentang waktu sebuah shift pada tanggal tertentu ('YYYY-MM-DD'); shift 'all' = 1 hari operasional.
  function rentangShift(tanggal, shift) {
    const [y, mo, d] = String(tanggal).split('-').map(Number);
    const jam = (x) => x.mulai.split(':').map(Number);
    const i = shift === 'all' ? 0 : Number(shift);
    const [h1, m1] = jam(SHIFT[i]);
    const dari = sUtc(y, mo - 1, d, h1, m1);
    if (shift === 'all') return { dari, sampai: dari + 86400000, label: tanggal + ' semua shift ' + zonaShift + (zonaShift !== zona ? ' jam ' + zona : '') };
    const nxt = SHIFT[(i + 1) % SHIFT.length];
    const [h2, m2] = jam(nxt);
    let sampai = sUtc(y, mo - 1, d, h2, m2);
    if (sampai <= dari) sampai += 86400000;
    return { dari, sampai, label: tanggal + ' ' + SHIFT[i].nama + ' ' + zonaShift + (zonaShift !== zona ? ' jam ' + zona : '') };
  }
  function downloadRekap(tanggal, shift) {
    simpanRekap();
    if (!tanggal) { const t = shiftDari(Date.now()); tanggal = isoTgl(t.mulai); shift = String(SHIFT.findIndex((x) => x.nama === t.nama)); }
    const rg = rentangShift(tanggal, shift == null ? 'all' : shift);
    const list = Object.keys(rekap).map((id) => Object.assign({ id }, rekap[id])).filter((r) => r.e >= rg.dari && r.e < rg.sampai).sort((x, y) => x.e - y.e);
    if (!list.length) { toast('Belum ada event tercatat untuk ' + rg.label + '.', '#B54708'); return; }
    const H = (t) => ({ v: t, s: 1 });
    // Lembar Ringkasan: per shift, lalu per event
    const ring = [[H('Shift (jadwal ' + zonaShift + ')'), H('Total event'), H('Dalam SLA'), H('Lewat SLA'), H('Belum ditindaklanjuti'), H('% Dalam SLA'), H('Rata-rata respons (mnt:dtk)')]];
    const grup = (keyFn) => { const m = new Map(); list.forEach((r) => { const k = keyFn(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return m; };
    const baris = (label, arr) => {
      const dalam = arr.filter((r) => statusOf(r) === 'Dalam SLA').length;
      const lewat = arr.filter((r) => statusOf(r) === 'Lewat SLA').length;
      const resp = arr.filter((r) => r.t).map((r) => Math.round((r.t - r.e) / 1000));
      const rata = resp.length ? Math.round(resp.reduce((x, y) => x + y, 0) / resp.length) : null;
      return [label, arr.length, dalam, lewat, arr.length - dalam - lewat, arr.length ? Math.round((dalam / arr.length) * 1000) / 10 : 0, rata == null ? '-' : durStr(rata)];
    };
    grup((r) => shiftDari(r.e).label).forEach((arr, k) => ring.push(baris(k, arr)));
    ring.push([], [H('Event'), H('Total event'), H('Dalam SLA'), H('Lewat SLA'), H('Belum ditindaklanjuti'), H('% Dalam SLA'), H('Rata-rata respons (mnt:dtk)')]);
    grup((r) => r.n).forEach((arr, k) => ring.push(baris(k, arr)));
    ring.push([], [{ v: 'Total', s: 5 }].concat(baris('', list).slice(1)));
    // Lembar Detail
    const det = [[H('Tanggal'), H('Shift'), H('Waktu event (' + zona + ')'), H('Nopol'), H('Event'), H('Level'), H('SLA (mnt)'), H('Muncul di pop-up (' + zona + ')'), H('Ditindaklanjuti (' + zona + ')'), H('Cara'), H('Lama respons (mnt:dtk)'), H('Status'), H('Alamat'), H('Alert group ID')]];
    list.forEach((r) => {
      const st = statusOf(r);
      det.push([tglStr(r.e), shiftDari(r.e).label, jamStr(r.e), r.p, r.n, NAMA_LEVEL(r.l), r.s, jamStr(r.m), r.t ? jamStr(r.t) : '', r.c || '', r.t ? durStr(Math.round((r.t - r.e) / 1000)) : '', { v: st, s: st === 'Dalam SLA' ? 2 : st === 'Lewat SLA' ? 3 : 4 }, r.ad, r.id]);
    });
    const blob = buatXlsx([
      { nama: 'Ringkasan', rows: ring, lebar: [28, 12, 12, 12, 20, 12, 24] },
      { nama: 'Detail', rows: det, lebar: [11, 18, 10, 16, 32, 12, 9, 15, 15, 20, 20, 20, 50, 40] },
    ]);
    const nama = 'Rekap-Event-' + rg.label.replace(/\s+/g, '-') + '.xlsx';
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = nama;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('📊 ' + nama + ' (' + list.length + ' event) diunduh');
  }

  function syncHandled(list) {
    const comp = notifComponent();
    const byId = new Map();
    list.forEach((x) => {
      const id = x.alert_group_id || x.id;
      if (!id) return;
      if (!byId.has(id)) byId.set(id, []);
      byId.get(id).push(x);
    });
    (comp && comp.tableNotificationList || []).forEach((x) => {
      const id = x.alert_group_id; if (!id) return;
      if (!byId.has(id)) byId.set(id, []);
      byId.get(id).push(x);
    });
    const done = (c) => c.ids.size > 0 && [...c.ids].every((id) => (byId.get(id) || []).some((x) => isHandledItem(x, comp)));
    catatSelesai(byId, comp);
    [...cards.values()].forEach((c) => {
      if (done(c)) { removeCard(c, true); toast('✓ ' + c.eventName + ' (' + (c.a.plate || '') + ') sudah ditindaklanjuti', '#039855'); }
    });
    const now = Date.now();
    [...snoozed.values()].forEach((c) => {
      if (done(c)) { snoozed.delete(c.key); return; }
      if (now >= c.snoozeUntil) { unsnooze(c); beep(); }
    });
    renderSnoozeList();
    simpanRekap();
  }
  function unsnooze(c) {
    snoozed.delete(c.key);
    const nc = buildCard(c.a, c.eventName, c.kode, c.key);
    nc.ids = c.ids; nc.count = c.count; nc.firstShown = c.firstShown; nc.reminder = true; nc.slaStart = c.slaStart;
    fillCard(nc);
    cards.set(nc.key, nc);
    cardsHost().prepend(nc.box);
    layout();
    notifyDesktop(nc, true);
    return nc;
  }

  // ---- Daftar event yang ditunda (klik "ditunda" di bar ringkasan)
  let snoozeListOpen = false;
  function fmtCountdown(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }
  function renderSnoozeList() {
    const box = document.getElementById('aj-snoozelist');
    if (!box) return;
    if (!snoozeListOpen || snoozed.size === 0) { box.style.display = 'none'; if (snoozed.size === 0) snoozeListOpen = false; return; }
    box.style.display = 'block';
    box.innerHTML = '';
    const items = [...snoozed.values()].sort((a, b) => a.snoozeUntil - b.snoozeUntil);
    items.forEach((c) => {
      const r = document.createElement('div');
      r.className = 'aj-sz aj-' + c.level;
      const info = document.createElement('div');
      info.className = 'aj-sz-info';
      const t = document.createElement('b');
      t.textContent = c.eventName + (c.count > 1 ? ' ×' + c.count : '');
      const sub = document.createElement('span');
      sub.textContent = (c.a.plate || '-') + ' • muncul lagi ' + fmtCountdown(c.snoozeUntil - Date.now());
      info.append(t, sub);
      const show = document.createElement('button');
      show.type = 'button'; show.textContent = 'Tampilkan'; show.className = 'aj-sz-btn';
      show.addEventListener('click', () => { const nc = unsnooze(c); bringToTop(nc); renderSnoozeList(); });
      const go = document.createElement('button');
      go.type = 'button'; go.textContent = 'Tindak lanjuti'; go.className = 'aj-sz-btn aj-sz-primary';
      go.addEventListener('click', () => { catatTindak(c.ids, 'Klik Tindak lanjuti'); simpanRekap(); snoozed.delete(c.key); goToNotification(c.a); layout(); renderSnoozeList(); });
      r.append(info, show, go);
      box.appendChild(r);
    });
  }

  // ---- Notifikasi desktop & judul tab berkedip
  const baseTitle = document.title;
  let blinkTimer = null;
  function pageHidden() { return document.hidden || !document.hasFocus(); }
  function updateTitleBlink() {
    const n = cards.size;
    if (NOTIF_DESKTOP && n > 0 && pageHidden()) {
      if (!blinkTimer) {
        let on = false;
        blinkTimer = setInterval(() => {
          on = !on;
          document.title = on ? '🔴 (' + cards.size + ') Event belum ditangani' : baseTitle;
          if (!pageHidden() || cards.size === 0) { clearInterval(blinkTimer); blinkTimer = null; document.title = baseTitle; }
        }, 1000);
      }
    }
  }
  function askNotifPermission() {
    if (!NOTIF_DESKTOP || !('Notification' in window)) return;
    if (Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  }
  function notifyDesktop(c, reminder) {
    updateTitleBlink();
    if (!NOTIF_DESKTOP || !('Notification' in window) || Notification.permission !== 'granted' || !pageHidden()) return;
    try {
      const n = new Notification((reminder ? '⏰ Pengingat: ' : '⚠ ') + c.eventName, {
        body: (c.a.plate || '-') + '\n' + (c.a.alert_text || c.a.title || '') + '\nKlik untuk menindaklanjuti',
        tag: 'aj-' + c.key,
        requireInteraction: c.level === 'super' || c.level === 'high',
      });
      n.onclick = () => { window.focus(); bringToTop(c); n.close(); };
    } catch (e) { /* abaikan */ }
  }

  function checkAlerts() {
    let list;
    try { list = collectAlerts(); } catch (e) { return; }
    const fresh = [];
    list.forEach((a) => {
      const id = a.alert_group_id || a.id;
      if (!id || seen.has(id)) return;
      seen.add(id);
      const kode = alertCode(a);
      learnType(kode, a);
      if (popupCodes.has(kode) && !isHandledItem(a)) fresh.push([a, kode]);
    });
    if (!seeded) { // pertama kali aktif: munculkan event yang masih Open & belum ditangani
      seeded = true;
      const comp = notifComponent();
      const byId = new Map();
      list.forEach((x) => { const id = x.alert_group_id || x.id; if (!id) return; if (!byId.has(id)) byId.set(id, []); byId.get(id).push(x); });
      const batas = Math.min(shiftDari(Date.now()).mulai, Date.now() - AWAL_MIN_MENIT * 60000);
      const awal = fresh.filter(([a]) => {
        const id = a.alert_group_id || a.id;
        if ((byId.get(id) || []).some((x) => isHandledItem(x, comp))) return false;
        const t = parseWaktu(a.start_alert || a.time);
        return !isNaN(t) && t >= batas;
      });
      awal.sort((x, y) => parseWaktu(x[0].start_alert || x[0].time) - parseWaktu(y[0].start_alert || y[0].time));
      awal.forEach(([a, kode]) => showPopup(a, namaAlert(kode, a), kode));
      if (awal.length) { beep(); toast('🔔 ' + awal.length + ' event Open yang belum ditangani dimunculkan'); }
      return;
    }
    if (fresh.length) {
      fresh.forEach(([a, kode]) => {
        showPopup(a, namaAlert(kode, a), kode);
        const c = cards.get(String(a.plate || a.imei || '') + '|' + namaAlert(kode, a));
        if (c) notifyDesktop(c, false);
      });
      beep();
    }
    syncHandled(list);
  }
  const watched = new WeakSet();
  const unwatchers = [];
  let checkQueued = false;
  function queueCheck() {
    if (checkQueued) return;
    checkQueued = true;
    Promise.resolve().then(() => { checkQueued = false; if (window.__autoJustifikasi) checkAlerts(); });
  }
  function watchSources() {
    (function walk(vm, d) {
      if (!vm || d > 40) return;
      if (!watched.has(vm)) {
        const keys = ['alertGroupItems', 'notificationList'].filter((k) => Array.isArray((vm.$data || {})[k]));
        if (vm.$props && Array.isArray(vm.$props.newNotification)) keys.push('newNotification');
        if (keys.length) {
          watched.add(vm);
          keys.forEach((k) => { try { unwatchers.push(vm.$watch(k, queueCheck)); } catch (e) { /* abaikan */ } });
        }
      }
      (vm.$children || []).forEach((c) => walk(c, d + 1));
    })(rootVm(), 0);
  }
  const timers = [];
  if (POPUP_AKTIF) {
    ensureGear();
    timers.push(setInterval(ensureGear, 3000));
    // Posisi pop-up diperbarui setiap frame layar supaya ikut bergerak bersamaan dengan menu kiri (tanpa jeda).
    let rafOn = true;
    let notifCache = null;
    let modalCache = null;
    (function follow() {
      if (!rafOn) return;
      if (stack && document.body.contains(stack) && stack.childElementCount) {
        ensureStack();
        // Saat jendela aplikasi (List Notifications, Show Detail / Incident Center, form eskalasi) terbuka, pop-up disembunyikan
        // supaya tidak menutupi isinya. Muncul lagi otomatis setelah jendela ditutup.
        if (!modalCache || Date.now() - modalCache.t > 150) modalCache = { t: Date.now(), v: [...document.querySelectorAll('.con-vs-popup')].some((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden') };
        const modal = modalCache.v;
        if (!notifCache || Date.now() - notifCache.t > 1000) notifCache = { t: Date.now(), c: notifComponent() };
        const drawer = !!(notifCache.c && notifCache.c.tableDrawer); // List Notifications terbuka
        const want = modal || drawer ? 'none' : '';
        if (stack.style.display !== want) stack.style.display = want;
      }
      requestAnimationFrame(follow);
    })();
    timers.push({ stopRaf: () => { rafOn = false; } });
    fetchAlertTypes();
    checkAlerts();
    timers.push(setInterval(checkAlerts, 2000));
    // Daftar notifikasi aplikasi hanya menyimpan ~20 event terbaru (kadang < 1 menit saat ramai).
    // Supaya tidak ada yang terlewat, setiap perubahan daftar langsung diperiksa (tidak menunggu timer,
    // yang diperlambat Chrome saat tab tidak dilihat).
    watchSources();
    timers.push(setInterval(watchSources, 3000));
    // Daftar bucket aplikasi hanya dimuat sekali saat halaman dibuka. Kalau saat itu gagal (kosong),
    // menu klik-kanan Bucket jadi kosong: muat ulang daftarnya (hanya membaca, tidak mengubah bucket).
    const cekBucket = () => {
      const vm = trackingComponent();
      if (vm && Array.isArray(vm.bucketList) && vm.bucketList.length === 0 && typeof vm.getBucketList === 'function') { try { vm.getBucketList(); } catch (e) { /* abaikan */ } }
    };
    cekBucket();
    timers.push(setInterval(cekBucket, 30000));
    setTimeout(prefetchAutoPilot, 4000);
    timers.push(setInterval(() => { if (snoozeListOpen) renderSnoozeList(); }, 1000));
    timers.push(setInterval(() => { cards.forEach(tickCard); updateTitleBlink(); }, 1000)); // hitung mundur SLA
    askNotifPermission();
  }
  // ================================================================

  function scanAll() {
    document.querySelectorAll('.cc-escalation-form').forEach(handleForm);
  }

  const observer = new MutationObserver(scanAll);
  observer.observe(document.body, { childList: true, subtree: true });

  // Tombol ✕: matikan semua fitur & bersihkan halaman. Klik bookmark lagi untuk mengaktifkan.
  function shutdown(diam) {
    unwatchers.forEach((u) => { try { u(); } catch (e) { /* abaikan */ } });
    timers.forEach((t) => (t && t.stopRaf ? t.stopRaf() : clearInterval(t)));
    clearInterval(highlightTimer);
    clearInterval(blinkTimer); document.title = baseTitle;
    observer.disconnect();
    ['aj-gear', 'aj-settings'].forEach((id) => { const e = document.getElementById(id); if (e) e.remove(); });
    if (stack) stack.remove();
    const st = document.getElementById('aj-style'); if (st) st.remove();
    document.querySelectorAll('.auto-justifikasi-bar').forEach((e) => e.remove());
    delete window.__autoJustifikasi;
    if (diam !== true) toast('Template Justifikasi dimatikan', '#475467');
  }
  scanAll();
  window.__autoJustifikasi = { TEMPLATE, findEventName, showPopup, checkAlerts, openSettings, alertTypeList, shutdown, goToNotification, _cards: cards, _snoozed: snoozed, _sync: syncHandled, downloadRekap, _rekap: () => rekap, openVehicleList, _ap: { cocok: apCocok, sync: syncAutoPilot, load: loadAutoPilot, prefetch: prefetchAutoPilot, ada: () => !!apText }, version: VERSI };
  toast('✓ Template Justifikasi aktif (v' + VERSI + ')');
})();
