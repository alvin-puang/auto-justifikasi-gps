// ==UserScript==
// @name         Template Justifikasi Otomatis - ElnusaGPS / PetrofinGPS
// @namespace    elnusagps-justifikasi
// @version      2.7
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
  const VERSI = '2.13';
  function toast(msg, color) {
    const t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:2147483647;background:' + (color || '#004AAD') + ';color:#fff;padding:10px 18px;border-radius:8px;font:600 14px system-ui,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.25);';
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }
  if (window.__autoJustifikasi) { toast('✓ Template Justifikasi sudah aktif'); return; }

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
  const NOTIF_DESKTOP = true; // notifikasi Windows/Chrome + judul tab berkedip saat tab tidak dilihat
  // Tingkat bahaya per kode alert (sisanya = 'sedang').
  const LEVEL_TINGGI = ['1', '247', '402', '6', '7', '8', '314', '404', '151', '154', '143', '160', '149', '148', '161', '205', '41', '48', '45', '302', '318', '2', '351', '312'];
  const LEVEL_RENDAH = ['300', '301', '304', '305', '306', '308'];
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
  const DEFAULT_CODES = []; // awalnya tidak ada yang dicentang
  function loadCodes() {
    try {
      const v = JSON.parse(localStorage.getItem(STORE_KEY));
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
  // Rentang jam pop-up (Start Time - End Time). Kosong = sepanjang hari. Bisa melewati tengah malam (22:00 - 06:00).
  const JAM_KEY = 'autoJustifikasi.jam';
  function loadJam() { try { const v = JSON.parse(localStorage.getItem(JAM_KEY)); if (v && typeof v === 'object') return { mulai: v.mulai || '', selesai: v.selesai || '' }; } catch (e) { /* abaikan */ } return { mulai: '', selesai: '' }; }
  let jam = loadJam();
  function saveJam(v) { jam = { mulai: v.mulai || '', selesai: v.selesai || '' }; localStorage.setItem(JAM_KEY, JSON.stringify(jam)); updateGearLabel(); }
  const keMenit = (hhmm) => { const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  const RE_TGL = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/;
  const keTanggal = (v) => { const m = RE_TGL.exec(v || ''); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : null; };
  const fmtTgl = (v) => { const m = RE_TGL.exec(v || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] + ' ' + m[4] + ':' + m[5] : (v || ''); };
  function dalamJam(a) {
    const t1 = keTanggal(jam.mulai); const t2 = keTanggal(jam.selesai);
    if (t1 || t2) { // rentang tanggal + jam (seperti filter List Notifications)
      let d = new Date(a && (a.start_alert || a.time));
      if (isNaN(d)) d = new Date();
      if (t1 && d < t1) return false;
      if (t2 && d > new Date(t2.getTime() + 59999)) return false;
      return true;
    }
    const m1 = keMenit(jam.mulai); const m2 = keMenit(jam.selesai);
    if (m1 == null && m2 == null) return true;
    let d = new Date(a && (a.start_alert || a.time));
    if (isNaN(d)) d = new Date();
    const t = d.getHours() * 60 + d.getMinutes();
    if (m1 != null && m2 == null) return t >= m1;
    if (m1 == null && m2 != null) return t <= m2;
    return m1 <= m2 ? (t >= m1 && t <= m2) : (t >= m1 || t <= m2);
  }
  const teksJam = () => {
    if (!jam.mulai && !jam.selesai) return '';
    const pendek = (v) => { const m = RE_TGL.exec(v || ''); return m ? m[3] + '/' + m[2] + ' ' + m[4] + ':' + m[5] : v; };
    if (keTanggal(jam.mulai) || keTanggal(jam.selesai)) return (jam.mulai ? pendek(jam.mulai) : '…') + ' – ' + (jam.selesai ? pendek(jam.selesai) : '…');
    return (jam.mulai || '00:00') + '–' + (jam.selesai || '23:59');
  };
  // Kalender pilih tanggal + jam, tampilannya meniru filter Start Time / End Time di List Notifications.
  const BULAN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const pad2 = (n) => String(n).padStart(2, '0');
  function bukaKalender(input) {
    const old = document.getElementById('aj-cal');
    if (old) { const same = old.__for === input; old.remove(); if (same) return; }
    const awal = keTanggal(input.dataset.v) || (() => { const d = new Date(); d.setSeconds(0, 0); d.setHours(0, 0); return d; })();
    let pilih = keTanggal(input.dataset.v);
    let tahun = awal.getFullYear(); let bulan = awal.getMonth();
    let jamV = awal.getHours(); let menitV = awal.getMinutes();
    const cal = document.createElement('div');
    cal.id = 'aj-cal'; cal.__for = input;
    const r = input.getBoundingClientRect();
    const W = 308;
    cal.style.cssText = 'position:fixed;z-index:2147483647;width:' + W + 'px;background:#fff;border-radius:10px;box-shadow:0 10px 30px rgba(16,24,40,.25);font:14px system-ui,sans-serif;color:#344054;user-select:none;';
    cal.style.left = Math.max(8, Math.min(window.innerWidth - W - 8, r.left)) + 'px';
    const tinggi = 360;
    cal.style.top = (r.bottom + 6 + tinggi > window.innerHeight ? Math.max(8, r.top - tinggi - 6) : r.bottom + 6) + 'px';
    const simpan = () => {
      if (!pilih) return;
      const v = pilih.getFullYear() + '-' + pad2(pilih.getMonth() + 1) + '-' + pad2(pilih.getDate()) + ' ' + pad2(jamV) + ':' + pad2(menitV);
      input.dataset.v = v; input.value = fmtTgl(v);
    };
    function render() {
      cal.innerHTML = '';
      const hd = document.createElement('div');
      hd.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:12px 12px 6px;';
      const nav = (t, d) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.style.cssText = 'border:0;background:none;font-size:20px;cursor:pointer;color:#344054;padding:0 8px;'; b.onclick = (e) => { e.stopPropagation(); bulan += d; if (bulan < 0) { bulan = 11; tahun--; } if (bulan > 11) { bulan = 0; tahun++; } render(); }; return b; };
      const mid = document.createElement('div');
      mid.style.cssText = 'display:flex;align-items:center;gap:8px;';
      const sel = document.createElement('select');
      sel.style.cssText = 'border:1px solid #D0D5DD;border-radius:6px;padding:2px 4px;font-size:14px;background:#fff;';
      BULAN.forEach((n, i) => { const o = document.createElement('option'); o.value = i; o.textContent = n; if (i === bulan) o.selected = true; sel.appendChild(o); });
      sel.onchange = () => { bulan = +sel.value; render(); };
      const th = document.createElement('input');
      th.type = 'number'; th.value = tahun;
      th.style.cssText = 'width:64px;border:0;font-size:20px;font-weight:700;color:#475467;';
      th.onchange = () => { tahun = +th.value || tahun; render(); };
      mid.append(sel, th);
      hd.append(nav('‹', -1), mid, nav('›', 1));
      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(7,1fr);gap:2px;padding:0 10px 8px;text-align:center;';
      ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((d) => { const e = document.createElement('div'); e.textContent = d; e.style.cssText = 'font-size:12px;font-weight:600;color:#667085;padding:4px 0;'; grid.appendChild(e); });
      const mulai = new Date(tahun, bulan, 1 - new Date(tahun, bulan, 1).getDay());
      const hariIni = new Date();
      for (let i = 0; i < 42; i++) {
        const d = new Date(mulai.getFullYear(), mulai.getMonth(), mulai.getDate() + i);
        const e = document.createElement('div');
        e.textContent = d.getDate();
        const luar = d.getMonth() !== bulan;
        const sama = (x) => x && x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth() && x.getDate() === d.getDate();
        let css = 'width:34px;height:34px;line-height:34px;margin:0 auto;border-radius:50%;cursor:pointer;font-size:13px;';
        css += luar ? 'color:#C0C5CE;' : 'color:#344054;';
        if (sama(hariIni)) css += 'border:1px solid #98A2B3;line-height:32px;';
        if (sama(pilih)) css += 'background:#2E90FA;color:#fff;border:0;line-height:34px;';
        e.style.cssText = css;
        e.onmouseenter = () => { if (!sama(pilih)) e.style.background = '#F2F4F7'; };
        e.onmouseleave = () => { if (!sama(pilih)) e.style.background = ''; };
        e.onclick = (ev) => { ev.stopPropagation(); pilih = d; tahun = d.getFullYear(); bulan = d.getMonth(); simpan(); render(); };
        grid.appendChild(e);
      }
      const time = document.createElement('div');
      time.style.cssText = 'display:flex;align-items:center;justify-content:space-around;border-top:1px solid #EAECF0;padding:8px 12px;';
      const num = (val, max, set, bold) => {
        const i = document.createElement('input');
        i.type = 'number'; i.min = 0; i.max = max; i.value = pad2(val);
        i.style.cssText = 'width:60px;text-align:center;border:0;font-size:18px;color:#344054;background:none;' + (bold ? 'font-weight:700;' : '');
        i.onchange = () => { let n = parseInt(i.value, 10); if (isNaN(n)) n = 0; n = Math.max(0, Math.min(max, n)); i.value = pad2(n); set(n); if (!pilih) pilih = new Date(tahun, bulan, (hariIni.getMonth() === bulan && hariIni.getFullYear() === tahun) ? hariIni.getDate() : 1); simpan(); };
        return i;
      };
      const colon = document.createElement('span'); colon.textContent = ':'; colon.style.cssText = 'font-size:18px;';
      const ok = document.createElement('button');
      ok.type = 'button'; ok.textContent = 'OK';
      ok.style.cssText = 'border:0;background:#2E90FA;color:#fff;border-radius:6px;padding:5px 12px;font-weight:600;cursor:pointer;';
      ok.onclick = (e) => { e.stopPropagation(); simpan(); cal.remove(); };
      time.append(num(jamV, 23, (n) => { jamV = n; }, true), colon, num(menitV, 59, (n) => { menitV = n; }, false), ok);
      cal.append(hd, grid, time);
    }
    render();
    cal.addEventListener('mousedown', (e) => e.stopPropagation());
    document.body.appendChild(cal);
    setTimeout(() => {
      const luar = (e) => { if (!cal.contains(e.target) && e.target !== input) { cal.remove(); document.removeEventListener('mousedown', luar, true); } };
      document.addEventListener('mousedown', luar, true);
    }, 0);
  }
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
    if (gearLabel) gearLabel.textContent = '🔔 Pop-up: ' + popupCodes.size + ' alert' + (teksJam() ? '  ·  ⏰ ' + teksJam() : '') + '  ·  v' + VERSI;
  }
  function openSettings() {
    const old = document.getElementById('aj-settings');
    if (old) { old.remove(); const c = document.getElementById('aj-cal'); if (c) c.remove(); return; }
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
    const jamBox = document.createElement('div');
    jamBox.style.cssText = 'display:flex;gap:8px;align-items:flex-end;margin-top:8px;';
    const mkJam = (label, val) => {
      const w = document.createElement('label');
      w.style.cssText = 'flex:1;display:flex;flex-direction:column;gap:2px;font-size:11px;font-weight:600;color:#667085;';
      const i = document.createElement('input');
      i.type = 'text'; i.readOnly = true; i.placeholder = label;
      i.dataset.v = keTanggal(val) ? val : ''; i.value = fmtTgl(i.dataset.v);
      i.style.cssText = 'padding:6px 8px;border:1px solid #D0D5DD;border-radius:6px;font-size:13px;color:#161B22;cursor:pointer;background:#fff;width:100%;box-sizing:border-box;';
      i.addEventListener('click', (e) => { e.preventDefault(); bukaKalender(i); });
      w.append(label, i);
      jamBox.appendChild(w);
      return i;
    };
    const jamMulai = mkJam('Start Time', jam.mulai);
    const jamSelesai = mkJam('End Time', jam.selesai);
    const jamClear = document.createElement('button');
    jamClear.type = 'button'; jamClear.textContent = 'Hapus';
    jamClear.title = 'Kosongkan: pop-up muncul untuk semua waktu';
    jamClear.style.cssText = 'border:1px solid #D0D5DD;background:#fff;border-radius:6px;padding:6px 8px;cursor:pointer;font-size:12px;color:#344054;';
    jamClear.addEventListener('click', () => { [jamMulai, jamSelesai].forEach((i) => { i.value = ''; i.dataset.v = ''; }); const c = document.getElementById('aj-cal'); if (c) c.remove(); });
    jamBox.appendChild(jamClear);
    const jamNote = document.createElement('div');
    jamNote.style.cssText = 'font-size:11px;color:#667085;margin-top:4px;';
    jamNote.textContent = 'Pop-up hanya untuk event yang Start Alert-nya di antara Start Time dan End Time. Kosong = semua waktu.';
    head.append(jamBox, jamNote);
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
    if ('Notification' in window && Notification.permission !== 'granted') {
      const nb = mk('🔔 Izinkan notifikasi Windows', false, () => Notification.requestPermission().then((p) => { nb.textContent = p === 'granted' ? '✓ Notifikasi aktif' : 'Notifikasi ditolak di browser'; }));
      nb.style.margin = '0 14px 8px';
      wrap.appendChild(nb);
    }
    foot.append(
      mk('Semua', false, () => setAll(true)),
      mk('Kosongkan', false, () => setAll(false)),
      mk('Simpan', true, () => { saveCodes(chosen); saveJam({ mulai: jamMulai.dataset.v, selesai: jamSelesai.dataset.v }); const cal = document.getElementById('aj-cal'); if (cal) cal.remove(); wrap.remove(); toast('✓ Pop-up untuk ' + chosen.size + ' alert type disimpan' + (teksJam() ? ' (jam ' + teksJam() + ')' : '')); })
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
  function fmtTime(t) {
    const d = new Date(t);
    return isNaN(d) ? (t || '') : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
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
  function loadAutoPilot() {
    if (window.ElnusaAutoPilot && window.ElnusaAutoPilot.__bm) return Promise.resolve(window.ElnusaAutoPilot);
    if (apLoading) return apLoading;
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
      .aj-card{--c1:#D92D20;--c2:#F04438;--c3:#FEE4E2}.aj-card.aj-sedang{--c1:#DC6803;--c2:#F79009;--c3:#FEF0C7}.aj-card.aj-rendah{--c1:#1849A9;--c2:#2E90FA;--c3:#D1E9FF}
      .aj-head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:linear-gradient(135deg,var(--c1),var(--c2));color:#fff}
      .aj-icon{width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;font-size:18px;flex:none;animation:aj-pulse 1.6s infinite}
      @keyframes aj-pulse{0%,100%{box-shadow:0 0 0 0 rgba(255,255,255,.5)}50%{box-shadow:0 0 0 8px rgba(255,255,255,0)}}
      .aj-title{flex:1;min-width:0}
      .aj-title b{font-size:15px;line-height:1.2}
      .aj-title span{display:block;font-size:11px;opacity:.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .aj-x{background:rgba(255,255,255,.18);border:none;color:#fff;width:26px;height:26px;border-radius:50%;cursor:pointer;font-size:13px;flex:none}
      .aj-x:hover{background:rgba(255,255,255,.35)}
      .aj-body{padding:12px 14px 4px;font-size:13px;color:#344054}
      .aj-plate{display:inline-block;background:#101828;color:#fff;font-weight:700;letter-spacing:.5px;padding:4px 10px;border-radius:6px;font-size:13px;margin-bottom:8px}
      .aj-row{display:flex;gap:6px;margin:3px 0;line-height:1.4}
      .aj-row i{font-style:normal;width:18px;flex:none;text-align:center}
      .aj-note{margin:8px 0 0;padding:6px 10px;background:#FFFAEB;border:1px solid #FEDF89;border-radius:8px;color:#B54708;font-size:12px}
      .aj-btns{display:flex;gap:8px;padding:12px 14px 14px}
      .aj-btn{flex:1;border-radius:8px;padding:9px 10px;cursor:pointer;font-weight:600;font-size:13px;transition:filter .15s}
      .aj-btn:hover{filter:brightness(.95)}
      .aj-btn-primary{background:#004AAD;color:#fff;border:none}
      .aj-btn-ghost{background:#fff;color:#344054;border:1px solid #D0D5DD}
      #aj-cards{display:flex;flex-direction:column;gap:8px}
      #aj-summary{display:none;align-items:center;justify-content:space-between;gap:8px;background:#101828;color:#fff;border-radius:10px;padding:8px 12px;font-size:12px;font-weight:600;flex:none;box-shadow:0 6px 16px rgba(16,24,40,.25)}
      #aj-summary button{background:rgba(255,255,255,.15);color:#fff;border:none;border-radius:6px;padding:4px 10px;cursor:pointer;font:inherit}
      #aj-summary-text{flex:1}
      #aj-snooze-chip{background:#F79009 !important;color:#fff}
      #aj-snoozelist{display:none;flex:none;background:#fff;border-radius:10px;box-shadow:0 6px 16px rgba(16,24,40,.2);padding:6px;max-height:300px;overflow-y:auto}
      .aj-sz{--c1:#D92D20;--c2:#F04438;display:flex;align-items:center;gap:6px;padding:6px 8px;border-left:4px solid var(--c2);border-radius:6px;margin:4px 0;background:#F9FAFB}
      .aj-sz.aj-sedang{--c1:#DC6803;--c2:#F79009}.aj-sz.aj-rendah{--c1:#1849A9;--c2:#2E90FA}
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
    const d = new Date(t);
    if (isNaN(d)) return '';
    const m = Math.round((Date.now() - d.getTime()) / 60000);
    return m <= 0 ? 'baru saja' : m < 60 ? m + ' menit lalu' : Math.round(m / 60) + ' jam lalu';
  }
  // ---- Kartu pop-up: kartu terbaru tampil penuh, sisanya diringkas 1 baris.
  // Event yang sama (kendaraan + jenis event) digabung jadi satu kartu dengan penghitung.
  const MAX_RINGKAS = 6;
  const cards = new Map(); // key -> kartu yang tampil
  const snoozed = new Map(); // key -> kartu yang ditunda ("Nanti")
  let showAll = false;
  function levelOf(kode) {
    if (LEVEL_TINGGI.includes(String(kode))) return 'tinggi';
    if (LEVEL_RENDAH.includes(String(kode))) return 'rendah';
    return 'sedang';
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
      all.type = 'button'; all.textContent = 'Tutup semua';
      all.addEventListener('click', () => { [...cards.values()].forEach((c) => c.box.remove()); cards.clear(); snoozed.clear(); snoozeListOpen = false; layout(); renderSnoozeList(); });
      const chip = document.createElement('button');
      chip.type = 'button'; chip.id = 'aj-snooze-chip';
      chip.addEventListener('click', () => { snoozeListOpen = !snoozeListOpen; layout(); renderSnoozeList(); });
      summary.append(txt, chip, all);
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
  function layout() {
    const host = cardsHost();
    // urutkan: bahaya tinggi dulu, lalu yang terbaru di atas
    const rank = { tinggi: 0, sedang: 1, rendah: 2 };
    const list = [...host.children].sort((x, y) => {
      const cx = x.__aj, cy = y.__aj;
      if (!cx || !cy) return 0;
      return (rank[cx.level] - rank[cy.level]) || (cy.touched - cx.touched);
    });
    list.forEach((box) => host.appendChild(box));
    list.forEach((box, i) => {
      box.classList.toggle('aj-compact', i > 0);
      box.style.display = (i <= MAX_RINGKAS || showAll) ? '' : 'none';
    });
    const summary = document.getElementById('aj-summary');
    const more = document.getElementById('aj-more');
    const total = [...cards.values()].reduce((n, c) => n + c.count, 0);
    summary.style.display = list.length > 1 || snoozed.size ? 'flex' : 'none';
    document.getElementById('aj-summary-text').textContent = '🔔 ' + total + ' event • ' + list.length + ' kartu';
    const chip = document.getElementById('aj-snooze-chip');
    chip.style.display = snoozed.size ? '' : 'none';
    chip.textContent = '⏸ ' + snoozed.size + ' ditunda ' + (snoozeListOpen ? '▴' : '▾');
    const hidden = list.length - 1 - MAX_RINGKAS;
    more.style.display = hidden > 0 ? 'block' : 'none';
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
    fillCard(c);
    cardsHost().prepend(c.box);
    layout();
  }
  function minutesSince(t) { return Math.max(0, Math.floor((Date.now() - t) / 60000)); }
  function fillCard(c) {
    const a = c.a;
    const when = a.start_alert || a.time;
    c.tb.textContent = c.eventName;
    c.badge.textContent = c.count > 1 ? '×' + c.count : '';
    c.badge.style.display = c.count > 1 ? '' : 'none';
    const waited = minutesSince(c.firstShown);
    c.sub.textContent = (a.plate || a.device_name || a.imei || '-') + ' • ' + (c.reminder ? 'pengingat • ' : '') + relTime(when);
    const w = document.createElement('span');
    w.className = 'aj-wait';
    w.textContent = '⏱ ' + waited + ' mnt';
    c.sub.appendChild(w);
    c.box.classList.toggle('aj-late', waited >= TUNGGU_MENIT);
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
    row('📍', a.address);
    row('⏱', 'Menunggu tindak lanjut ' + waited + ' menit' + (waited >= TUNGGU_MENIT ? ' — segera tangani!' : ''));
  }
  function buildCard(a, eventName, kode, key) {
    const box = document.createElement('div');
    const level = levelOf(kode);
    box.className = 'aj-card aj-' + level;
    const head = document.createElement('div');
    head.className = 'aj-head';
    const icon = document.createElement('div');
    icon.className = 'aj-icon'; icon.textContent = level === 'rendah' ? 'ℹ' : '⚠';
    const title = document.createElement('div');
    title.className = 'aj-title';
    const line = document.createElement('div'); line.className = 'aj-line';
    const tb = document.createElement('b');
    const badge = document.createElement('em'); badge.className = 'aj-badge';
    line.append(tb, badge);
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

    const c = { key, box, count: 1, a, ids: new Set(), eventName, kode, level, tb, badge, sub, plate, rows, firstShown: Date.now(), touched: Date.now() };
    box.__aj = c;
    x.addEventListener('click', (e) => { e.stopPropagation(); snoozeCard(c); }); // ✕ = Nanti
    head.addEventListener('click', () => { if (box.classList.contains('aj-compact')) bringToTop(c); });
    const btns = document.createElement('div');
    btns.className = 'aj-btns';
    const b1 = document.createElement('button');
    b1.type = 'button'; b1.className = 'aj-btn aj-btn-primary'; b1.textContent = 'Tindak lanjuti';
    b1.addEventListener('click', () => { goToNotification(c.a); removeCard(c, true); });
    const b2 = document.createElement('button');
    b2.type = 'button'; b2.className = 'aj-btn aj-btn-ghost'; b2.textContent = 'Nanti (' + NANTI_MENIT + ' mnt)';
    b2.addEventListener('click', () => snoozeCard(c));
    btns.append(b1, b2);
    box.append(head, body, btns);
    return c;
  }
  function showPopup(a, eventName, kode) {
    kode = kode != null ? String(kode) : alertCode(a);
    const key = String(a.plate || a.imei || '') + '|' + eventName;
    const id = a.alert_group_id || a.id;
    const host = cardsHost();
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
    [...cards.values()].forEach((c) => {
      if (done(c)) { removeCard(c, true); toast('✓ ' + c.eventName + ' (' + (c.a.plate || '') + ') sudah ditindaklanjuti', '#039855'); }
    });
    const now = Date.now();
    [...snoozed.values()].forEach((c) => {
      if (done(c)) { snoozed.delete(c.key); return; }
      if (now >= c.snoozeUntil) { unsnooze(c); beep(); }
    });
    renderSnoozeList();
  }
  function unsnooze(c) {
    snoozed.delete(c.key);
    const nc = buildCard(c.a, c.eventName, c.kode, c.key);
    nc.ids = c.ids; nc.count = c.count; nc.firstShown = c.firstShown; nc.reminder = true;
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
      go.addEventListener('click', () => { snoozed.delete(c.key); goToNotification(c.a); layout(); renderSnoozeList(); });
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
        requireInteraction: c.level === 'tinggi',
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
      if (popupCodes.has(kode) && dalamJam(a) && !isHandledItem(a)) fresh.push([a, kode]);
    });
    if (!seeded) { seeded = true; return; } // event lama tidak dimunculkan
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
  const timers = [];
  if (POPUP_AKTIF) {
    ensureGear();
    timers.push(setInterval(ensureGear, 3000));
    // Posisi pop-up diperbarui setiap frame layar supaya ikut bergerak bersamaan dengan menu kiri (tanpa jeda).
    let rafOn = true;
    (function follow() {
      if (!rafOn) return;
      if (stack && document.body.contains(stack) && stack.childElementCount) ensureStack();
      requestAnimationFrame(follow);
    })();
    timers.push({ stopRaf: () => { rafOn = false; } });
    fetchAlertTypes();
    checkAlerts();
    timers.push(setInterval(checkAlerts, 2000));
    timers.push(setInterval(() => { if (snoozeListOpen) renderSnoozeList(); }, 1000));
    timers.push(setInterval(() => { cards.forEach(fillCard); }, 30000));
    askNotifPermission();
  }
  // ================================================================

  function scanAll() {
    document.querySelectorAll('.cc-escalation-form').forEach(handleForm);
  }

  const observer = new MutationObserver(scanAll);
  observer.observe(document.body, { childList: true, subtree: true });

  // Tombol ✕: matikan semua fitur & bersihkan halaman. Klik bookmark lagi untuk mengaktifkan.
  function shutdown() {
    timers.forEach((t) => (t && t.stopRaf ? t.stopRaf() : clearInterval(t)));
    clearInterval(highlightTimer);
    clearInterval(blinkTimer); document.title = baseTitle;
    observer.disconnect();
    ['aj-gear', 'aj-settings', 'aj-cal'].forEach((id) => { const e = document.getElementById(id); if (e) e.remove(); });
    if (stack) stack.remove();
    const st = document.getElementById('aj-style'); if (st) st.remove();
    document.querySelectorAll('.auto-justifikasi-bar').forEach((e) => e.remove());
    delete window.__autoJustifikasi;
    toast('Template Justifikasi dimatikan', '#475467');
  }
  scanAll();
  window.__autoJustifikasi = { TEMPLATE, findEventName, showPopup, checkAlerts, openSettings, alertTypeList, shutdown, goToNotification, _cards: cards, _snoozed: snoozed, _sync: syncHandled, _jam: { dalamJam, saveJam, get: () => jam }, _ap: { cocok: apCocok, sync: syncAutoPilot, load: loadAutoPilot }, version: VERSI };
  toast('✓ Template Justifikasi aktif (v' + VERSI + ')');
})();
