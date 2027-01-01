'use strict';
// Launchpad: buttons from config/launchpad.json, run on the Mac through PadTool.
// The iPad only ever sends button numbers; what a button does is decided here.
const fs=require('fs'),path=require('path'),{spawn,execFile}=require('child_process'),log=require('./log');
const ROOT=path.join(__dirname,'..'),CFG=path.join(ROOT,'config','launchpad.json'),TOOL=path.join(ROOT,'bin','PadLink.app','Contents','MacOS','PadTool');
const CACHE=path.join(ROOT,'cache');fs.mkdirSync(CACHE,{recursive:true});
const FAVORITES=['com.google.chrome','com.kakao.kakaotalkmac','com.apple.finder','com.microsoft.word','com.microsoft.excel','com.microsoft.powerpoint','com.microsoft.outlook','com.anthropic.claudefordesktop','com.microsoft.vscode','md.obsidian','com.apple.safari','com.apple.notes','com.apple.calculator','com.apple.terminal','com.apple.systempreferences'];
let apps=null;
// Separate tool processes, so a macro that waits for a window never delays the touchpad.
const tools={};
function tool(name){
  if(tools[name])return tools[name];
  const p=spawn(TOOL,name=='main'?['serve','watch']:['serve'],{stdio:['pipe','pipe','ignore']}),t=tools[name]={p,queue:[]};let b='';p.stdout.setEncoding('utf8');p.stdin.on('error',()=>{});
  p.stdout.on('data',d=>{b+=d;let i;while((i=b.indexOf('\n'))>=0){const l=b.slice(0,i).trim();b=b.slice(i+1);if(l[0]=='!'){const [id,name]=l.slice(1).split('\t');front=id;recent=[[id,name||id],...recent.filter(x=>x[0]!=id)].slice(0,8);if(api.onFront)api.onFront(front)}else if(l[0]=='='){const q=t.queue.shift();if(q)q(l.slice(1))}}});
  const end=()=>{if(tools[name]===t)delete tools[name];for(const q of t.queue)q("tool exited");t.queue=[]};p.on("error",end);p.on("exit",end);return t}
let front='',recent=[];
const ask=(name,cmd)=>new Promise(r=>{const t=tool(name);t.queue.push(r);t.p.stdin.write(cmd.replace(/[\r\n]/g,' ')+'\n')});
const tell=(name,cmd)=>tool(name).p.stdin.write(cmd+'\n'); // pointer moves: no answer
const run=cmd=>ask('main',cmd);
const listApps=()=>apps||(apps=new Promise((ok,no)=>{const f=path.join(CACHE,'apps.json');execFile(TOOL,['apps',f],{timeout:60000},e=>{if(e){apps=null;return no(e)}
  const l=JSON.parse(fs.readFileSync(f,'utf8')).filter(a=>!/uninstall|제거$|삭제$|URL Handler$/i.test(a.name));l.sort((a,b)=>a.name.localeCompare(b.name,'ko'));ok(l)})}));
async function config(){
  if(!fs.existsSync(CFG)){const l=await listApps(),find=id=>l.find(a=>a.id.toLowerCase()==id);
    fs.mkdirSync(path.dirname(CFG),{recursive:true});
    const base=JSON.parse(fs.readFileSync(path.join(ROOT,'config','launchpad.default.json'),'utf8'));
    base.groups.find(g=>g.title=='앱').items=FAVORITES.map(find).filter(Boolean).map(a=>({type:'app',name:a.name,id:a.id}));
    // the samples may name an app this Mac does not have
    for(const g of base.groups)g.items=g.items.filter(i=>(i.steps||[i]).every(s=>s.type!='app'&&s.do!='app'||find(s.id.toLowerCase())));save(base)}
  return JSON.parse(fs.readFileSync(CFG,'utf8').replace(/^\uFEFF/,''))}
const save=c=>{const t=CFG+'.tmp';fs.writeFileSync(t,JSON.stringify(c,null,2));fs.renameSync(t,CFG)};
const changed=()=>{if(api.onChange)api.onChange()};

