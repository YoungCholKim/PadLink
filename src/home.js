'use strict';
// Main screen extras, each off until chosen in the PC editor: weather (Open-Meteo, no account), to-do list, unread mail count (IMAP).
const fs=require('fs'),path=require('path'),tls=require('tls'),{spawn}=require('child_process'),log=require('./log');
const DIR=process.env.PADLINK_HOME||path.join(__dirname,'..','config'),CFG=path.join(DIR,'home.json'),TODO=path.join(DIR,'todo.json');
const read=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))}catch(e){return d}},write=(f,o)=>{const t=f+'.tmp';fs.writeFileSync(t,JSON.stringify(o,null,2));fs.renameSync(t,f)};
let cfg=null;const load=()=>cfg||(cfg={weather:{on:false},mail:{on:false},todo:{on:false},...read(CFG,{})}),save=()=>write(CFG,cfg);
const changed=()=>{if(api.onChange)api.onChange()};
const get=async u=>{const r=await fetch(u,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw new Error('날씨 서버 응답 '+r.status);return r.json()};

// ---- weather: only the coordinates of the chosen town are sent ----
const SKY=c=>c==0?['맑음','sun']:c==1?['대체로 맑음','sun']:c==2?['구름 조금','cloudsun']:c==3?['흐림','cloud']:c<50?['안개','fog']:c<60?['이슬비','rain']:c<70?['비','rain']:c<80?['눈','snow']:c<83?['소나기','rain']:c<90?['눈','snow']:['뇌우','bolt'];
let sky={at:0,try:0,v:null};
async function weather(){const p=load().weather.place;if(!p||Date.now()-sky.at<1800000||Date.now()-sky.try<120000)return;sky.try=Date.now();
  try{const j=await get(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1`),[txt,ic]=SKY(j.current.weather_code),r=v=>Math.round(v)+0,d=j.daily;
    if(load().weather.place!==p)return;
    sky={at:Date.now(),try:0,v:{t:r(j.current.temperature_2m),hi:r(d.temperature_2m_max[0]),lo:r(d.temperature_2m_min[0]),rain:d.precipitation_probability_max[0],txt,ic:ic=='sun'&&!j.current.is_day?'moon':ic,place:p.name}};changed()}
  catch(e){log('날씨: '+e.message);if(Date.now()-sky.at>10800000&&sky.v){sky.v=null;changed()}}}
async function places(q){q=String(q||'').trim().slice(0,40);if(q.length<2)return [];const seen=new Set(),l=[];
  // Korean names are listed with their suffix
  await Promise.all([q,...(/[가-힣]$/.test(q)&&!/[시군구도읍면]$/.test(q)?['시','군','특별시','광역시'].map(s=>q+s):[])].map(async n=>{const j=await get('https://geocoding-api.open-meteo.com/v1/search?count=6&language=ko&name='+encodeURIComponent(n));for(const x of j.results||[])if(!seen.has(x.id)){seen.add(x.id);l.push(x)}}));
  return l.sort((a,b)=>(b.population||0)-(a.population||0)).slice(0,8).map(x=>({name:x.name,sub:[...new Set([x.admin1,x.country])].filter(v=>v&&v!=x.name).join(', '),lat:+x.latitude.toFixed(2),lon:+x.longitude.toFixed(2)}))}

// ---- to-do: finished ones stay until the day is over ----
const day=t=>new Date(t).toDateString();
const todos=()=>read(TODO,[]).filter(t=>!t.done||day(t.done)==day(Date.now()));
function todo(o){const l=todos(),i=l.findIndex(t=>t.id==o.id);
  if(o.a=='add'){const text=String(o.text||'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,80);if(!text||l.length>=100)return;l.push({id:Date.now().toString(36)+l.length,text})}
  else if(i<0)return;else if(o.a=='tick'){if(l[i].done)delete l[i].done;else l[i].done=Date.now()}else if(o.a=='del')l.splice(i,1);else return;
  write(TODO,l);changed()}

// ---- mail: logs in, asks how many are unread, logs out. No message is opened or marked ----
const SITE={gmail:['imap.gmail.com','https://mail.google.com/'],naver:['imap.naver.com','https://mail.naver.com/'],daum:['imap.daum.net','https://mail.daum.net/'],kakao:['imap.kakao.com','https://mail.kakao.com/'],icloud:['imap.mail.me.com','https://www.icloud.com/mail']};
// the password is encrypted for this Windows user (DPAPI); it is useless on another PC or account
const dpapi=(fn,s)=>new Promise((ok,no)=>{const p=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',`Add-Type -AssemblyName System.Security;$i=[Convert]::FromBase64String([Console]::In.ReadLine());[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::${fn}($i,$null,'CurrentUser'))`],{windowsHide:true});let o='';p.stdout.on('data',d=>o+=d);p.on('error',no);p.on('exit',c=>c||!o.trim()?no(new Error('비밀번호를 암호화할 수 없습니다')):ok(Buffer.from(o.trim(),'base64')));p.stdin.end(s.toString('base64')+'\n')});
const quote=s=>{if(/[^\x20-\x7e]/.test(s))throw new Error('아이디나 비밀번호에 쓸 수 없는 글자가 있습니다');return '"'+s.replace(/[\\"]/g,'\\$&')+'"'};
function unread(m,pass){return new Promise((ok,no)=>{
  const s=tls.connect({host:m.host,port:m.port||993,servername:m.host,timeout:15000}),end=(f,v)=>{s.destroy();f(v)};let buf='',n=0,want=null,text='';
  s.setEncoding('latin1');s.on('timeout',()=>end(no,new Error('메일 서버가 응답하지 않습니다')));s.on('error',e=>end(no,new Error('메일 서버에 연결할 수 없습니다 ('+(e.code||e.message)+')')));s.on('close',()=>no(new Error('메일 서버가 연결을 끊었습니다')));
  const cmd=c=>new Promise(r=>{text='';want={tag:'a'+(++n),r};s.write(want.tag+' '+c+'\r\n')}),hello=new Promise(r=>want={tag:'*',r});
  s.on('data',d=>{buf+=d;if(buf.length>4e6)return end(no,new Error('메일 서버 응답이 너무 큽니다'));let i;while((i=buf.indexOf('\r\n'))>=0){const l=buf.slice(0,i);buf=buf.slice(i+2);if(want&&l.startsWith(want.tag+' ')){const w=want;want=null;w.r({ok:/^\S+ OK/i.test(l),l,text})}else text+=l+'\n'}});
  (async()=>{await hello;if(!(await cmd('LOGIN '+quote(m.user)+' '+quote(pass))).ok)throw Object.assign(new Error('로그인이 거절되었습니다. 앱 비밀번호와 IMAP 설정을 확인하세요'),{auth:true});
    if(!(await cmd('EXAMINE INBOX')).ok)throw new Error('받은편지함을 열 수 없습니다');
    // Gmail: the Primary tab, not promotions
    let r=m.site=='gmail'?await cmd('SEARCH UNSEEN X-GM-RAW "category:primary"'):null;if(!r||!r.ok)r=await cmd('SEARCH UNSEEN');if(!r.ok)throw new Error('안 읽은 메일을 셀 수 없습니다');
    const c=[...r.text.matchAll(/^\* SEARCH(.*)$/gm)].reduce((a,x)=>a+x[1].trim().split(/\s+/).filter(Boolean).length,0);s.write('z LOGOUT\r\n');end(ok,c)})().catch(e=>end(no,e))})}
let box={at:0,v:null,err:'',pass:null,busy:false};
async function mail(){const m=load().mail;if(!m.pass||box.busy||box.stop||Date.now()-box.at<180000)return;box.busy=true;const b=box;
  try{if(b.pass===null)b.pass=(await dpapi('Unprotect',Buffer.from(m.pass,'base64'))).toString();const v=await unread(m,b.pass);if(b!==box)return;const was=JSON.stringify([b.v,b.err]);b.v=v;b.err='';if(was!=JSON.stringify([b.v,b.err]))changed()}
  catch(e){if(b===box){if(b.err!=e.message)log('메일: '+e.message);b.err=e.message;b.v=null;if(e.auth)b.stop=true;changed()}} // a refused login is not repeated: the account could get locked
  finally{b.at=Date.now();b.busy=false}}
async function setMail(o){const site=SITE[o.site]?o.site:'other',host=site=='other'?String(o.host||'').trim():SITE[site][0],user=String(o.user||'').trim();let pass=String(o.pass||'');if(site=='gmail')pass=pass.replace(/ /g,'');
  if(!/^[a-z0-9.-]{3,100}$/i.test(host)||!user)throw new Error('메일 서버와 아이디를 입력하세요');const old=load().mail,port=+o.port||993;
  if(!pass){if(!old.pass||old.host!=host||old.user!=user||(old.port||993)!=port)throw new Error('비밀번호를 입력하세요');pass=(await dpapi('Unprotect',Buffer.from(old.pass,'base64'))).toString()}
  const m={on:true,site,host,port,user},v=await unread(m,pass);m.pass=(await dpapi('Protect',Buffer.from(pass))).toString('base64');cfg.mail=m;save();box={at:Date.now(),v,err:'',pass,busy:false};changed()}

// what the iPad shows; asking for it also starts a refresh, so nothing is fetched while the menu is not open
// a name for the iPad's position (already rounded to about 1 km), from OpenStreetMap
async function here(lat,lon){if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180))throw new Error('위치 값이 잘못되었습니다');let name='';
  try{const r=await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&accept-language=ko&lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`,{headers:{'User-Agent':'PadLink/1.0'},signal:AbortSignal.timeout(10000)}),a=(await r.json()).address||{};name=[a.city||a.county||a.state,a.borough||a.city_district||a.town].filter((v,i,l)=>v&&l.indexOf(v)==i).join(' ')}catch(e){log('지역 이름: '+e.message)}
  await act({a:'place',name:name||'현재 위치',lat:+lat.toFixed(2),lon:+lon.toFixed(2)})}
function view(){const c=load(),o={c:{w:c.weather.on?1:0,p:(c.weather.place||{}).name||'',t:c.todo.on?1:0,m:c.mail.on?1:0,ms:c.mail.pass?1:0}};if(!c.weather.place&&!c.weather.off)o.w={set:1};if(c.weather.on&&c.weather.place){weather();o.w=sky.v||{}}if(c.mail.on&&c.mail.pass){mail();o.m={n:box.v,err:!!box.err}}if(c.todo.on)o.t=todos().map(t=>({id:t.id,text:t.text,done:t.done?1:0}));return o}
function state(){const c=load();return {weather:{on:c.weather.on,place:c.weather.place||null},todo:{on:c.todo.on,list:todos()},mail:{on:c.mail.on,site:c.mail.site||'gmail',host:c.mail.host||'',user:c.mail.user||'',saved:!!c.mail.pass,n:box.v,err:box.err}}}
const c_place=()=>load().weather.place;
async function act(o){load();
  if(o.a=='on'&&['weather','mail','todo'].includes(o.k)){if(o.k=='weather'&&!c_place()){cfg.weather.off=!o.v}else cfg[o.k].on=!!o.v;save();changed()}
  else if(o.a=='place'&&Math.abs(o.lat)<=90&&Math.abs(o.lon)<=180){cfg.weather={on:true,place:{name:String(o.name).slice(0,40),lat:+o.lat,lon:+o.lon}};save();sky={at:0,try:0,v:null};await weather()}
  else if(o.a=='mail')await setMail(o);else if(o.a=='forget'){cfg.mail={on:false};save();box={at:0,v:null,err:'',pass:null,busy:false};changed()}
  else todo(o)}
const openMail=()=>{const s=SITE[load().mail.site];if(s)spawn('explorer.exe',[s[1]],{detached:true,stdio:'ignore'}).unref()};
const api=module.exports={here,view,state,act,todo,places,openMail,onChange:null,unread};
