'use strict';
// Wi-Fi transport: a small web page and a WebSocket on this Mac, for devices on the same private network.
// A device must know the key: it gets it over USB, or by typing the 6 digits shown in the Mac editor.
const http=require('http'),os=require('os'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{spawn}=require('child_process'),{EventEmitter}=require('events'),log=require('./log');
const CFG=path.join(__dirname,'..','config','wifi.json'),PAGE=f=>fs.readFileSync(path.join(__dirname,'ipad',f),'utf8');
let cfg=null,server=null,code=null;const socks=new Set();
const save=()=>{const t=CFG+'.tmp';fs.writeFileSync(t,JSON.stringify(cfg,null,2),{mode:0o600});fs.renameSync(t,CFG)};
const load=()=>{if(cfg)return cfg;try{cfg=JSON.parse(fs.readFileSync(CFG,'utf8').replace(/^\uFEFF/,''))}catch(e){cfg={}}
  if(!/^[0-9a-f]{32}$/.test(cfg.key||'')){cfg={on:cfg.on!==false,allow:[].concat(cfg.allow||[]),port:+cfg.port||47820,key:crypto.randomBytes(16).toString('hex')};save()}return cfg};
const num=ip=>ip.split('.').reduce((a,b)=>a*256+ +b,0),PRIVATE=/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
const nets=()=>Object.values(os.networkInterfaces()).flat().filter(a=>a.family=='IPv4'&&!a.internal&&PRIVATE.test(a.address)&&a.netmask!='255.255.255.255');
const addresses=()=>nets().map(a=>a.address);
const info=()=>{const c=load();return c.on?{k:c.key,u:[...addresses(),os.hostname().toLowerCase()+'.local'].map(h=>`ws://${h}:${c.port}/ws`)}:{k:'',u:[]}};
const linkJs=i=>PAGE('link.js').replace(/^\s*\/\/.*\n/gm,'').replace('LINKINFO',()=>JSON.stringify(i));
const start_=i=>PAGE('wait.html').trim().replace('LINKJS',()=>linkJs(i).trim());

// Only neighbours on a network that was allowed in setup or in the Mac editor (config allow = network ids).
// macOS does not say which network is a private one, so each is asked for once. A network is known by macOS's own signature of it (address and hardware address of the router).
const kinds=new Map();
const scutil=q=>new Promise(r=>{let o='';const p=spawn('/usr/sbin/scutil',[],{stdio:['pipe','pipe','ignore']});p.on('error',()=>r(''));p.stdout.on('data',d=>o+=d);p.on('close',()=>r(o));p.stdin.end(q)});
async function network(local){const nic=(Object.entries(os.networkInterfaces()).find(([,l])=>l.some(a=>a.address==local))||[])[0];if(!nic)return '';
  if(/^bridge\d+$/.test(nic))return 'shared:'+nic+':'+local; // this Mac itself shares its connection
  for(const m of (await scutil('list State:/Network/Service/[^/]+/IPv4\n')).matchAll(/= (State:\S+)/g)){const d=await scutil('show '+m[1]+'\n'),h=/NetworkSignatureHash : <data> 0x([0-9a-f]{16,})/.exec(d);if(h&&new RegExp('InterfaceName : '+nic+'\\s').test(d)&&/RouterHardwareAddress=/.test(d))return 'net:'+h[1]}
  return ''}
function open_(local){const k=kinds.get(local);if(k&&Date.now()-k.at<60000)return k.p;
  const p=network(local).then(id=>{if(!id)kinds.delete(local);return {ok:!!id&&(load().allow||[]).includes(id),id}});kinds.set(local,{at:Date.now(),p});return p}
async function neighbour(s){const f=a=>String(a||'').replace(/^::ffff:/,''),r=f(s.remoteAddress),l=f(s.localAddress);
  if(process.env.PADLINK_TEST&&r=='127.0.0.1')return true;
  const n=nets().find(a=>a.address==l);if(!n||!/^\d+(\.\d+){3}$/.test(r))return false;const m=num(n.netmask),net=x=>Math.floor(num(x)/(2**32-m));
  return net(r)==net(l)&&(await open_(l)).ok}
const same=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length==y.length&&crypto.timingSafeEqual(x,y)};