// ---- pictures ----
// item.icon: "" (default) | svg:<name> | emoji:<text> | text:<text> | img:<file> (fills the tile) | pic:<file> (icon-sized)
const IMAGES=path.join(ROOT,'config','images');fs.mkdirSync(IMAGES,{recursive:true});
const KEYICON={'cmd+c':'copy','cmd+v':'paste','cmd+x':'cut','cmd+z':'undo','cmd+shift+z':'redo','cmd+a':'selectall','cmd+s':'save','cmd+f':'search','showdesktop':'desktop','missioncontrol':'layers','tileleft':'left','tileright':'right','cmd+shift+5':'capture','cmd+shift+4':'capture','cmd+shift+3':'capture','cmd+alt+esc':'activity','lock':'lock','volumedown':'volumedown','volumeup':'volumeup','mute':'mute','prev':'prev','playpause':'play','next':'next','delete':'trash'};
function face(it){const m=/^(svg|emoji|text|img|pic):([\s\S]+)$/.exec(it.icon||'');if(m)return {k:m[1],v:m[2]};
  if(it.type=='app')return {k:'app',v:it.id};if(it.keys=='hangul')return {k:'text',v:'가A'};
  return {k:'svg',v:it.type=='keys'?KEYICON[it.keys]||'command':it.type=='url'?'globe':it.type=='text'?'edit':it.type=='macro'?'bolt':'folder'}}
const imageFile=n=>/^[a-f0-9]{16}\.(png|jpg)$/.test(n)&&fs.existsSync(path.join(IMAGES,n))?path.join(IMAGES,n):null;
function saveImage(b){ // PNG or JPEG only, up to 3 MB
  const ext=b.length>8&&b.readUInt32BE(0)==0x89504e47?'png':b.length>3&&b[0]==0xff&&b[1]==0xd8?'jpg':null;if(!ext||b.length>3e6)throw new Error('PNG나 JPEG 그림만 쓸 수 있습니다 (3MB 이하)');
  const n=require('crypto').createHash('sha256').update(b).digest('hex').slice(0,16)+'.'+ext;fs.writeFileSync(path.join(IMAGES,n),b);return n}
async function dataUrl(ic){
  if(ic.k=='app'){const b=await icon(ic.v);return b&&'data:image/png;base64,'+b}
  if(ic.k=='img'||ic.k=='pic'){const f=imageFile(ic.v);return f&&'data:image/'+(f.endsWith('png')?'png':'jpeg')+';base64,'+fs.readFileSync(f,'base64')}
  return null}
// a group with "app" is only shown while one of those programs is in front
const shown=a=>!a||!!front&&a.toLowerCase().split(/[,\s]+/).includes(front);
// what the iPad draws
async function view(){const c=await config();return {ui:c.ui||{scale:1},groups:c.groups.map((g,n)=>({g:n,title:g.title,app:g.app||'',items:g.items.map(i=>({type:i.type,name:i.name,keys:i.type=='keys'?i.keys:'',color:i.color||'',tint:i.tint==null?'':i.tint,size:i.size||'s',line:i.line?1:0,ic:face(i)}))})).filter(g=>shown(g.app))}}

// ---- editing ----
const str=(v,n)=>String(v==null?'':v).replace(/[\u0000-\u001f]/g,' ').slice(0,n);
function cleanStep(s){switch(s.do){case 'app':return {do:'app',id:str(s.id,500),name:str(s.name,80)};case 'keys':return {do:'keys',keys:str(s.keys,60).toLowerCase()};case 'text':return {do:'text',text:String(s.text||'').replace(/\r/g,'').slice(0,5000)};case 'url':return {do:'url',url:str(s.url,2000)};case 'run':return {do:'run',path:str(s.path,500),args:str(s.args,1000)};
  case 'wait':return {do:'wait',ms:Math.max(0,Math.min(10000,+s.ms||0))};case 'place':return {do:'place',pos:['left','right','top','bottom','full','center'].includes(s.pos)?s.pos:'center'}}return null}
