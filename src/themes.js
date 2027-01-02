'use strict';
// Themes: one JSON file each in themes/. A theme picks a look (layout, src/ipad/looks/*.css) and gives it colours.
// Needed: name, look (or "from": another theme), colors {bg, tile, ink, accent}. Everything else is worked out from these.
const fs=require('fs'),path=require('path'),log=require('./log');
const ROOT=path.join(__dirname,'..'),DIR=path.join(ROOT,'themes'),SET=path.join(ROOT,'config','settings.json'),IPAD=path.join(__dirname,'ipad'),FIRST='aurora';
const SYS='-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
// fill: how coloured tiles are painted; tile: where picture and name sit; lead: size of the first button of a per-app group;
// tints: colour buttons by group; music: now-playing tile in the launchpad; at: tiles brighter than this get dark text
const LOOKS={
  aurora:{fill:'gradient',tile:'icon',lead:'s',tints:true,music:false,zero:false,gap:12,side:22,at:205,nums:SYS},
  paper:{fill:'flat',tile:'corner',lead:'w',tints:false,music:false,zero:true,gap:12,side:30,at:135,nums:'Didot,"Bodoni MT",Georgia,serif'},
  night:{fill:'flat',tile:'center',lead:'l',tints:false,music:true,zero:false,gap:10,side:26,at:135,nums:'"HelveticaNeue-UltraLight","Helvetica Neue","Segoe UI Light","Segoe UI",sans-serif'},
  pieces:{fill:'flat',tile:'corner',lead:'w',tints:true,music:true,zero:false,gap:10,side:24,at:135,nums:SYS}};
const PALETTE=['#2f6fde','#7a4fd0','#c2417c','#d1493f','#e08a1e','#2f9e58','#128f8b','#3a4866'];
const BASIC=['bg','tile','ink','accent'],HEX=/^#[0-9a-f]{6}$/i,ID=/^[a-z0-9-]{1,40}$/;
const rgb=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16)),hex=a=>'#'+a.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
const mix=(a,b,f)=>{const x=rgb(a),y=rgb(b);return hex(x.map((v,i)=>v+(y[i]-v)*f))},lum=h=>{const v=rgb(h);return v[0]*.3+v[1]*.59+v[2]*.11};
// a family of button colours around the accent: hue turned a little either way
const turn=(h,deg)=>{const [r,g,b]=rgb(h).map(v=>v/255),M=Math.max(r,g,b),m=Math.min(r,g,b),d=M-m,l=(M+m)/2,sat=d?d/(1-Math.abs(2*l-1)):0;let u=d?(M==r?(g-b)/d:M==g?(b-r)/d+2:(r-g)/d+4)*60:0;u=(u+deg+720)%360;
  const c=(1-Math.abs(2*l-1))*sat,x=c*(1-Math.abs(u/60%2-1)),n=l-c/2;return hex([[c,x,0],[x,c,0],[0,c,x],[0,x,c],[x,0,c],[c,0,x]][u/60|0].map(v=>(v+n)*255))};
// toned down towards the tile colour; under white text (gradient looks) also dark enough to read
const family=(c,dark)=>[[0,.12],[18,.3],[-18,.3],[34,.42],[-34,.42],[10,.55],[-10,.2]].map(([d,f])=>{let h=mix(turn(c.accent,d),c.tile,f);while(dark&&lum(h)>125)h=mix(h,'#000000',.06);return h}).concat(c.tile);
const file=id=>path.join(DIR,id+'.json');
const read=id=>{if(!ID.test(id))throw new Error('테마 이름이 잘못되었습니다');return JSON.parse(fs.readFileSync(file(id),'utf8').replace(/^\uFEFF/,''))};
function raw(id,deep=0){const t=read(id);if(!t.from)return t;if(deep>4)throw new Error('테마 "from"이 서로 물려 있습니다');
  const b=raw(t.from,deep+1),c={...b.colors};
  let own={};
  if(BASIC.some(k=>t.colors&&t.colors[k]&&t.colors[k]!=c[k])){ // new basics: work the other shades out again
    for(const k in c)if(!BASIC.includes(k))delete c[k];const L=LOOKS[t.look||b.look];
    if(!t.palette&&L&&L.tints){const f=family({...c,...t.colors},L.fill=='gradient');own={palette:f,cards:[f[0],f[1],f[2],f[3],f[4],f[7]]}}}
  return {...b,...own,...t,look:t.look||b.look,css:(b.css||'')+(t.css||''),options:{...b.options,...t.options},colors:{...c,...t.colors}}}