// ---- one WebSocket client; same interface as the USB inspector (eval, 'event', 'closed') ----
class Link extends EventEmitter{
  constructor(s){super();this.s=s;this.wifi=true;this.ok=false;this.dead=null;this.seq=0;this.wait=new Map();this.buf=Buffer.alloc(0);this.part=[];this.rx=Date.now();
    s.setNoDelay(true);s.on('data',d=>{try{this.data(d)}catch(e){s.destroy()}});s.on('error',()=>{});s.on('close',()=>this.end());
    this.nonce=crypto.randomBytes(16).toString('hex');this.text('N'+this.nonce);
    // the page answers at least every 0.7 s
    this.t=setInterval(()=>{if(Date.now()-this.rx>(this.ok?8000:5000))s.destroy()},1000)}
  end(){if(this.dead)return;clearInterval(this.t);this.dead=new Error('Wi-Fi 연결이 끊겼습니다');for(const w of this.wait.values())w.no(this.dead);this.wait.clear();this.emit('closed',this.dead)}
  frame(op,b){if(this.dead||this.s.destroyed)return;const n=b.length,h=Buffer.alloc(n<126?2:n<65536?4:10);h[0]=128|op;if(n<126)h[1]=n;else if(n<65536){h[1]=126;h.writeUInt16BE(n,2)}else{h[1]=127;h.writeUInt32BE(n,6)}
    this.s.cork();this.s.write(h);this.s.write(b);this.s.uncork()}
  text(t){this.frame(1,Buffer.from(t))}
  data(d){this.rx=Date.now();const max=this.ok?1<<20:512;this.buf=this.buf.length?Buffer.concat([this.buf,d]):d;
    for(;;){const b=this.buf;if(b.length<2)return;let n=b[1]&127,p=2;if(!(b[1]&128))throw new Error('unmasked');
      if(n==126){if(b.length<4)return;n=b.readUInt16BE(2);p=4}else if(n==127){if(b.length<10)return;if(b.readUInt32BE(2))throw new Error('size');n=b.readUInt32BE(6);p=10}
      if(n>max)throw new Error('size');if(b.length<p+4+n)return;
      const k=b.subarray(p,p+4),x=Buffer.from(b.subarray(p+4,p+4+n));for(let i=0;i<n;i++)x[i]^=k[i&3];this.buf=b.subarray(p+4+n);
      const op=b[0]&15;if(op==8){this.frame(8,Buffer.alloc(0));this.s.end();return}if(op==9){this.frame(10,x);continue}if(op==10)continue;
      this.part.push(x);if(this.part.reduce((a,c)=>a+c.length,0)>max)throw new Error('size');if(b[0]&128){const m=Buffer.concat(this.part).toString();this.part=[];this.on_(m)}}}
  on_(m){
    if(!this.ok){if(m[0]!='A'||!same(m.slice(1),crypto.createHash('sha256').update(load().key+this.nonce).digest('hex')))return this.refuse('key','이 기기는 등록되어 있지 않습니다');
      this.ok=true;this.text('Y');if(api.onClient)api.onClient(this);else this.refuse('busy','Mac이 준비 중입니다');return}
    if(m[0]=='R'){const i=m.indexOf('|'),w=this.wait.get(+m.slice(1,i));if(!w)return;this.wait.delete(+m.slice(1,i));const v=JSON.parse(m.slice(i+2));m[i+1]=='1'?w.no(new Error('iPad JS: '+v)):w.ok(v)}
    else if(m[0]=='~')this.emit('event',{params:{message:{text:m}}})}
  eval(js){if(this.dead)return Promise.reject(this.dead);const id=++this.seq;return new Promise((ok,no)=>{this.wait.set(id,{ok,no});this.text('E'+id+'|'+js)})}
  send(){return Promise.resolve()}
  refuse(why,msg){if(why!='busy')log('Wi-Fi 연결 거절: '+why);this.text('X'+why+'|'+msg);this.s.end();setTimeout(()=>this.s.destroy(),500)}
}
async function handle(q,s){
  const send=(c,b,t)=>{s.writeHead(c,{'Content-Type':(t||'text/plain')+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});s.end(b)};
  if(!await neighbour(q.socket))return send(403,'PadLink: 같은 개인 네트워크에 있는 기기만 연결할 수 있습니다.');
  if(q.method=='GET'&&q.url.split('?')[0]=='/')return send(200,start_({k:'',u:[`ws://${String(q.headers.host).replace(/[^\w.:-]/g,'')}/ws`]}),'text/html');
  // asked from a frame inside the iPad page: iOS gives a location to an ordinary web address, not to the built-in page. Coordinates go to the parent page only, rounded to about 1 km
  if(q.method=='GET'&&q.url=='/loc'){s.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return s.end('<!doctype html><meta charset=utf-8><script>parent.postMessage("padloc:?","*");navigator.geolocation.getCurrentPosition(function(p){parent.postMessage("padloc:"+p.coords.latitude.toFixed(2)+","+p.coords.longitude.toFixed(2),"*")},function(e){parent.postMessage("padloc:!"+e.code,"*")},{timeout:40000,maximumAge:600000})</'+'script>')}
  if(q.url=='/awake')return; // never answered: the page cancels it, and cannot be replaced by an answer
  if(q.method=='POST'&&q.url=='/pair'){let b='';for await(const d of q){b+=d;if(b.length>20)return send(400,'')}
    if(!code||Date.now()>code.until)return send(403,'숫자가 만료되었습니다. Mac에서 새 숫자를 받으세요');
    if(!same(b,code.n)){if(--code.left<=0)code=null;return send(403,code?'숫자가 다릅니다':'여러 번 틀렸습니다. Mac에서 새 숫자를 받으세요')}
    log('Wi-Fi: 새 기기를 등록했습니다 ('+String(q.socket.remoteAddress).replace(/^::ffff:/,'')+')');return send(200,load().key)}
  send(404,'')}
