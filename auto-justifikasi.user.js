// ==UserScript==
// @name         Template Justifikasi Otomatis - ElnusaGPS / PetrofinGPS
// @namespace    elnusagps-justifikasi
// @version      1.7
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
    if (gearLabel) gearLabel.textContent = '🔔 Pop-up: ' + popupCodes.size + ' alert';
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
    foot.append(
      mk('Semua', false, () => setAll(true)),
      mk('Kosongkan', false, () => setAll(false)),
      mk('Simpan', true, () => { saveCodes(chosen); wrap.remove(); toast('✓ Pop-up untuk ' + chosen.size + ' alert type disimpan'); })
    );
    wrap.append(head, body, foot);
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
  function goToNotification(a) {
    const comp = notifComponent();
    if (!comp) { openMonitoringPanel(); return; }
    const dt = deviceTypeOf(a, comp);
    if (!comp.tableDrawer) comp.openTableDrawer();
    comp.switchDeviceType(dt);
    clearInterval(highlightTimer);
    let scrolled = false;
    let tries = 0;
    let lastRow = null;
    highlightTimer = setInterval(() => {
      tries++;
      if (!comp.tableDrawer || tries > 240) { // berhenti saat ditutup / setelah 2 menit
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

  function openMonitoringPanel() {
    const panelOpen = [...document.querySelectorAll('div')].some((d) => d.offsetParent !== null && d.childElementCount < 4 && /^\s*Monitoring Event\s*$/.test(d.textContent));
    if (panelOpen) return;
    const btn = document.querySelector('.btn-alert-monitoring');
    if (btn) btn.click();
  }
  function ensureStack() {
    if (stack && document.body.contains(stack)) return stack;
    stack = document.createElement('div');
    stack.style.cssText = 'position:fixed;top:70px;right:16px;z-index:2147483646;display:flex;flex-direction:column;gap:10px;width:320px;max-height:80vh;overflow:auto;font-family:system-ui,sans-serif;';
    document.body.appendChild(stack);
    return stack;
  }
  function showPopup(a, eventName) {
    const box = document.createElement('div');
    box.style.cssText = 'background:#fff;border-left:6px solid #D92D20;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.25);padding:12px 14px;font-size:13px;color:#161B22;';
    const h = document.createElement('div');
    h.style.cssText = 'font-weight:700;font-size:15px;color:#D92D20;margin-bottom:4px;';
    h.textContent = '⚠ ' + eventName;
    const body = document.createElement('div');
    body.style.cssText = 'line-height:1.5;';
    const rows = [
      ['Kendaraan', a.plate || a.device_name || a.imei || '-'],
      ['Mulai', fmtTime(a.start_alert || a.time)],
      ['Alert', a.alert_text || a.title || '-'],
    ];
    rows.forEach(([k, v]) => {
      const r = document.createElement('div');
      const b = document.createElement('b'); b.textContent = k + ': ';
      r.append(b, document.createTextNode(v));
      body.appendChild(r);
    });
    const note = document.createElement('div');
    note.style.cssText = 'margin-top:6px;color:#475467;font-size:12px;';
    note.textContent = TEMPLATE[eventName] ? 'Wajib ditindaklanjuti. Justifikasi default: ' + TEMPLATE[eventName].default : 'Wajib ditindaklanjuti.';
    const btns = document.createElement('div');
    btns.style.cssText = 'display:flex;gap:8px;margin-top:10px;';
    const mk = (label, primary, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.style.cssText = 'flex:1;border-radius:6px;padding:6px 8px;cursor:pointer;font-weight:600;font-size:12px;' + (primary ? 'background:#004AAD;color:#fff;border:none;' : 'background:#fff;color:#004AAD;border:1px solid #004AAD;');
      b.addEventListener('click', fn);
      return b;
    };
    btns.append(
      mk('Tindak lanjuti', true, () => { goToNotification(a); box.remove(); }),
      mk('Tutup', false, () => box.remove())
    );
    box.append(h, body, note, btns);
    ensureStack().prepend(box);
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
      if (popupCodes.has(kode) && String(a.status || '').toUpperCase() !== 'CLOSED') fresh.push([a, kode]);
    });
    if (!seeded) { seeded = true; return; } // event lama tidak dimunculkan
    if (fresh.length) {
      fresh.forEach(([a, kode]) => showPopup(a, namaAlert(kode, a)));
      beep();
    }
  }
  const timers = [];
  if (POPUP_AKTIF) {
    ensureGear();
    timers.push(setInterval(ensureGear, 3000));
    fetchAlertTypes();
    checkAlerts();
    timers.push(setInterval(checkAlerts, 2000));
  }
  // ================================================================

  function scanAll() {
    document.querySelectorAll('.cc-escalation-form').forEach(handleForm);
  }

  const observer = new MutationObserver(scanAll);
  observer.observe(document.body, { childList: true, subtree: true });

  // Tombol ✕: matikan semua fitur & bersihkan halaman. Klik bookmark lagi untuk mengaktifkan.
  function shutdown() {
    timers.forEach(clearInterval);
    clearInterval(highlightTimer);
    observer.disconnect();
    ['aj-gear', 'aj-settings'].forEach((id) => { const e = document.getElementById(id); if (e) e.remove(); });
    if (stack) stack.remove();
    document.querySelectorAll('.auto-justifikasi-bar').forEach((e) => e.remove());
    delete window.__autoJustifikasi;
    toast('Template Justifikasi dimatikan', '#475467');
  }
  scanAll();
  window.__autoJustifikasi = { TEMPLATE, findEventName, showPopup, checkAlerts, openSettings, alertTypeList, shutdown, goToNotification, version: '1.7' };
  toast('✓ Template Justifikasi aktif (v1.7)');
})();