function get(id){
  const t=raw(id),L=LOOKS[t.look];if(!L)throw new Error('모르는 배치 틀: '+t.look);
  const k={...t.colors};for(const n in k)if(!HEX.test(k[n]))throw new Error('색은 #rrggbb 형식이어야 합니다: '+n);for(const n of BASIC)if(!k[n])throw new Error('색이 빠졌습니다: '+n);
  const light=lum(k.bg)>140,d=(n,v)=>{if(!k[n])k[n]=v};
  d('soft',mix(k.ink,k.bg,.24));d('dim',mix(k.ink,k.bg,.42));d('faint',mix(k.ink,k.bg,.5));d('button',mix(k.tile,k.ink,.09));d('well',mix(k.bg,k.tile,.6));d('press',mix(k.tile,k.ink,.24));d('sheet',k.tile);
  d('onaccent',lum(k.accent)>135?'#1c0a03':'#ffffff');d('level',k.ink);d('levelmid',k.level);d('levelhigh',k.accent);d('good',k.level);d('warn',light?'#8a5a00':'#e3b657');d('bad',k.accent);d('monitora',mix(k.accent,k.bg,.5));d('monitorb',mix(k.accent,k.ink,.6));d('glowa',k.accent);d('glowb',k.accent);d('glowc',k.accent);
  const o={...L,...t.options},pal=PALETTE.map((c,i)=>(t.palette||[])[i]||c),str={font:o.font||SYS,nums:o.nums};
  pal.forEach((p,i)=>{const [a,b]=p.split('/'),n='abcdefgh'[i];k['p'+n]=a;k['i'+n]=b||(lum(a)>o.at?'#1c0a03':'#ffffff')});
  if(t.cards){const [a,b]=t.cards[3].split('/');k.cardink=b||(lum(a)>o.at?'#1c0a03':'#ffffff')}
  const fill=s=>s.replace(/\$([a-z]+)(?:\/(\d+(?:\.\d+)?))?/g,(m,n,a)=>str[n]&&!a?str[n]:k[n]?(a===undefined?k[n]:`rgba(${rgb(k[n]).join(',')},${+(a/100).toFixed(4)})`):m);
  const page=fill(t.background||'$bg');
  const css=fill(['style.css','looks/'+(t.look=='pieces'?'night':t.look)+'.css',...(t.look=='pieces'?['looks/pieces.css']:[])].map(f=>fs.readFileSync(path.join(IPAD,f),'utf8')).join('\n').replace('$page',()=>page)+(t.css||''));
  return {id,name:String(t.name||id).slice(0,40),look:t.look,light,mine:id.startsWith('my-'),order:t.order||50,page,css,c:k,pal,cards:t.cards||null,fill:o.fill,tile:o.tile,lead:o.lead,tints:o.tints,music:o.music,zero:o.zero,gap:o.gap,side:o.side,at:o.at,nums:o.nums}}
// other settings in the same file
const keep=o=>write(SET,{...settings(),...o});
const warned=new Set();
const ids=()=>fs.readdirSync(DIR).filter(f=>/^[a-z0-9-]+\.json$/.test(f)).map(f=>f.slice(0,-5));
// a broken file is skipped and named in the log
const list=()=>ids().map(id=>{try{return get(id)}catch(e){const m='테마 '+id+'.json: '+e.message;if(!warned.has(m)){warned.add(m);log(m)}return null}}).filter(Boolean).sort((a,b)=>a.order-b.order||a.name.localeCompare(b.name,'ko'));
const brief=()=>list().map(({css,...t})=>t);
const settings=()=>{try{return JSON.parse(fs.readFileSync(SET,'utf8').replace(/^\uFEFF/,''))}catch(e){return {}}};
const current=()=>{for(const id of [settings().theme,FIRST,...ids()])try{return get(id)}catch(e){}throw new Error('themes 폴더에 쓸 수 있는 테마가 없습니다')};
const write=(f,o)=>{const t=f+'.tmp';fs.writeFileSync(t,JSON.stringify(o,null,2));fs.renameSync(t,f)};
function set(id){const t=get(id);write(SET,{...settings(),theme:id});log('테마: '+t.name);if(api.onChange)api.onChange(t);return t}
// "my theme" made in the PC editor
function save(o){const colors={};for(const n of BASIC){if(!HEX.test(o.colors&&o.colors[n]||''))throw new Error('색을 모두 골라 주세요');colors[n]=o.colors[n].toLowerCase()}
  const old=o.id&&ID.test(o.id)&&o.id.startsWith('my-')&&fs.existsSync(file(o.id)),id=old?o.id:'my-'+Date.now().toString(36),base=old?o.id:String(o.from),from=base.startsWith('my-')?read(base).from:base; // always based on a built-in theme
  if(!old&&ids().length>=60)throw new Error('테마가 너무 많습니다');get(from);
  write(file(id),{name:String(o.name||'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,30)||'내 테마',from,order:90,colors});return set(id)}
function remove(id){if(!ID.test(id)||!id.startsWith('my-'))throw new Error('직접 만든 테마만 지울 수 있습니다');
  if(ids().some(x=>x!=id&&read(x).from==id))throw new Error('이 테마를 바탕으로 만든 다른 테마가 있습니다');const on=settings().theme==id;fs.unlinkSync(file(id));if(on)set(FIRST)}
const api=module.exports={get,list,brief,current,set,keep,save,remove,onChange:null};
