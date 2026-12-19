// Cek Power Cut Alarm v2: menandai alarm power cut TRUE / FALSE / TUNGGU / CEK dari data Track Replay.
// Dimuat lewat bookmarklet-powercut.txt. Hanya membaca data, tidak mengubah apa pun di sistem.
(async()=>{
// ===== PENGATURAN =====
const MOVE_M=500;      // TRUE jika posisi bergeser >= ini (meter) saat tanpa power
const SPD=10;          // TRUE jika kecepatan >= ini (km/j) saat putus / saat tanpa power
const GAP_MIN=15;      // di bawah ini (menit) tanpa data lanjutan = TUNGGU
const WIN_H=3;         // lama data yang dicek setelah alarm (jam)
const GROUP_MIN=30;    // alarm truk yang sama dalam rentang ini (menit) digabung jadi 1 baris
const AUTO_MIN=3;      // cek ulang otomatis tiap ... menit
const PARALEL=5;       // jumlah kendaraan yang dicek bersamaan
const DEPOT_RE=/DEPOT|TBBM|GARASI|GARAGE|POOL|WORKSHOP|BENGKEL|FILLING|FT SAMARINDA|SPPBE/i;
// ======================
const ID='pcChk';
if(window.__pcTimer){clearInterval(window.__pcTimer);window.__pcTimer=null;}
document.getElementById(ID)?.remove();
const tok=localStorage.tokenPortal;
if(!tok||!/elnusagps\.com/.test(location.host)){alert('Buka elnusagps.com dan login dulu.');return;}
const H={headers:{Authorization:'Bearer '+tok}};
const el=(t,css,txt)=>{const e=document.createElement(t);if(css)e.style.cssText=css;if(txt!=null)e.textContent=txt;return e;};
const p2=n=>String(n).padStart(2,'0');
const fmt=d=>`${d.getUTCFullYear()}-${p2(d.getUTCMonth()+1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`;
const P=s=>new Date(String(s).slice(0,19).replace(' ','T')+'Z');
const dist=(a,b,c,d)=>{const R=6371e3,r=Math.PI/180,x=(c-a)*r,y=(d-b)*r,h=Math.sin(x/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin(y/2)**2;return 2*R*Math.asin(Math.sqrt(h));};
const getJ=async u=>(await fetch(u,H)).json();
const cache=window.__pcCache=window.__pcCache||{};
let OFF=8*3600e3;const nowL=()=>new Date(Date.now()+OFF);

// ---------- panel ----------
const box=el('div','position:fixed;top:60px;left:'+Math.max(10,innerWidth-830)+'px;width:800px;height:75vh;min-width:360px;min-height:160px;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;z-index:999999;background:#fff;border:2px solid #0b3a8c;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.3);font:13px Arial,sans-serif;color:#222');box.id=ID;
const head=el('div','display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:#eef2fa;cursor:move;user-select:none;flex:none;border-radius:8px 8px 0 0');
head.title='Seret bagian ini untuk menggeser panel. Ubah ukuran dari pojok kanan bawah.';
const ttl=el('b','',`⚡ Cek Power Cut Alarm`);const x=el('button','cursor:pointer','✕');x.title='Tutup (cek otomatis ikut berhenti)';
x.onclick=()=>{clearInterval(window.__pcTimer);window.__pcTimer=null;box.remove();};
head.append(ttl,x);
const KEY='pcChk.pos';try{const g=JSON.parse(localStorage[KEY]||'null');if(g){box.style.left=Math.min(Math.max(0,g.l),innerWidth-100)+'px';box.style.top=Math.min(Math.max(0,g.t),innerHeight-50)+'px';box.style.width=g.w+'px';box.style.height=g.h+'px';}}catch(e){}
const save=()=>{const r=box.getBoundingClientRect();localStorage[KEY]=JSON.stringify({l:r.left,t:r.top,w:r.width,h:r.height});};
const drag=(ev,fn)=>{if(ev.button!==0)return;ev.preventDefault();ev.stopPropagation();const r=box.getBoundingClientRect(),sx=ev.clientX,sy=ev.clientY;const mv=e=>fn(r,e.clientX-sx,e.clientY-sy);const up=()=>{removeEventListener('mousemove',mv);removeEventListener('mouseup',up);save();};addEventListener('mousemove',mv);addEventListener('mouseup',up);};
head.addEventListener('mousedown',ev=>{if(ev.target===x)return;drag(ev,(r,dx,dy)=>{box.style.left=Math.min(Math.max(0,r.left+dx),innerWidth-60)+'px';box.style.top=Math.min(Math.max(0,r.top+dy),innerHeight-30)+'px';});});
const grip=el('div','position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;background:linear-gradient(135deg,transparent 50%,#0b3a8c 50%);border-radius:0 0 8px 0');grip.title='Seret untuk ubah ukuran';
grip.addEventListener('mousedown',ev=>drag(ev,(r,dx,dy)=>{box.style.width=Math.max(360,r.width+dx)+'px';box.style.height=Math.max(160,r.height+dy)+'px';}));

// toolbar
const bar=el('div','display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:6px 10px;border-bottom:1px solid #ddd;flex:none');
const inp=()=>{const i=el('input','font-size:12px;padding:2px');i.type='datetime-local';return i;};
const dFrom=inp(),dTo=inp();
const nowChk=el('input');nowChk.type='checkbox';nowChk.checked=true;
const btn=(t,tip)=>{const b=el('button','cursor:pointer;font-size:12px;padding:3px 8px;border:1px solid #0b3a8c;background:#fff;color:#0b3a8c;border-radius:5px',t);b.title=tip||'';return b;};
const bLoad=btn('🔍 Muat','Ambil ulang alarm di rentang ini'),bWA=btn('📋 Salin WA','Salin ringkasan TRUE & CEK untuk WhatsApp'),bXL=btn('⬇ Excel','Unduh hasil (CSV, bisa dibuka di Excel)');
const autoChk=el('input');autoChk.type='checkbox';autoChk.checked=localStorage['pcChk.auto']!=='0';
const hideF=el('input');hideF.type='checkbox';hideF.checked=localStorage['pcChk.hideF']==='1';
const lab=(c,t)=>{const l=el('label','display:flex;align-items:center;gap:3px;font-size:12px;cursor:pointer');l.append(c,t);return l;};
bar.append(el('span','font-size:12px','Dari'),dFrom,el('span','font-size:12px','s/d'),dTo,lab(nowChk,'sekarang'),bLoad,lab(autoChk,`cek otomatis ${AUTO_MIN} mnt`),lab(hideF,'sembunyikan FALSE'),bWA,bXL);
const alertBox=el('div','display:none;padding:8px 10px;background:#d32f2f;color:#fff;font-weight:bold;flex:none;cursor:pointer');alertBox.title='Klik untuk menutup';
alertBox.onclick=()=>{alertBox.style.display='none';document.title=document.title.replace(/^⚠ /,'');};
const body=el('div','flex:1;overflow:auto;padding:8px 10px 18px');
const st=el('div','margin-bottom:6px','Menyiapkan...');
const tbw=el('div');body.append(st,tbw);
box.append(head,bar,alertBox,body,grip);document.body.append(box);
const toInp=d=>`${d.getUTCFullYear()}-${p2(d.getUTCMonth()+1)}-${p2(d.getUTCDate())}T${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;

// ---------- POI ----------
let POIS=[];
const inPoly=(lat,lon,poly)=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [xi,yi]=poly[i],[xj,yj]=poly[j];if(((yi>lat)!==(yj>lat))&&(lon<(xj-xi)*(lat-yi)/(yj-yi)+xi))c=!c;}return c;};
const poiAt=(lat,lon)=>{for(const p of POIS){if(Math.abs(p.lat-lat)>0.05||Math.abs(p.lon-lon)>0.05)continue;if(inPoly(lat,lon,p.poly))return p;}return null;};
try{const j=await getJ('https://go-seen.elnusagps.com/backend/seen/poi/general_pertamina');
 POIS=(j.message&&j.message.data||[]).filter(p=>p.geom&&/POLYGON/.test(p.geom)).map(p=>{const s=p.geom.slice(p.geom.indexOf('((')+2,p.geom.indexOf('))'));return{name:p.name,lat:+p.lat,lon:+p.lon,depot:!!(p.is_depot||p.is_workshop)||DEPOT_RE.test(p.name),poly:s.split(',').map(q=>q.trim().split(/\s+/).map(Number))};});
}catch(e){}

// ---------- analisa ----------
// Tiap alarm dinilai sendiri (dari titik GPS setelah alarm itu sampai power kembali), lalu satu baris memakai hasil terburuk.
const RANK={TRUE:0,CEK:1,TUNGGU:2,FALSE:3};
function judge(it,d,now){
 const t0=it.s,t1=it.e;
 const bef=d.filter(p=>p.t<=t0),aft=d.filter(p=>p.t>t0&&p.t<=+t0+WIN_H*3600e3);
 const base=bef[bef.length-1]||{lat:it.lat,lon:it.lon,s:it.speed,acc:null,t:t0};
 let rest=null;for(let i=0;i<aft.length-1;i++){if(aft[i+1].t-aft[i].t<=90e3&&aft[i].t>=t1){rest=aft[i];break;}}
 const blind=rest?aft.filter(p=>p.t<=rest.t):aft;
 let maxM=0,maxS=0;for(const p of blind){maxM=Math.max(maxM,dist(base.lat,base.lon,p.lat,p.lon));maxS=Math.max(maxS,p.s);}
 const gapMin=Math.round(((rest?rest.t:now)-t0)/60e3);
 const last=d.length?d[d.length-1].t:t0;const silentMin=Math.round((now-(last>t0?last:t0))/60e3);
 const spd=Math.max(it.speed||0,base.s||0);
 const poi=poiAt(base.lat,base.lon);
 const R=[];let v;
 if(spd>=SPD)R.push(`kecepatan ${spd} km/j saat putus`);
 if(maxM>=MOVE_M)R.push(`posisi bergeser ${(maxM/1000).toFixed(2)} km saat tanpa power`);
 if(maxS>=SPD)R.push(`bergerak ${maxS} km/j saat tanpa power`);
 if(R.length)v='TRUE';
 else if(!aft.length&&poi&&poi.depot){v='FALSE';R.push(`di ${poi.name}, belum ada data lanjutan (${silentMin} mnt)`);}
 else if(!aft.length&&silentMin<GAP_MIN){v='TUNGGU';R.push(`baru ${silentMin} mnt, belum ada data lanjutan`);}
 else if(!aft.length){v='CEK';R.push(`tidak ada data sejak putus (${silentMin} mnt)`+(base.acc===1?', mesin ON saat putus':''));}
 else if(!rest){v='FALSE';R.push(`masih tanpa power ${gapMin} mnt, kendaraan diam (geser ${Math.round(maxM)} m)`);}
 else{v='FALSE';R.push(gapMin<=2?`power kembali dalam ${gapMin} mnt (kedip)`:`power kembali setelah ${gapMin} mnt, posisi sama (geser ${Math.round(maxM)} m)`);}
 if(base.acc===0)R.push('mesin OFF');if(base.acc===1&&!/CEK|TUNGGU/.test(v))R.push('mesin ON');
 if(poi&&!R.join().includes(poi.name))R.push(`di ${poi.name}`);
 const final=v==='TRUE'||!!rest||(+now-+t0>WIN_H*3600e3);
 return{v,R,final,poi,end:rest?rest.t:new Date(Math.min(+t0+WIN_H*3600e3,+now)),at:t0};
}
async function analyse(g){
 const now=nowL();
 const end=new Date(Math.min(+g.t1+WIN_H*3600e3,+now));
 let d=[];try{d=(await getJ(`https://be-portal.elnusagps.com/backend/seen/tracking/track/${g.imei}?start=${encodeURIComponent(fmt(new Date(g.t0-10*60e3)))}&end=${encodeURIComponent(fmt(end))}`)).message.data||[];}catch(e){}
 d=d.map(p=>({t:P(p.time),lat:+p.lat,lon:+p.lon,s:+p.speed,acc:+p.acc})).sort((a,b)=>a.t-b.t);
 const rs=g.items.map(it=>judge(it,d,now));
 const w=rs.slice().sort((a,b)=>RANK[a.v]-RANK[b.v])[0];
 const r={v:w.v,R:w.R.slice(),final:rs.every(x=>x.final),poi:w.poi||rs.find(x=>x.poi)&&rs.find(x=>x.poi).poi,end:new Date(Math.max(...rs.map(x=>+x.end))),at:w.at};
 if(rs.length>1){const c={};rs.forEach(x=>c[x.v]=(c[x.v]||0)+1);r.R[0]=`alarm ${hhmm(w.at).slice(6)}: `+r.R[0];if(Object.keys(c).length>1)r.R.push('semua alarm: '+Object.entries(c).map(([k,n])=>n+' '+k).join(', '));}
 return r;
}

// ---------- ambil alarm ----------
async function loadAlarms(from,to){
 let all=[];
 for(let page=1;page<=40;page++){
  const j=await getJ(`https://be-notif.elnusagps.com/api/alert/datatable?page=${page}&per_page=500&device=&terminal_id=&start=${encodeURIComponent(fmt(from))}&end=${encodeURIComponent(fmt(to))}&alarm_type=2&incident_status=&group_by=`);
  const m=j.message||{};const d=m.data||[];all=all.concat(d);
  st.textContent=`Mengambil alarm... ${all.length}${m.total?' / '+m.total:''}`;
  if(d.length<500||(m.total&&all.length>=m.total))break;
 }
 const a0=all.find(a=>a.received_at&&a.time);if(a0)OFF=Math.round((P(a0.time)-new Date(a0.received_at))/3600e3)*3600e3;
 return all.filter(a=>String(a.alert)==='2');
}
function group(al){
 const by={};for(const a of al){(by[a.imei]=by[a.imei]||[]).push(a);}
 const gs=[];
 for(const imei in by){
  const list=by[imei].map(a=>({a,s:P(a.start_alert||a.time),e:P(a.end_alert||a.start_alert||a.time)})).sort((x,y)=>x.s-y.s);
  let cur=null;
  for(const it of list){
   if(cur&&it.s-cur.t1<=GROUP_MIN*60e3){cur.n++;if(it.e>cur.t1)cur.t1=it.e;cur.ids.push(it.a.id);cur.items.push({s:it.s,e:it.e,lat:+it.a.lat,lon:+it.a.lon,speed:+it.a.speed||0});continue;}
   const a=it.a;cur={imei,plate:((a.gps&&a.gps.plate)||a.plate||imei).replace(/ - GPS$/,''),t0:it.s,t1:it.e,n:1,ids:[a.id],lat:+a.lat,lon:+a.lon,speed:+a.speed||0,addr:a.address||'',text:a.alert_text||a.alert_code||'',items:[{s:it.s,e:it.e,lat:+a.lat,lon:+a.lon,speed:+a.speed||0}]};gs.push(cur);
  }
 }
 gs.forEach(g=>g.key=g.imei+'|'+fmt(g.t0));
 return gs.sort((x,y)=>y.t0-x.t0);
}

// ---------- replay ke jam kejadian ----------
const applyReplay=(win,s,e,tries)=>{let n=0;const iv=setInterval(()=>{n++;if(n>tries){clearInterval(iv);return;}
  try{for(const x of win.document.querySelectorAll('*')){const v=x.__vue__;if(v&&typeof v.getTrack==='function'&&v.input){clearInterval(iv);setTimeout(()=>{v.input.start=s;v.input.end=e;v.getTrack();},800);return;}}}catch(err){}
 },500);};
// cadangan: kalau tab baru tidak bisa diatur dari sini, klik bookmark lagi di halaman Track Replay itu
{const m=location.pathname.match(/track-replay\/(\d+)/);try{const r=JSON.parse(localStorage['pcChk.replay']||'null');if(m&&r&&r.imei===m[1]&&Date.now()-r.ts<10*60e3){applyReplay(window,r.s,r.e,40);localStorage.removeItem('pcChk.replay');}}catch(e){}}
function openReplay(g){
 const at=(g.res&&g.res.at)||g.t0;const s=toInp(new Date(+at-15*60e3)).replace('T',' '),e=toInp(new Date(Math.max(+at+60*60e3,+(g.res&&g.res.end||0)+10*60e3))).replace('T',' ');
 localStorage['pcChk.replay']=JSON.stringify({imei:g.imei,s,e,ts:Date.now()});
 const w=window.open(`/v3/track-replay/${g.imei}`,'_blank');if(w&&w!==window)applyReplay(w,s,e,60);
}

// ---------- tampilan ----------
const col={TRUE:'#d32f2f',FALSE:'#2e7d32',CEK:'#ef6c00',TUNGGU:'#757575','...':'#90a4ae'};const ord={TRUE:0,CEK:1,TUNGGU:2,'...':3,FALSE:4};
let GROUPS=[];
const hhmm=d=>`${p2(d.getUTCDate())}/${p2(d.getUTCMonth()+1)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
function render(){
 const cnt=k=>GROUPS.filter(g=>(g.res?g.res.v:'...')===k).length;
 const tot=GROUPS.reduce((s,g)=>s+g.n,0);
 st.textContent=`${tot} alarm (${GROUPS.length} kejadian setelah digabung). TRUE: ${cnt('TRUE')} · CEK: ${cnt('CEK')} · TUNGGU: ${cnt('TUNGGU')} · FALSE: ${cnt('FALSE')}${cnt('...')?' · diproses: '+cnt('...'):''}  —  TRUE = geser ≥${MOVE_M} m / speed ≥${SPD} km/j saat tanpa power`;
 const tb=el('table','width:100%;border-collapse:collapse');
 const hr=el('tr','background:#0b3a8c;color:#fff');['Hasil','Plat','Waktu','Jml','Lokasi','Alasan',''].forEach(h=>hr.append(el('th','padding:4px;text-align:left;position:sticky;top:-8px;background:#0b3a8c',h)));tb.append(hr);
 const rows=GROUPS.filter(g=>!(hideF.checked&&g.res&&g.res.v==='FALSE')).sort((a,b)=>(ord[a.res?a.res.v:'...']-ord[b.res?b.res.v:'...'])||(b.t0-a.t0));
 for(const g of rows){const v=g.res?g.res.v:'...';const tr=el('tr','border-bottom:1px solid #ddd');
  const loc=g.res&&g.res.poi?g.res.poi.name:g.addr.split(',').slice(0,2).join(',');
  [v,g.plate,hhmm(g.t0)+(g.n>1?' – '+hhmm(g.t1).slice(6):''),g.n>1?g.n+'x':'1',loc,g.res?g.res.R.join('; '):'menganalisa...'].forEach((s,i)=>{const td=el('td','padding:4px;vertical-align:top',s);if(i===0)td.style.cssText+=`;color:#fff;background:${col[v]};font-weight:bold;text-align:center`;tr.append(td);});
  const td=el('td','padding:4px');const l=el('a','color:#0b3a8c;cursor:pointer;text-decoration:underline','Replay');l.title='Buka Track Replay di jam kejadian';l.onclick=()=>openReplay(g);td.append(l);tr.append(td);tb.append(tr);}
 tbw.replaceChildren(tb);
}

