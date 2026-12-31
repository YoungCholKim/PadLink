'use strict';
// USB transport: usbmuxd -> lockdown -> com.apple.webinspector (iOS 9). No network, no iPad app.
const net=require('net'),tls=require('tls'),{EventEmitter}=require('events'),crypto=require('crypto');
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
const xml=o=>Buffer.from('<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>'+Object.entries(o).map(([k,v])=>`<key>${k}</key>`+(typeof v=='number'?`<integer>${v}</integer>`:`<string>${esc(v)}</string>`)).join('')+'</dict></plist>');
const get=(x,k)=>(new RegExp(`<key>${k}</key>\\s*(?:<(?:string|integer|data)>([^<]*)|<(true|false)/>)`).exec(x)||[]).slice(1).find(v=>v!==undefined);

// ---- binary plist ----
function bplist(root){
  const objs=[];
  const add=v=>{const i=objs.length;objs.push(null);
    if(Buffer.isBuffer(v)||typeof v=='string'||typeof v=='boolean'||typeof v=='number')objs[i]=v;
    else{const ks=Object.keys(v);objs[i]={k:ks.map(add),v:ks.map(k=>add(v[k]))}}return i};
  add(root);
  const out=[Buffer.from('bplist00')],off=[];let pos=8;
  const put=b=>{out.push(b);pos+=b.length};
  const head=(t,n)=>{if(n<15)return Buffer.from([t<<4|n]);const b=Buffer.alloc(6);b[0]=t<<4|15;b[1]=0x12;b.writeUInt32BE(n,2);return b};
  for(const o of objs){off.push(pos);
    if(Buffer.isBuffer(o)){put(head(4,o.length));put(o)}
    else if(typeof o=='string'){put(head(5,o.length));put(Buffer.from(o,'latin1'))}
    else if(typeof o=='boolean')put(Buffer.from([o?9:8]));
    else if(typeof o=='number'){const b=Buffer.alloc(5);b[0]=0x12;b.writeUInt32BE(o,1);put(b)}
    else{put(head(13,o.k.length));put(Buffer.from([...o.k,...o.v]))}}
  const t=Buffer.alloc(off.length*4+32);off.forEach((p,i)=>t.writeUInt32BE(p,i*4));
  const q=off.length*4;t[q+6]=4;t[q+7]=1;t.writeUInt32BE(off.length,q+12);t.writeUInt32BE(0,q+20);t.writeUInt32BE(pos,q+28);
  out.push(t);return Buffer.concat(out);
}
function unbplist(b){
  const q=b.length-32,os=b[q+6],rs=b[q+7],top=b.readUInt32BE(q+20),tab=b.readUInt32BE(q+28);
  const at=i=>b.readUIntBE(tab+i*os,os);
  const obj=i=>{let p=at(i);const t=b[p]>>4;let n=b[p]&15;p++;
    if(t==0)return n==9?true:n==8?false:null;
    if(t==1){return n<=2?b.readUIntBE(p,1<<n):Number(b.readBigInt64BE(p+(n==4?8:0)))}
    if(t==2)return n==2?b.readFloatBE(p):b.readDoubleBE(p);
    if(t==3)return b.readDoubleBE(p);
    if(n==15){const l=1<<(b[p]&15);n=b.readUIntBE(p+1,l);p+=1+l}
    if(t==4)return b.subarray(p,p+n);
    if(t==5)return b.toString('latin1',p,p+n);
    if(t==6)return Buffer.from(b.subarray(p,p+n*2)).swap16().toString('utf16le');
    const ref=j=>obj(b.readUIntBE(p+j*rs,rs));
    if(t==10||t==12)return Array.from({length:n},(_,j)=>ref(j));
    if(t==13){const o={};for(let j=0;j<n;j++)o[ref(j)]=ref(n+j);return o}
    return null};
  return obj(top);
}

