// Cek Power Cut Alarm: menandai alarm power cut TRUE / FALSE / TUNGGU / CEK dari data track replay.
// Dimuat lewat bookmarklet-powercut.txt. Hanya membaca data, tidak mengubah apa pun.
(async()=>{
const ID='pcChk';document.getElementById(ID)?.remove();
const tok=localStorage.tokenPortal;if(!tok||!/elnusagps\.com/.test(location.host)){alert('Buka elnusagps.com dan login dulu.');return;}
const H={headers:{Authorization:'Bearer '+tok}};
const LIMIT=500,WIN_H=3,MOVE_M=500,SPD=10,GAP_MIN=15;
const box=document.createElement('div');box.id=ID;
box.style.cssText='position:fixed;top:60px;left:'+Math.max(10,innerWidth-790)+'px;width:760px;height:70vh;min-width:320px;min-height:150px;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;z-index:999999;background:#fff;border:2px solid #0b3a8c;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.3);font:13px Arial,sans-serif;color:#222;padding:0';
const head=document.createElement('div');head.style.cssText='display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:#eef2fa;cursor:move;user-select:none;flex:none;border-radius:8px 8px 0 0';head.title='Geser panel dengan menyeret bagian ini. Ubah ukuran dari pojok kanan bawah.';
const ttl=document.createElement('b');ttl.textContent='Cek Power Cut Alarm';const x=document.createElement('button');x.textContent='✕';x.onclick=()=>box.remove();
head.append(ttl,x);
const KEY='pcChk.pos';try{const g=JSON.parse(localStorage[KEY]||'null');if(g){box.style.left=Math.min(Math.max(0,g.l),innerWidth-100)+'px';box.style.top=Math.min(Math.max(0,g.t),innerHeight-50)+'px';box.style.width=g.w+'px';box.style.height=g.h+'px';}}catch(e){}
const save=()=>{const r=box.getBoundingClientRect();localStorage[KEY]=JSON.stringify({l:r.left,t:r.top,w:r.width,h:r.height});};
head.addEventListener('mousedown',ev=>{if(ev.target===x||ev.button!==0)return;ev.preventDefault();const r=box.getBoundingClientRect(),dx=ev.clientX-r.left,dy=ev.clientY-r.top;
const mv=e=>{box.style.left=Math.min(Math.max(0,e.clientX-dx),innerWidth-60)+'px';box.style.top=Math.min(Math.max(0,e.clientY-dy),innerHeight-30)+'px';};
const up=()=>{removeEventListener('mousemove',mv);removeEventListener('mouseup',up);save();};addEventListener('mousemove',mv);addEventListener('mouseup',up);});
const body=document.createElement('div');body.style.cssText='flex:1;overflow:auto;padding:8px 10px 16px';
const grip=document.createElement('div');grip.title='Seret untuk ubah ukuran';grip.style.cssText='position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;background:linear-gradient(135deg,transparent 50%,#0b3a8c 50%);border-radius:0 0 8px 0';
grip.addEventListener('mousedown',ev=>{if(ev.button!==0)return;ev.preventDefault();ev.stopPropagation();const r=box.getBoundingClientRect(),sx=ev.clientX,sy=ev.clientY;
const mv=e=>{box.style.width=Math.max(320,r.width+e.clientX-sx)+'px';box.style.height=Math.max(150,r.height+e.clientY-sy)+'px';};
const up=()=>{removeEventListener('mousemove',mv);removeEventListener('mouseup',up);save();};addEventListener('mousemove',mv);addEventListener('mouseup',up);});
const st=document.createElement('div');st.textContent='Mengambil data...';body.append(st);box.append(head,body,grip);document.body.append(box);
const p2=n=>String(n).padStart(2,'0');
const fmt=d=>`${d.getUTCFullYear()}-${p2(d.getUTCMonth()+1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`;
const P=s=>new Date(s.replace(' ','T')+'Z');
const dist=(a,b,c,d)=>{const R=6371e3,r=Math.PI/180,x=(c-a)*r,y=(d-b)*r,h=Math.sin(x/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin(y/2)**2;return 2*R*Math.asin(Math.sqrt(h));};
try{
let al=[];for(let o=0;o<LIMIT;o+=100){const j=await(await fetch(`https://be-notif.elnusagps.com/api/notifAlert?limit=100&offset=${o}`,H)).json();al=al.concat(j.data||[]);if(!j.data||j.data.length<100)break;}
let off=8*3600e3;const a0=al.find(a=>a.received_at&&a.time);if(a0)off=Math.round((P(a0.time)-new Date(a0.received_at))/3600e3)*3600e3;
const now=new Date(Date.now()+off);
const pc=al.filter(a=>String(a.alert)==='2');
st.textContent=`${pc.length} alarm power cut dari ${al.length} notifikasi terakhir. Menganalisa...`;
const rows=[];
for(const a of pc){
 const t0=P(a.start_alert),t1=P(a.end_alert||a.start_alert);
 const end=new Date(Math.min(+t0+WIN_H*3600e3,+now));
 let d=[];try{d=(await(await fetch(`https://be-portal.elnusagps.com/backend/seen/tracking/track/${a.imei}?start=${encodeURIComponent(fmt(new Date(t0-10*60e3)))}&end=${encodeURIComponent(fmt(end))}`,H)).json()).message.data||[];}catch(e){}
 d=d.map(p=>({t:P(p.time),lat:+p.lat,lon:+p.lon,s:+p.speed,acc:+p.acc,km:+p.mileage})).sort((x,y)=>x.t-y.t);
 const bef=d.filter(p=>p.t<=t1),aft=d.filter(p=>p.t>t1);
 const base=bef[bef.length-1]||{lat:+a.lat,lon:+a.lon,s:+a.speed,acc:null,t:t0};
 let rest=null;for(let i=0;i<aft.length-1;i++){if(aft[i+1].t-aft[i].t<=90e3){rest=aft[i];break;}}
 const blind=rest?aft.filter(p=>p.t<=rest.t):aft;
 let maxM=0,maxS=0;for(const p of blind){maxM=Math.max(maxM,dist(base.lat,base.lon,p.lat,p.lon));maxS=Math.max(maxS,p.s);}
 const gapMin=Math.round(((rest?rest.t:now)-t1)/60e3);
 const silentMin=Math.round((now-(d.length?d[d.length-1].t:t1))/60e3);
 const spd=Math.max(+a.speed||0,base.s||0);
 const R=[];let v;
 if(spd>=SPD)R.push(`kecepatan ${spd} km/j saat putus`);
 if(maxM>=MOVE_M)R.push(`posisi bergeser ${(maxM/1000).toFixed(2)} km saat tanpa power`);
 if(maxS>=SPD)R.push(`bergerak ${maxS} km/j saat tanpa power`);
 if(R.length)v='TRUE';
 else if(!aft.length&&silentMin<GAP_MIN){v='TUNGGU';R.push(`baru ${silentMin} mnt, belum ada data lanjutan`);}
 else if(!aft.length){v='CEK';R.push(`tidak ada data sejak putus (${silentMin} mnt)`+(base.acc===1?', mesin ON saat putus':''));}
 else if(!rest&&blind.length){v='FALSE';R.push(`masih tanpa power ${gapMin} mnt, kendaraan diam (geser ${Math.round(maxM)} m)`);}
 else{v='FALSE';R.push(gapMin<=2?`power kembali dalam ${gapMin} mnt (kedip)`:`power kembali setelah ${gapMin} mnt, posisi sama (geser ${Math.round(maxM)} m)`);}
 if(base.acc===0)R.push('mesin OFF');if(base.acc===1&&!/CEK|TUNGGU/.test(v))R.push('mesin ON');
 rows.push({a,v,R});
}
const col={TRUE:'#d32f2f',FALSE:'#2e7d32',CEK:'#ef6c00',TUNGGU:'#757575'};const ord={TRUE:0,CEK:1,TUNGGU:2,FALSE:3};
const cnt=k=>rows.filter(r=>r.v===k).length;
st.innerHTML='';st.append(`TRUE (indikasi): ${cnt('TRUE')} · CEK MANUAL: ${cnt('CEK')} · TUNGGU: ${cnt('TUNGGU')} · FALSE: ${cnt('FALSE')}  — aturan: geser ≥${MOVE_M} m / speed ≥${SPD} km/j saat tanpa power = TRUE`);
const tb=document.createElement('table');tb.style.cssText='width:100%;border-collapse:collapse;margin-top:6px';
tb.innerHTML='<tr style="background:#0b3a8c;color:#fff"><th>Hasil</th><th>Plat</th><th>Waktu</th><th>Lokasi</th><th>Alasan</th><th></th></tr>';
rows.sort((x,y)=>ord[x.v]-ord[y.v]);
for(const r of rows){const tr=document.createElement('tr');tr.style.borderBottom='1px solid #ddd';
 const c=[r.v,r.a.plate.replace(/ - GPS$/,''),r.a.start_alert.slice(5,16),(r.a.address||'').split(',').slice(0,2).join(','),r.R.join('; ')];
 c.forEach((s,i)=>{const td=document.createElement('td');td.style.padding='4px';td.textContent=s;if(i===0){td.style.cssText+=`;color:#fff;background:${col[r.v]};font-weight:bold;text-align:center`;}tr.append(td);});
 const td=document.createElement('td');const l=document.createElement('a');l.textContent='Replay';l.target='_blank';l.href=`/v3/track-replay/${r.a.imei}`;td.append(l);tr.append(td);tb.append(tr);}
body.append(tb);
}catch(e){st.textContent='Gagal: '+e;}
})();