function cleanItem(i){const o={type:['app','keys','url','run','text','macro'].includes(i.type)?i.type:'keys',name:str(i.name,40)};
  if(o.type=='app')o.id=str(i.id,500);if(o.type=='keys')o.keys=str(i.keys,60).toLowerCase();if(o.type=='text')o.text=String(i.text||'').replace(/\r/g,'').slice(0,5000);if(o.type=='macro')o.steps=(i.steps||[]).slice(0,30).map(cleanStep).filter(Boolean);if(o.type=='url')o.url=str(i.url,2000);if(o.type=='run'){o.path=str(i.path,500);o.args=str(i.args,1000)}
  if(/^(#[0-9a-f]{6}|p[0-7])$/i.test(i.color||''))o.color=i.color;if(Number.isInteger(i.tint)&&i.tint>=0&&i.tint<8)o.tint=i.tint;if(['w','l'].includes(i.size))o.size=i.size;if(i.line)o.line=true;if(/^(svg|emoji|text|img|pic):/.test(i.icon||''))o.icon=str(i.icon,80);return o}
const scale=v=>Math.max(.7,Math.min(1.8,+v||1));
function replace(c){if(!c||!Array.isArray(c.groups))throw new Error('bad config');save({v:5,ui:{scale:scale(c.ui&&c.ui.scale)},groups:c.groups.slice(0,40).map(g=>({title:str(g.title,40),...(g.app?{app:str(g.app,200).toLowerCase()}:{}),items:(g.items||[]).slice(0,200).map(cleanItem)}))});changed()}
// edits made on the iPad: only look and order, never what a button runs
async function edit(o){const c=await config();
  if(o.act=='scale'){c.ui={...c.ui,scale:scale(o.v)};return save(c)}
  const l=c.groups[o.g]&&c.groups[o.g].items;if(!l||!l[o.i])return;
  if(o.act=='del')l.splice(o.i,1);
  else if(o.act=='move'){if(l[o.to])l.splice(o.to,0,l.splice(o.i,1)[0])}
  else if(o.act=='set'){const p={};for(const k of ['name','size','color','icon'])if(k in o.patch)p[k]=o.patch[k];l[o.i]=cleanItem({...l[o.i],...p})}
  save(c);changed()}
async function photo(g,i,b64){await edit({act:'set',g,i,patch:{icon:'img:'+saveImage(Buffer.from(b64,'base64'))}})}
async function icon(id){const f=path.join(CACHE,'icon-'+require('crypto').createHash('md5').update(id).digest('hex')+'.txt');
  if(fs.existsSync(f))return fs.readFileSync(f,'utf8');const r=await run('I '+id);if(!/^[A-Za-z0-9+/=]{50,}$/.test(r))return '';fs.writeFileSync(f,r);return r}
const b64=t=>Buffer.from(t||'','utf8').toString('base64');
const command=it=>it.type=='keys'?'K '+it.keys:it.type=='app'?'A '+it.id:it.type=='url'?'U '+it.url:it.type=='text'?'T '+b64(it.text):it.type=='run'?'R '+it.path+'\t'+(it.args||''):'?? '+it.type;
let macro=false;
async function runMacro(it){if(macro)return '다른 묶음 동작이 진행 중입니다';macro=true;
  try{for(const [n,s] of (it.steps||[]).entries()){let r='ok';
      if(s.do=='wait')await new Promise(k=>setTimeout(k,Math.max(0,Math.min(10000,+s.ms||0))));
      else r=await run(s.do=='place'?'P '+s.pos:command({...s,type:s.do}));
      if(r!='ok')return (n+1)+'단계 '+s.do+': '+r}
    return 'ok'}finally{macro=false}}
async function press(g,i){const c=await config(),it=c.groups[g]&&c.groups[g].items[i];if(!it)return 'no such button';
  if(it.type=='macro'){const r=await runMacro(it);log(`런치패드: ${it.name} -> ${r}`);return r}
  const r=await run(command(it));
  log(`런치패드: ${it.name} -> ${r}`);return r}
// add/remove an app in the first ordinary group
const appGroup=c=>c.groups.find(g=>!g.app&&g.items.some(i=>i.type=='app'))||c.groups.find(g=>!g.app)||(c.groups.push({title:'앱',items:[]}),c.groups[c.groups.length-1]);
const appIds=async()=>new Set(appGroup(await config()).items.map(x=>x.id));
async function toggle(id){const c=await config(),l=await listApps(),a=l.find(x=>x.id==id);if(!a)return;const it=appGroup(c).items,k=it.findIndex(x=>x.id==id);k>=0?it.splice(k,1):it.push({type:'app',name:a.name,id});save(c);changed()}
const stop=name=>{for(const k in tools)if(!name||k==name){const t=tools[k];delete tools[k];t.p.stdin.end()}};
const api=module.exports={config,view,dataUrl,face,replace,edit,photo,saveImage,imageFile,icon,press,toggle,listApps,appIds,ask,tell,start:()=>tool('main'),front:()=>front,recent:()=>recent,stop,onChange:null,onFront:null};
