'use strict';
// Used by check.command: is Wi-Fi on, and is this network allowed? Reads only; prints no address.
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');let bad=0;
const show=(ok,what,fix)=>{if(ok)console.log('  \x1b[32m[정상] '+what+'\x1b[0m');else{bad++;console.log('  \x1b[33m[확인] '+what+'\x1b[0m\n         -> '+fix)}};
(async()=>{
  let c;try{c=JSON.parse(fs.readFileSync(path.join(__dirname,'..','config','wifi.json'),'utf8'))}catch(e){return show(false,'아직 설정하지 않음','setup.command를 실행하세요')}
  if(c.on===false)return console.log('  꺼져 있음 (USB만 사용). edit-launchpad.command의 Wi-Fi에서 켤 수 있습니다');
  const s=await require('../src/wifi').networks();
  if(!s.length)show(false,'개인 네트워크에 연결되어 있지 않음','Wi-Fi나 유선 네트워크에 연결하세요');
  for(const n of s)show(n.ok,'네트워크('+n.nic+'): '+(n.ok?'허용함':'허용하지 않음'),'내 네트워크가 맞다면 edit-launchpad.command > Wi-Fi > 이 네트워크 허용');
  let f='';try{f=execFileSync('/usr/libexec/ApplicationFirewall/socketfilterfw',['--getblockall'],{encoding:'utf8'})}catch(e){}
  if(/block all.*enabled|set to block all/i.test(f)&&!/disabled/i.test(f))show(false,'macOS 방화벽이 모든 연결을 막음','시스템 설정 > 네트워크 > 방화벽 > 옵션에서 "모든 수신 연결 차단"을 끄세요');
})().catch(e=>show(false,'Wi-Fi 확인 실패: '+e.message,'edit-launchpad.command의 Wi-Fi에서 확인하세요')).finally(()=>process.exit(bad));