// ---- buffered reader ----
function rdr(s){
  let chunks=[],have=0,w=null,err=null;
  const t=()=>{if(w&&have>=w.n){const all=chunks.length==1?chunks[0]:Buffer.concat(chunks);const r=all.subarray(0,w.n);chunks=[all.subarray(w.n)];have-=w.n;const f=w.f;w=null;f(r)}};
  const on=d=>{chunks.push(d);have+=d.length;t()};
  const die=e=>{err=err||e;if(w){const r=w.r;w=null;r(err)}};
  s.on('data',on);s.on('error',die);s.on('close',()=>die(new Error('USB connection closed')));
  s.rd=n=>err?Promise.reject(err):new Promise((f,r)=>{w={n,f,r};t()});
  s.detach=()=>{s.removeListener('data',on);s.pause()};
  return s;
}
const conn=()=>rdr(net.connect(27015,'127.0.0.1').setNoDelay(true));
async function mux(s,o){const b=xml({ClientVersionString:'padlink',ProgName:'padlink',...o});const h=Buffer.alloc(16);h.writeUInt32LE(b.length+16,0);h.writeUInt32LE(1,4);h.writeUInt32LE(8,8);h.writeUInt32LE(1,12);s.write(Buffer.concat([h,b]));const r=await s.rd(16);return (await s.rd(r.readUInt32LE(0)-16)).toString()}
async function ld(s,o){const b=xml({Label:'padlink',...o});const h=Buffer.alloc(4);h.writeUInt32BE(b.length);s.write(Buffer.concat([h,b]));const r=await s.rd(4);return (await s.rd(r.readUInt32BE(0))).toString()}
async function port(id,p){const s=conn();const r=await mux(s,{MessageType:'Connect',DeviceID:id,PortNumber:((p&255)<<8)|(p>>8)});if(get(r,'Number')!='0')throw new Error('USB port connect failed: '+get(r,'Number'));return s}

// USB devices known to Apple's driver: [{id,serial}] ; id changes on every plug-in
async function listDevices(){
  const c=conn();const l=await mux(c,{MessageType:'ListDevices'});c.destroy();
  return [...l.matchAll(/<key>ConnectionType<\/key>\s*<string>(\w+)<[\s\S]*?<key>DeviceID<\/key>\s*<integer>(\d+)[\s\S]*?<key>SerialNumber<\/key>\s*<string>([^<]+)/g)].filter(x=>x[1]=='USB').map(x=>({id:+x[2],serial:x[3]}));
}
const kind=new Map();
// first USB device that is an iPad (iPhones are ignored)
async function findIpad(){
  for(const d of await listDevices()){
    if(!kind.has(d.serial)){const s=await port(d.id,62078);const r=await ld(s,{Request:'GetValue',Key:'ProductType'});s.destroy();kind.set(d.serial,get(r,'Value')||'')}
    if(kind.get(d.serial).startsWith('iPad'))return d}
  return null;
}
// a trusted (TLS) lockdown session
async function trusted(dev){
  const c2=conn();const pr=await mux(c2,{MessageType:'ReadPairRecord',PairRecordID:dev.serial});c2.destroy();
  const raw=get(pr,'PairRecordData');if(!raw)throw new Error('아이패드에서 "이 컴퓨터를 신뢰"를 눌러 주세요');
  const rec=Buffer.from(raw,'base64').toString(),f=k=>Buffer.from(get(rec,k)||'','base64');
  const s=await port(dev.id,62078);
  const r=await ld(s,{Request:'StartSession',HostID:get(rec,'HostID'),SystemBUID:get(rec,'SystemBUID')});
  if(get(r,'Error'))throw new Error('lockdown: '+get(r,'Error'));
  s.detach();
  const t=rdr(tls.connect({socket:s,key:f('HostPrivateKey'),cert:f('HostCertificate'),rejectUnauthorized:false,minVersion:'TLSv1',maxVersion:'TLSv1.2',ciphers:'ALL:@SECLEVEL=0'}));
  await new Promise((ok,no)=>{t.once('secureConnect',ok);t.once('error',no)});
  return t}
// the iPad's own charge in %, or null
async function battery(dev){const t=await trusted(dev);try{const v=get(await ld(t,{Request:'GetValue',Domain:'com.apple.mobile.battery',Key:'BatteryCurrentCapacity'}),'Value');return /^\d+$/.test(v||'')?+v:null}finally{t.destroy()}}
async function openInspector(dev){
  const t=await trusted(dev);
  const sv=await ld(t,{Request:'StartService',Service:'com.apple.webinspector'});
  if(get(sv,'Error'))throw new Error('webinspector: '+get(sv,'Error'));
  const w=await port(dev.id,+get(sv,'Port'));t.destroy();
  return new Inspector(w);
}