// ---------- notifikasi ----------
const SEEN='pcChk.seen';const seen=new Set(JSON.parse(localStorage[SEEN]||'[]'));
let firstRun=true;
function notifyNew(){
 const hot=GROUPS.filter(g=>g.res&&/TRUE|CEK/.test(g.res.v));const fresh=hot.filter(g=>!seen.has(g.key+'|'+g.res.v));
 fresh.forEach(g=>seen.add(g.key+'|'+g.res.v));localStorage[SEEN]=JSON.stringify([...seen].slice(-3000));
 if(firstRun||!fresh.length)return;
 alertBox.textContent=`⚠ ${fresh.length} alarm power cut baru perlu dicek: `+fresh.map(g=>`${g.plate} (${g.res.v})`).join(', ')+'  — klik untuk tutup';
 alertBox.style.display='block';
 try{new Audio('/v3/notifgpsid.wav').play().catch(()=>{});}catch(e){}
 if(!/^⚠ /.test(document.title))document.title='⚠ '+document.title;
 try{if(window.Notification&&Notification.permission==='granted')new Notification('Power cut perlu dicek',{body:fresh.map(g=>`${g.plate}: ${g.res.v}`).join('\n')});}catch(e){}
}

// ---------- salin WA & Excel ----------
bWA.onclick=async()=>{
 const hot=GROUPS.filter(g=>g.res&&/TRUE|CEK/.test(g.res.v)).sort((a,b)=>ord[a.res.v]-ord[b.res.v]||b.t0-a.t0);
 const cnt=k=>GROUPS.filter(g=>g.res&&g.res.v===k).length;
 let t=`*Cek Power Cut* ${dFrom.value.replace('T',' ')} s/d ${dTo.value.replace('T',' ')}\nTRUE: ${cnt('TRUE')} | CEK: ${cnt('CEK')} | TUNGGU: ${cnt('TUNGGU')} | FALSE: ${cnt('FALSE')}\n`;
 hot.forEach((g,i)=>{t+=`\n${i+1}. *${g.plate}* - ${g.res.v}\n   ${hhmm(g.t0)}${g.n>1?' ('+g.n+'x)':''} - ${g.res.poi?g.res.poi.name:g.addr.split(',').slice(0,2).join(',')}\n   ${g.res.R.join('; ')}`;});
 if(!hot.length)t+='\nTidak ada power cut yang perlu dicek.';
 try{await navigator.clipboard.writeText(t);bWA.textContent='✔ Tersalin';}catch(e){const ta=el('textarea','width:100%;height:160px;font-size:12px');ta.value=t;body.prepend(ta);ta.select();try{document.execCommand('copy');bWA.textContent='✔ Tersalin';}catch(x){bWA.textContent='Salin manual ↓';}}
 setTimeout(()=>bWA.textContent='📋 Salin WA',2000);
};
bXL.onclick=()=>{
 const q=s=>'"'+String(s).replace(/"/g,'""')+'"';
 const lines=[['Hasil','Plat','IMEI','Mulai','Selesai','Jumlah alarm','Lokasi','Alamat','Alasan'].map(q).join(',')];
 GROUPS.forEach(g=>lines.push([g.res?g.res.v:'',g.plate,'="'+g.imei+'"',fmt(g.t0),fmt(g.t1),g.n,g.res&&g.res.poi?g.res.poi.name:'',g.addr,g.res?g.res.R.join('; '):''].map(q).join(',')));
 const a=el('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv'}));a.download=`power-cut_${dFrom.value.slice(0,10)}_${dTo.value.slice(0,10)}.csv`;document.body.append(a);a.click();a.remove();
};

