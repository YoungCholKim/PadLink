'use strict';
// PadLink: waits for the iPad on USB, then runs sessions. A second start talks to the first one over a local pipe.
//   node src/main.js [stats]                 run
//   node src/main.js menu|monitor|pad|touch|stat|talk|timer|ipad   switch mode of the running PadLink
//   node src/main.js edit                    open the launchpad editor in the PC browser
//   node src/main.js status|quit
const net=require('net'),path=require('path'),{spawnSync}=require('child_process');
const PIPE='\\\\.\\pipe\\padlink-'+require('os').userInfo().username,arg=process.argv[2]||'',MODES=require('./modes');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ask=cmd=>new Promise(r=>{const c=net.connect(PIPE);let b='';c.on('connect',()=>c.write(cmd+'\n'));c.on('data',d=>b+=d);c.on('close',()=>r(b||null));c.on('error',()=>r(null))});

(async()=>{
  const cmd=MODES.includes(arg)||arg=='status'||arg=='edit'||arg=='quit'||arg=='js'?arg:'menu';
  const running=await ask(arg=='js'?'js '+process.argv[3]:arg==''||arg=='stats'?'hello':cmd);
  if(running){if(arg==''||arg=='stats'){await ask('menu');console.log('PadLink이 이미 실행 중입니다. 아이패드에 메뉴를 띄웠습니다.')}else console.log(running.trim());return}
  if(arg&&arg!='stats'){console.log('PadLink이 실행 중이 아닙니다.');process.exitCode=1;return}

  const log=require('./log'),usb=require('./usb'),session=require('./session'),pad=require('./launchpad'),wifi=require('./wifi');
  const blind=()=>process.env.PADLINK_TEST=='nousb'||!!process.env.PADLINK_TEST&&require('fs').existsSync(process.env.PADLINK_NOUSB||''),listDevices=async()=>blind()?[]:usb.listDevices(),findIpad=async()=>blind()?null:usb.findIpad(); // test: act as if no cable is there
  const ctl={mode:'',go:null,helper:null},state={device:null,mode:'menu',wake:false,at:0};let stopping=false;
  const quit=async()=>{if(stopping)return;stopping=true;log('종료');const x=ctl.helper;if(x&&x.exitCode===null){const d=new Promise(r=>x.once('exit',r));x.stdin.write('Q\n');await Promise.race([d,sleep(4000)])}
    // the guard switches the monitor driver off as its last act; Task Scheduler would end it together with us
    const g=ctl.guard;if(g&&g.exitCode===null){const d=new Promise(r=>g.once('exit',r));g.stdin.end();await Promise.race([d,sleep(6000)])}pad.stop();process.exit(0)};
  for(const s of ['SIGINT','SIGTERM','SIGHUP','SIGBREAK'])process.on(s,quit);
  const server=net.createServer(c=>{let b='';c.on('error',()=>{});c.on('data',async d=>{b+=d;if(!b.endsWith('\n'))return;b=b.trim();let r='ok';
    if(b=='quit'){c.end('종료합니다');return quit()}
    if(b=='status')r=ctl.go?'연결됨'+(wcur?'(Wi-Fi)':'')+', 모드: '+ctl.mode:state.device?'아이패드 인식됨, 대기 중 (마지막 모드: '+state.mode+')':'아이패드를 기다리는 중';
    else if(b=='edit')r=await require('./editor/server').open().then(()=>'브라우저에 편집기를 열었습니다',e=>'편집기: '+e.message);
    else if(MODES.includes(b)){state.mode=b;if(ctl.go)await ctl.go(b);else state.wake=true}
    else if(b.startsWith('js ')&&process.env.PADLINK_TEST)r=ctl.eval?await ctl.eval(b.slice(3)).then(String,e=>e.message):'no session';
    else if(b=='drop'&&process.env.PADLINK_TEST&&ctl.drop)ctl.drop();
    c.end(r)})});
  // a PadLink that is just closing needs a few seconds to turn the monitor off
  for(let i=0;;i++){const e=await new Promise(r=>{server.once('error',r);server.listen(PIPE,()=>{server.removeListener('error',r);r(null)})});if(!e)break;if(i>=12){log('PadLink을 시작할 수 없습니다: '+e.message);process.exit(1)}await sleep(1000)}
  server.on('error',e=>log('명령 통로: '+e.message));
  spawnSync(path.join(__dirname,'..','bin','PadHelper.exe'),['detach'],{windowsHide:true}); // left on by a crash or power cut
  // turns the virtual monitor off whenever Windows brings it back without an iPad session; ends when PadLink ends
  const guard=()=>{if(stopping)return;const g=ctl.guard=require('child_process').spawn(path.join(__dirname,'..','bin','PadHelper.exe'),['guard'],{stdio:['pipe','pipe','ignore'],windowsHide:true});
    g.stdin.on('error',()=>{});g.on('error',()=>{});g.stdout.on('data',d=>{if(String(d).includes('guard off'))log('Windows가 다시 켠 가상 모니터를 껐습니다')});g.on('exit',()=>setTimeout(guard,10000))};
  guard();
  log('PadLink 시작. 아이패드를 USB로 연결하세요.');
  // ---- Wi-Fi: one screen at a time. USB wins; between two Wi-Fi devices the newest wins ----
  let waiting=null,wcur=null,wakeUp=null;const TAKEN='다른 기기에서 쓰는 중입니다. 이 화면을 누르면 다시 가져옵니다';
  let usbLive=false;
  const usbOn=()=>ctl.go&&!wcur;
  wifi.onClient=l=>{if(usbOn()){if(ctl.mode!='ipad')return l.refuse('busy','다른 아이패드가 USB로 연결되어 있습니다');ctl.drop()}
    if(waiting)waiting.refuse('taken',TAKEN);if(wcur)wcur.refuse('taken',TAKEN);waiting=l;if(wakeUp)wakeUp()};
  wifi.start();
  // an iPad plugged in during a Wi-Fi session gets one try over USB, which is faster
  const watchUsb=async l=>{const seen=new Set((await listDevices().catch(()=>[])).map(d=>d.id));while(!stopping&&wcur===l&&!l.dead){await sleep(2000);const n=(await listDevices().catch(()=>[])).filter(d=>!seen.has(d.id));if(!n.length)continue;n.forEach(d=>seen.add(d.id));if(await findIpad().catch(()=>null)&&wcur===l){log('USB가 연결되어 옮깁니다');state.device=null;state.keep=true;l.s.destroy();return}}};
  // each waiting reason is logged once, until a connection succeeds
  const said=new Set(),say=m=>{if(!said.has(m))log(m);said.add(m)};
  while(!stopping){
    if(waiting&&!state.keep){const l=waiting;waiting=null;if(l.dead)continue;wcur=l;watchUsb(l);
      // a short drop, or a cable just pulled, continues where it was
      const mode=Date.now()-state.at<60000&&state.mode!='ipad'?state.mode:'menu';
      try{await session(null,{link:l,mode,stats:arg=='stats',onMode:m=>{state.mode=m;said.clear()}},ctl)}catch(e){log('Wi-Fi 연결 끝: '+e.message)}
      wcur=null;state.at=Date.now();continue}
    try{
      const now=await listDevices(),dev=state.device&&now.find(d=>d.id==state.device.id)?state.device:await findIpad();
      if(!dev){if(state.device)log('아이패드 분리됨');state.device=null;state.keep=false;say('대기: 아이패드 연결을 기다립니다')}
      else{
        const fresh=!state.device||state.device.id!=dev.id;if(fresh){state.device=dev;if(!state.keep||state.mode=='ipad')state.mode='menu';state.wake=true}state.keep=false;
        // plain iPad mode: leave Safari alone until re-plugged or asked from the PC
        if(state.mode!='ipad'||state.wake){const launch=state.wake;await session(dev,{mode:state.mode,launch,stats:arg=='stats',onMode:m=>{state.mode=m;state.wake=false;usbLive=true;said.clear();if(waiting&&m!='ipad'){waiting.refuse('busy','다른 아이패드가 USB로 연결되어 있습니다');waiting=null}}},ctl)}
      }
    }catch(e){state.keep=false;if(usbLive){usbLive=false;state.at=Date.now()}say('대기: '+(e.code=='ECONNREFUSED'?'Apple Mobile Device Service가 꺼져 있습니다 (iTunes 설치 확인)':e.message))}
    if(!stopping&&!waiting)await Promise.race([sleep(1000),new Promise(r=>wakeUp=r)]);
  }
})();