function start(){
  if(!load().on||server)return;
  const sv=server=http.createServer((q,s)=>handle(q,s).catch(()=>{try{s.destroy()}catch(e){}}));sv.headersTimeout=8000;sv.requestTimeout=10000;sv.maxConnections=40;
  sv.on('connection',s=>{socks.add(s);s.on('close',()=>socks.delete(s))});
  sv.on('upgrade',async(q,s,head)=>{s.on('error',()=>{});const k=q.headers['sec-websocket-key'];
    if(q.url!='/ws'||!k||head.length||!await neighbour(s)||s.destroyed)return s.destroy();
    s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+crypto.createHash('sha1').update(k+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')+'\r\n\r\n');new Link(s)});
  sv.on('error',e=>{log('Wi-Fi 연결을 열 수 없습니다: '+(e.code=='EADDRINUSE'?'포트 '+cfg.port+'을(를) 다른 프로그램이 쓰고 있습니다 (config/wifi.json에서 바꿀 수 있음)':e.message));if(server===sv)server=null});
  sv.listen(cfg.port,'0.0.0.0',()=>log('Wi-Fi 연결 대기: '+(addresses().map(a=>`http://${a}:${cfg.port}`).join(', ')||'개인 네트워크 없음')))}
const stop=()=>{if(server){server.close();server=null}for(const s of socks)s.destroy()};
// Mac editor panel
const newCode=()=>code={n:String(crypto.randomInt(1e6)).padStart(6,'0'),left:5,until:Date.now()+600000};
const state=async()=>{const c=load(),blocked=[];if(c.on)for(const a of addresses())if(!(await open_(a)).ok)blocked.push(a);if(c.on&&(!code||Date.now()>code.until-60000))newCode();return {on:c.on,up:!!server,urls:c.on?addresses().map(a=>`http://${a}:${c.port}`):[],code:c.on?code.n:'',blocked}};
async function act(a){load();if(a=='allow'){cfg.allow=cfg.allow||[];for(const x of addresses()){const n=await open_(x);if(n.id&&!cfg.allow.includes(n.id))cfg.allow.push(n.id)}save();kinds.clear()}
  if(a=='on'){cfg.on=true;save();start()}else if(a=='off'){cfg.on=false;save();code=null;stop()}else if(a=='code')newCode();
  else if(a=='reset'){cfg.key=crypto.randomBytes(16).toString('hex');save();code=null;stop();start()}}
const networks=async()=>Promise.all(Object.entries(os.networkInterfaces()).flatMap(([nic,l])=>l.filter(a=>nets().some(n=>n.address==a.address)).map(async a=>({nic,ok:(await open_(a.address)).ok}))));
const api=module.exports={networks,start,stop,info,linkJs,startPage:()=>start_(info()),state,act,onClient:null};