// ---------- jalankan ----------
let busy=false;
async function run(){
 if(busy)return;busy=true;bLoad.disabled=true;
 try{
  if(nowChk.checked)dTo.value=toInp(nowL());
  const from=P(dFrom.value.replace('T',' ')+':00'),to=P(dTo.value.replace('T',' ')+':59');
  const al=await loadAlarms(from,to);
  if(nowChk.checked)dTo.value=toInp(nowL());
  GROUPS=group(al);
  GROUPS.forEach(g=>{const c=cache[g.key];if(c&&c.n===g.n&&c.res.final)g.res=c.res;});
  render();
  const todo=GROUPS.filter(g=>!g.res);let i=0,done=0;
  const worker=async()=>{while(i<todo.length){const g=todo[i++];g.res=await analyse(g);cache[g.key]={n:g.n,res:g.res};done++;if(done%5===0||done===todo.length)render();}};
  await Promise.all(Array.from({length:PARALEL},worker));
  render();notifyNew();firstRun=false;
  st.textContent+=`  ·  diperbarui ${hhmm(nowL()).slice(6)}`;
 }catch(e){st.textContent='Gagal: '+e;}
 busy=false;bLoad.disabled=false;
}
const setAuto=()=>{clearInterval(window.__pcTimer);window.__pcTimer=null;localStorage['pcChk.auto']=autoChk.checked?'1':'0';
 if(autoChk.checked){window.__pcTimer=setInterval(()=>{if(!document.getElementById(ID)){clearInterval(window.__pcTimer);return;}if(nowChk.checked)run();},AUTO_MIN*60e3);
  try{if(window.Notification&&Notification.permission==='default')Notification.requestPermission();}catch(e){}}};
autoChk.onchange=setAuto;
hideF.onchange=()=>{localStorage['pcChk.hideF']=hideF.checked?'1':'0';render();};
nowChk.onchange=()=>{dTo.disabled=nowChk.checked;};dTo.disabled=true;
bLoad.onclick=run;
// default: hari ini 00:00 s/d sekarang (perlu OFF dulu dari 1 notifikasi)
try{const j=await getJ('https://be-notif.elnusagps.com/api/notifAlert?limit=1&offset=0');const a=(j.data||[])[0];if(a&&a.received_at&&a.time)OFF=Math.round((P(a.time)-new Date(a.received_at))/3600e3)*3600e3;}catch(e){}
const n0=nowL();dFrom.value=toInp(new Date(Date.UTC(n0.getUTCFullYear(),n0.getUTCMonth(),n0.getUTCDate())));dTo.value=toInp(n0);
setAuto();await run();
})();
