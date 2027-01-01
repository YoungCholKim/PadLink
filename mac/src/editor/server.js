'use strict';
// Launchpad editor for the Mac browser. Reachable from this Mac only (127.0.0.1) and only with the one-time key in the URL.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{spawn}=require('child_process'),pad=require('../launchpad'),themes=require('../themes'),wifi=require('../wifi'),home=require('../home');
const KEY=crypto.randomBytes(18).toString('hex');let server=null;
const body=(q,max)=>new Promise((ok,no)=>{const l=[];let n=0;q.on('data',d=>{n+=d.length;if(n>max){no(new Error('too large'));q.destroy()}else l.push(d)});q.on('end',()=>ok(Buffer.concat(l)));q.on('error',no)});
async function handle(q,s){
  const port=server.address().port,u=new URL(q.url,'http://127.0.0.1'),send=(c,t,b)=>{s.writeHead(c,{'Content-Type':t,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});s.end(b)},json=o=>send(200,'application/json; charset=utf-8',JSON.stringify(o));
  const key=Buffer.from(String(q.headers['x-key']||u.searchParams.get('key')||''));
  if(q.headers.host!='127.0.0.1:'+port||key.length!=KEY.length||!crypto.timingSafeEqual(key,Buffer.from(KEY)))return send(403,'text/plain; charset=utf-8','edit-launchpad.command 로 다시 여세요');
  const p=u.pathname,m=q.method;
  if(m=='GET'&&p=='/')return send(200,'text/html; charset=utf-8',fs.readFileSync(path.join(__dirname,'editor.html'),'utf8').replace('ICON_SET',()=>fs.readFileSync(path.join(__dirname,'..','ipad','icons.json'),'utf8')));
  if(m=='GET'&&p=='/config')return json(await pad.config());
  if(m=='PUT'&&p=='/config'){pad.replace(JSON.parse(await body(q,2e6)));return json({ok:1})}
  const state=()=>json({current:themes.current().id,list:themes.brief()});
  if(p=='/themes'){if(m=='PUT')themes.set(String(await body(q,200)));else if(m=='POST')themes.save(JSON.parse(await body(q,5000)));else if(m=='DELETE')themes.remove(String(u.searchParams.get('id')));return state()}
  if(p=='/wifi'){if(m=='POST')await wifi.act(String(await body(q,20)));return json(await wifi.state())}
  if(p=='/home'){if(m=='POST')await home.act(JSON.parse(await body(q,2000)));return json(home.state())}
  if(m=='GET'&&p=='/places')return json(await home.places(u.searchParams.get('q')));
  if(m=='GET'&&p=='/apps')return json(await pad.listApps());
  if(m=='GET'&&p=='/recent')return json(pad.recent());
  if(m=='GET'&&p=='/appicon')return send(200,'image/png',Buffer.from(await pad.icon(u.searchParams.get('id')||''),'base64'));
  if(m=='GET'&&p=='/image'){const f=pad.imageFile(u.searchParams.get('f')||'');return f?send(200,f.endsWith('png')?'image/png':'image/jpeg',fs.readFileSync(f)):send(404,'text/plain','')}
  if(m=='POST'&&p=='/image')return json({file:pad.saveImage(await body(q,3e6))});
  send(404,'text/plain','');
}
async function open(){
  if(!server)await new Promise((ok,no)=>{server=http.createServer((q,s)=>handle(q,s).catch(e=>{try{s.writeHead(400,{'Content-Type':'text/plain; charset=utf-8'});s.end(e.message)}catch(x){}}));server.once('error',e=>{server=null;no(e)});server.listen(0,'127.0.0.1',ok)});
  const url=`http://127.0.0.1:${server.address().port}/?key=${KEY}`;
  if(process.env.PADLINK_TEST)require('../log')('editor '+url);else spawn('/usr/bin/open',[url],{detached:true,stdio:'ignore'}).unref();
  return url;
}
module.exports={open};