class Inspector extends EventEmitter{
  constructor(s){super();this.s=s;this.id=crypto.randomUUID().toUpperCase();this.sender=crypto.randomUUID().toUpperCase();
    this.apps={};this.pages={};this.seq=0;this.wait=new Map();this.chunk=7500;this.loop();
    this.rpc('_rpc_reportIdentifier:',{})}
  raw(o){const b=bplist(o);const h=Buffer.alloc(4);h.writeUInt32BE(b.length);this.s.cork();this.s.write(h);this.s.write(b);this.s.uncork()}
  rpc(sel,arg){const b=bplist({__selector:sel,__argument:{WIRConnectionIdentifierKey:this.id,...arg}});
    let p=0;while(b.length-p>this.chunk){this.raw({WIRPartialMessageKey:b.subarray(p,p+this.chunk)});p+=this.chunk}
    this.raw({WIRFinalMessageKey:b.subarray(p)})}
  async loop(){let part=[];try{for(;;){const n=(await this.s.rd(4)).readUInt32BE(0);const o=unbplist(await this.s.rd(n));
      if(o.WIRPartialMessageKey){part.push(Buffer.from(o.WIRPartialMessageKey));continue}
      if(o.WIRFinalMessageKey){part.push(o.WIRFinalMessageKey);const m=unbplist(Buffer.concat(part));part=[];this.on_(m)}else this.on_(o)}}
    catch(e){for(const w of this.wait.values())w.no(e);this.wait.clear();this.emit('closed',e)}}
  on_(m){const a=m.__argument||{},s=m.__selector;
    if(s=='_rpc_reportConnectedApplicationList:'){this.apps=a.WIRApplicationDictionaryKey||{};for(const k in this.apps)this.listing(k)}
    else if(s=='_rpc_applicationConnected:'){this.apps[a.WIRApplicationIdentifierKey]=a;this.listing(a.WIRApplicationIdentifierKey)}
    else if(s=='_rpc_applicationUpdated:'){const k=a.WIRApplicationIdentifierKey;this.apps[k]={...this.apps[k],...a};this.emit('pages')}
    else if(s=='_rpc_applicationDisconnected:'){delete this.apps[a.WIRApplicationIdentifierKey];delete this.pages[a.WIRApplicationIdentifierKey];this.emit('pages');if(a.WIRApplicationIdentifierKey==this.app)this.s.destroy()}
    else if(s=='_rpc_applicationSentListing:'){this.pages[a.WIRApplicationIdentifierKey]=Object.values(a.WIRListingKey||{});this.emit('pages')}
    else if(s=='_rpc_applicationSentData:'){const j=JSON.parse(a.WIRMessageDataKey.toString());
      if(j.id&&this.wait.has(j.id)){const w=this.wait.get(j.id);this.wait.delete(j.id);j.error?w.no(new Error(j.error.message)):w.ok(j.result)}else this.emit('event',j)}
    this.emit('rpc',s,a)}
  launch(bundle){this.rpc('_rpc_requestApplicationLaunch:',{WIRApplicationBundleIdentifierKey:bundle})}
  listing(app){this.rpc('_rpc_forwardGetListing:',{WIRApplicationIdentifierKey:app})}
  attach(app,page){this.app=app;this.page=page;this.rpc('_rpc_forwardSocketSetup:',{WIRApplicationIdentifierKey:app,WIRPageIdentifierKey:page,WIRSenderKey:this.sender})}
  send(method,params){const id=++this.seq;const p=new Promise((ok,no)=>this.wait.set(id,{ok,no}));
    this.rpc('_rpc_forwardSocketData:',{WIRApplicationIdentifierKey:this.app,WIRPageIdentifierKey:this.page,WIRSenderKey:this.sender,WIRSocketDataKey:Buffer.from(JSON.stringify({id,method,params:params||{}}))});return p}
  async eval(js){const r=await this.send('Runtime.evaluate',{expression:js,returnByValue:true});if(r.wasThrown)throw new Error('iPad JS: '+JSON.stringify(r.result));return r.result.value}
}
// model and iOS version, no pairing needed
async function about(dev){const s=await port(dev.id,62078);try{const v=async k=>get(await ld(s,{Request:'GetValue',Key:k}),'Value');return {model:await v('ProductType'),version:await v('ProductVersion')}}finally{s.destroy()}}
module.exports={about,openInspector,battery,listDevices,findIpad,bplist,unbplist};
