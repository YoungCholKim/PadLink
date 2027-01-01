'use strict';
// One connection to the iPad (USB, or Wi-Fi when opts.link is given): shows the menu and runs the chosen mode.
const {openInspector,battery}=require('./usb'),{spawn}=require('child_process'),fs=require('fs'),path=require('path'),log=require('./log'),pad=require('./launchpad'),themes=require('./themes'),page=require('./page'),wifi=require('./wifi'),home=require('./home');
const HELPER=path.join(__dirname,'..','bin','PadLink.app','Contents','MacOS','PadHelper'),IPAD=f=>fs.readFileSync(path.join(__dirname,'ipad',f),'utf8');
const MODES=require('./modes');
const SAFARI='com.apple.mobilesafari',sleep=ms=>new Promise(r=>setTimeout(r,ms));
// offline start page; added to the home screen it opens full screen, without Safari's bars
const blank=()=>'data:text/html;charset=utf-8,'+encodeURIComponent(wifi.startPage());
const WEBAPP='com.apple.webapp';
const settings=()=>{try{return JSON.parse(fs.readFileSync(path.join(__dirname,'..','config','settings.json'),'utf8'))}catch(e){return {}}};
const med=(a,q)=>a.length?a.sort((x,y)=>x-y)[Math.min(a.length-1,a.length*q|0)]:0;

// opts: {mode, launch, stats, onMode}; resolves with the reason the session ended
async function session(dev,opts,ctl){
  let asked=false;const link=opts.link,light=!!link&&process.env.PADLINK_HEAVY!='1',w=link||await openInspector(dev);let closed=link?link.dead:null;const gone=new Promise(r=>w.on('closed',e=>{closed=e;r()}));
  ctl.drop=()=>w.s.destroy();
  // pages live in a helper process; its host is Safari or the home-screen app
  const host=a=>w.apps[(w.apps[a]||{}).WIRHostApplicationIdentifierKey]||w.apps[a]||{};
  const usable=now=>{let best=null,top=0,held=0;for(const a in w.pages)for(const p of w.pages[a]){if(!String(p.WIRTypeKey).startsWith('WIRTypeWeb'))continue;
      const h=host(a),mine=p.WIRTitleKey=='PadLink'||/^http:\/\/[\w.:-]+\/(padlink-)?awake$/.test(p.WIRURLKey||''),app=h.WIRApplicationBundleIdentifierKey==WEBAPP;if(!mine&&(app||p.WIRURLKey&&p.WIRURLKey!='about:blank'))continue;
      const v=1+(mine?1:0)+(app?2:0)+(h.WIRIsApplicationActiveKey?4:0);if(now&&a==now[0])held=Math.max(held,v);if(v>top){top=v;best=[a,p.WIRPageIdentifierKey]}}return now&&top<=held?null:best};
  if(!link){
  let t;for(let i=0;i<10&&!closed&&(!t||i<4);i++){await sleep(100);t=usable()}
  const active=()=>Object.values(w.apps).some(a=>[SAFARI,WEBAPP].includes(a.WIRApplicationBundleIdentifierKey)&&a.WIRIsApplicationActiveKey);
  if(!closed&&opts.launch&&(!t||!active())){w.launch(SAFARI);for(let i=0;i<50&&!closed&&!(t=usable());i++)await sleep(100)}
  if(closed)throw closed;
  if(!t){w.s.destroy();throw new Error('아이패드 잠금을 풀고 Safari에서 새 탭(+)을 열어 주세요')}
  w.attach(...t);await sleep(150);
  // A fresh tab is covered by Safari's Favorites view; a real (offline) page load removes it.
  if(await w.eval("location.protocol=='http:'&&window.PL&&!/awake$/.test(location.href)||location.protocol=='data:'&&(navigator.standalone||location.href.indexOf('padlink-v4')>0)?1:0")!=1){w.eval('location.href='+JSON.stringify(blank())).catch(()=>{});await sleep(1200)}

  // the user opened the other one (Safari <-> home-screen app): follow. iOS may call both active; then the home-screen app is the one in front
  w.on('pages',()=>{const n=usable(t);if(n&&!closed&&n[0]!=t[0]&&host(n[0]).WIRIsApplicationActiveKey){log('아이패드에서 화면을 옮겨 다시 연결합니다');w.s.destroy()}});
  }
  if(closed)throw closed;
  const nonce=Date.now().toString(36),ok=p=>p.catch(e=>{if(!closed)log('page: '+e.message.slice(0,200))});
  let sent=new Set(),padSent='',mode='menu',h=null,size=null,dims=null,granted=true,curBusy=false,curNext=null,list=null,chain=Promise.resolve();
  const T0=new Map(),lat=[[],[]];let frames=0,touches=0,photo=[];
  let fast=false; // settings.json "monitorFast": false = sharper but slower while something moves (Wi-Fi)
  const pushCur=()=>{if(curBusy||!curNext)return;const c=curNext;curNext=null;curBusy=true;ok(w.eval(c)).then(()=>{curBusy=false;pushCur()})};
  let kb=0;
  // one big frame in flight, or two small ones: lowest latency without a queue building up
  // Wi-Fi has a longer round trip: up to three, as long as they are light
  const grant=()=>{if(granted||!h||T0.size>(light&&!fast?2:1))return;let kb=0;for(const v of T0.values())kb+=v[1];if(light?kb>60000:[...T0.values()].some(v=>v[1]>25000))return;granted=true;h.stdin.write('G\n')};

  const stopHelper=async()=>{const x=h;h=null;ctl.helper=null;size=dims=null;if(!x||x.exitCode!==null)return;const d=new Promise(r=>x.once('exit',r));x.stdin.write('Q\n');await Promise.race([d,sleep(4000)]);if(x.exitCode===null){log('화면 도구가 늦게 끝나 강제 종료합니다');x.kill()}};
  const startHelper=()=>{
    granted=true;T0.clear();fast=light&&settings().monitorFast!==false;
    const x=h=ctl.helper=spawn(HELPER,[String(size[0]*2),String(size[1]*2),...(settings().openAppsOnIpad===false?['nofollow']:[]),...(light?['light']:[]),...(fast?['fast']:[])],{stdio:['pipe','pipe','ignore']});x.stdin.on('error',()=>{});x.on('error',()=>{log('화면 도구가 없습니다. build.command를 실행하세요');if(h===x){h=null;go('menu')}});
    let buf=Buffer.alloc(0),parts=[],have=0;
    x.stdout.on('data',d=>{parts.push(d);have+=d.length;if(have<5)return;if(buf.length>=4&&have<4+buf.readUInt32LE(0))return;
      buf=parts.length>1?Buffer.concat(parts):parts[0];let p=0;while(buf.length-p>=4){const n=buf.readUInt32LE(p);if(buf.length-p<4+n)break;fromHelper(x,String.fromCharCode(buf[p+4]),buf.toString('latin1',p+5,p+4+n));p+=4+n}
      buf=buf.subarray(p);parts=[buf];have=buf.length});
    x.on('exit',c=>{if(h!==x)return;h=null;const why=c==2?'가상 모니터를 만들지 못했습니다':c==3?'Mac의 화면 기록 권한이 필요합니다':c==4?'Mac 화면을 가져오지 못했습니다. 확장 모니터를 다시 켜 보세요':'';log('화면 도구 종료 코드 '+c+(why?' - '+why+(c==3?'. 시스템 설정 > 개인정보 보호 및 보안 > 화면 기록에서 PadLink를 켜고 다시 시작하세요':''):''));go('menu');if(why)ok(w.eval('G('+JSON.stringify(why)+')'))})};
  const fromHelper=(x,k,s)=>{if(x!==h)return;
    if(k=='F'){T0.set(parseInt(s.slice(2)),[performance.now(),s.length,/\/1$/.test(s)?1:0]);granted=false;grant();frames++;kb+=s.length/1024;ok(w.eval(s))}
    else if(k=='C'){curNext=s;pushCur()}
    else if(k=='S')ok(w.eval(s));
    else if(k=='D'){dims=s;T0.clear();ok(w.eval('I('+s+')'));log('확장 모니터 '+s.replace(',','x'));grant()}
    else log(s)};

  const showPad=async()=>{const v=await pad.view(),js='P('+JSON.stringify(v.groups)+','+JSON.stringify(v.ui)+')';if(js==padSent)return;padSent=js;await w.eval(js);
    for(const g of v.groups)for(const it of g.items){const k=it.ic.v;if(!['app','img','pic'].includes(it.ic.k)||sent.has(k))continue;const u=await pad.dataUrl(it.ic);if(mode!='pad')return;if(u){await w.eval('J('+JSON.stringify(k)+',"'+u+'")');sent.add(k)}}};
  const refresh=()=>{if(!closed&&mode=='pad')showPad().catch(e=>log('런치패드: '+e.message))};pad.onChange=refresh;themes.onChange=t=>{if(!closed)ok(w.eval('TH('+JSON.stringify(t)+')'))};
  pad.onFront=()=>refresh();pad.start();
  // Mac status every 2 s, slides every 0.7 s, only while that screen is open
  let run=0,last='',slides=new Set(),kick=null;
  const every=async(m,ms,f)=>{const me=++run;while(!closed&&mode==m&&me==run){try{await f(()=>!closed&&mode==m&&me==run)}catch(e){if(!closed)log(m+': '+e.message)}await new Promise(r=>{const t=setTimeout(r,ms);kick=()=>{clearTimeout(t);r()}})}};
  let art='';
  const statLoop=(m='stat',ms=2000)=>{art='';every(m,ms,async live=>{const s=JSON.parse(await pad.ask('stat','S'));if(s.media){if(s.media.key+s.media.art.length==art)s.media.art='';else art=s.media.key+s.media.art.length}if(live())await w.eval('Q('+JSON.stringify(s)+')')})};
  let homeSent='';const pushHome=()=>{if(closed||mode!='menu')return;const j=JSON.stringify(home.view());if(j!=homeSent){homeSent=j;ok(w.eval('HM('+j+')'))}};home.onChange=pushHome;
  // the iPad's charge can only be read over the cable
  let ibat=null,ibatAt=0;const readBat=async()=>{if(link||Date.now()-ibatAt<60000)return;ibatAt=Date.now();try{ibat=await battery(dev)}catch(e){ibat=null}};
  const menuLoop=()=>every('menu',15000,async live=>{pushHome();const s=JSON.parse(await pad.ask('stat','S'));if(s.media)s.media.art='';await readBat();if(ibat!==null)s.ibat=ibat;if(live())await w.eval('Q('+JSON.stringify(s)+')')});
  const talkLoop=()=>{last='';slides=new Set();let deck='';every('talk',700,async live=>{const j=await pad.ask('talk','O'),d=JSON.parse(j);if(!live())return;
    if((d.name||'')!=deck){deck=d.name||'';slides=new Set();await w.eval('OX()')}
    if(j!=last){last=j;await w.eval('O('+j+')')}
    for(const [id,n] of [[d.id,d.n],[d.nid,d.n+1]])if(id&&!slides.has(id)){const b=await pad.ask('talk','E '+n);if(!live())return;if(/^[A-Za-z0-9+/=]{50,}$/.test(b)){await w.eval('OJ('+JSON.stringify(id)+',"'+b+'")');slides.add(id)}}})};
  const KEYPAD=new Set(['esc','tab','enter','backspace','comma','numdiv','nummul','numsub','numadd','numdot',...Array.from({length:10},(_,i)=>'num'+i)]),MEDIA=new Set(['prev','next','playpause','volumeup','volumedown']),SHOW=new Set(['next','prev','start','here','end','black']);
  // keys with held modifiers, from the key row above the iPad keyboard
  const COMBO=/^((ctrl|alt|shift|cmd)\+)*([a-z0-9]|space|enter|backspace|delete|esc|tab|left|right|up|down|plus|minus|comma|period|slash|semicolon|backquote|num\d)$/;
  const input=c=>{if(mode=='touch')pad.tell('touch',c)};
  const go=m=>chain=chain.then(async()=>{if(closed)return;if(mode=='touch'&&m!='touch'){pad.ask('touch','C lu');pad.stop('touch')}mode=m;ctl.mode=m;opts.onMode(m);log('모드: '+m);await w.eval(`V('${m}')`);if(m!='monitor')await stopHelper();if(m=='pad'){padSent='';showPad().catch(e=>log('런치패드: '+e.message));statLoop('pad',3000)}if(m=='stat')statLoop();if(m=='talk')talkLoop();if(m=='menu')menuLoop();if(!['stat','menu','pad'].includes(m))pad.stop('stat');if(m!='talk')pad.stop('talk')}).catch(e=>{if(!closed)log('모드 전환: '+e.message)});
  ctl.go=m=>{asked=true;return go(m)};ctl.eval=js=>w.eval(js);

  w.on('event',e=>{const m=e.params&&e.params.message;if(!m||typeof m.text!='string'||!m.text.startsWith('~'+nonce+'.'))return;
    const s=m.text.slice(m.text.indexOf('|')+1),b=s.slice(1);
    switch(s[0]){
      case 'F':{const v=T0.get(+b);T0.delete(+b);if(v){const l=lat[v[2]];l.push(performance.now()-v[0]);if(l.length>500)l.shift();grant()}break}
      case 'T':touches++;if(h)h.stdin.write('T '+b+'\n');break;
      case 'Z':chain=chain.then(async()=>{const z=b.split(',').map(Number);if(mode!='monitor'||closed||size&&z[0]==size[0]&&z[1]==size[1])return;log('아이패드 표시 영역 '+z.join('x'));await stopHelper();size=z;startHelper()});break;
      case 'O':if(MODES.includes(b))go(b);break;
      case 'B':{const [g,i]=b.split(',').map(Number);pad.press(g,i).catch(e=>log('런치패드: '+e.message));break}
      case 'M':if(/^-?\d{1,4},-?\d{1,4}$/.test(b))input('M '+b);break;
      case 'W':if(/^-?\d{1,5},-?\d{1,5}$/.test(b))input('W '+b);break;
      case 'C':if(/^(l|r|m|ld|lu)$/.test(b)&&mode=='touch')pad.ask('touch','C '+b);break;
      case 'N':if((KEYPAD.has(b)||COMBO.test(b))&&mode=='touch')pad.ask('touch','K '+b);break;
      // iPad keyboard: n characters to take back, then new text. Never logged
      case 'K':{const j=b.indexOf('|'),n=b.slice(0,j),t=b.slice(j+1);if(mode=='touch'&&/^\d{1,4}$/.test(n)&&t.length<=4000)pad.ask('touch','B '+n+'\t'+Buffer.from(t).toString('base64'));break}
      case 'R':if((mode=='stat'||mode=='pad')&&MEDIA.has(b))pad.ask('stat','K '+b).then(()=>setTimeout(()=>kick&&kick(),300));else if(mode=='talk'&&SHOW.has(b))pad.ask('talk','X '+b).then(r=>{if(/^error/.test(r))log('발표: '+r);if(kick)kick()});break;
      case 'H':if(!b)ok(w.eval('TL('+JSON.stringify(themes.brief())+')'));else try{themes.set(b)}catch(e){log('테마: '+e.message)}break;
      case 'U':chain=chain.then(()=>pad.edit(JSON.parse(b))).catch(e=>log('꾸미기: '+e.message));break;
      case 'X':{const j=b.indexOf('|'),[g,i,n,k]=b.slice(0,j).split(',').map(Number);if(!n)photo=[];photo[n]=b.slice(j+1);if(photo.filter(Boolean).length==k&&n==k-1){const d=photo.join('');photo=[];chain=chain.then(()=>pad.photo(g,i,d)).then(()=>log('아이패드 사진을 버튼에 넣었습니다')).catch(e=>log('사진: '+e.message))}break}
      case 'D':try{const o=JSON.parse(b);if(o.a=='open')home.openMail();else if(['add','tick','del'].includes(o.a))home.todo(o);
        else if(o.a=='on'&&(o.k!='mail'||home.state().mail.saved))home.act({a:'on',k:o.k,v:o.v}).catch(e=>log('메인 화면: '+e.message));
        else if(['find','place','here'].includes(o.a))(o.a=='find'?home.places(o.q).then(l=>w.eval('HP('+JSON.stringify(l)+')')):(o.a=='here'?home.here(+o.lat,+o.lon):home.act({a:'place',name:o.name,lat:+o.lat,lon:+o.lon})).then(()=>w.eval('HP(null)'))).catch(e=>{log('날씨 지역: '+e.message);if(!closed)w.eval('HP(0)').catch(()=>{})})}catch(e){log('할 일: '+e.message)}break;
      case 'E':(async()=>{list=await pad.listApps();const on=await pad.appIds();await w.eval('L('+JSON.stringify(list.map(a=>[a.name,on.has(a.id)?1:0]))+')')})().catch(e=>log('앱 목록: '+e.message));break;
      case 'Y':if(list&&list[+b])pad.toggle(list[+b].id).catch(e=>log('앱 편집: '+e.message));break;
    }});
  const clock=()=>{const d=new Date();return w.eval('H('+(d.getTime()-d.getTimezoneOffset()*60000)+')')};
  const inject=async()=>{sent=new Set();homeSent='';await w.eval(page(nonce,themes.current(),!!link));await clock()};
  await w.send('Console.enable');
  const past=await w.eval("window.PL?JSON.stringify([PL.v,PL.on,PL.up,PL.stop,PL.n,Math.round((Date.now()-PL.last)/1000),PL.ws?PL.ws.readyState:-1,window.__aw||0,!!window.__off].concat(PL.h||[])):''").catch(()=>'');if(past)log('아이패드 기록: '+past);if(past)w.eval('PL.h&&(PL.h=[]),1').catch(()=>{});
  await inject();log((link?'Wi-Fi 연결됨':'아이패드 USB 연결됨')+(await w.eval('navigator.standalone?1:0')?' (전체화면 앱)':''));if(!asked)await go(opts.mode); // unless the Mac asked for a mode meanwhile

  // Reload or address-bar navigation wipes the page. Put it back, except in plain iPad mode where the user has moved on.
  let busy=false;const hb=setInterval(async()=>{if(busy||closed)return;busy=true;
    // a picture the iPad never answered would hold up all later ones
    const old=T0.values().next().value;if(h&&dims&&mode=='monitor'&&old&&performance.now()-old[0]>4000){log('아이패드가 그림에 답하지 않아 화면을 다시 보냅니다');T0.clear();granted=false;ok(w.eval('I('+dims+')'));h.stdin.write('R\n');grant()}
    try{if(!await w.eval('window.__off?('+(link?'':'PL.u='+JSON.stringify(wifi.info().u)+',')+'PL.beat(),1):0')){
      if(mode=='ipad'){log('일반 아이패드 모드: 연결을 놓아줍니다');w.s.destroy()}
      else{log('페이지가 새로고침되어 복구합니다');await inject();T0.clear();if(mode=='monitor'&&dims)await w.eval('I('+dims+')');await w.eval(`V('${mode}')`);padSent='';refresh();if(mode=='stat')statLoop();if(mode=='talk')talkLoop();if(mode=='menu')menuLoop();if(mode=='pad')statLoop('pad',3000);if(h){granted=false;h.stdin.write('R\n');grant()}}}}catch(e){}busy=false},700);
  const st=(opts.stats||settings().monitorStats)&&setInterval(()=>{if(frames||touches)log(`fps ${(frames/2).toFixed(1)} 크기 ${(kb/(frames||1)).toFixed(0)}KB 지연 ${lat.map((l,i)=>['움직임','선명'][i]+' '+l.length+'장 '+med(l,.5).toFixed(0)+'ms (95%: '+med(l,.95).toFixed(0)+'ms)').join(', ')} 터치 ${touches}`);frames=touches=kb=0;lat[0].length=lat[1].length=0},2000);
  await gone;clearInterval(hb);clearInterval(st);pad.onChange=pad.onFront=themes.onChange=home.onChange=null;if(mode=='touch')pad.ask('touch','C lu');pad.stop();await chain;await stopHelper();ctl.go=ctl.eval=ctl.drop=null;throw closed;
}
module.exports=session;
