'use strict';
// Used by check.command: is an iPad there, trusted, and is Web Inspector on? Prints no serial number.
const usb=require('../src/usb');let bad=0;
const show=(ok,what,fix)=>{if(ok)console.log('  \x1b[32m[정상] '+what+'\x1b[0m');else{bad++;console.log('  \x1b[33m[확인] '+what+'\x1b[0m\n         -> '+fix)}return ok};
const limit=(p,ms)=>Promise.race([p,new Promise((ok,no)=>setTimeout(()=>no(new Error('응답이 없습니다')),ms))]);
(async()=>{
  const d=await limit(usb.findIpad(),8000);if(!show(!!d,d?'아이패드가 연결됨':'아이패드가 보이지 않음','잠금을 풀고 케이블을 다시 꽂으세요. 충전 전용 케이블은 안 됩니다'))return;
  const i=await limit(usb.about(d),8000).catch(()=>({}));const v=parseInt(i.version)||0;
  show(v&&v<12,`${i.model||'?'}, iOS ${i.version||'?'}`+(v==9?'':v&&v<12?' (iOS 9에서만 시험했습니다)':''),'이 iOS는 USB 연결을 지원하지 않습니다. INSTALL.md의 "새 아이패드"처럼 Wi-Fi로 연결하세요');
  let w;try{w=await limit(usb.openInspector(d),8000)}catch(e){return show(false,'신뢰 또는 웹 속성: '+e.message,'아이패드에서 [신뢰]를 누르고, 설정 > Safari > 고급 > 웹 속성을 켜세요')}
  show(true,'이 Mac을 신뢰함');await new Promise(r=>setTimeout(r,2500));
  const n=Object.values(w.apps).filter(a=>/mobilesafari|webapp/.test(a.WIRApplicationBundleIdentifierKey)).length;
  show(n>0,n?'Safari 또는 PadLink 아이콘이 열려 있음':'Safari가 보이지 않음','아이패드에서 Safari를 열어 두세요. 열려 있는데도 이렇다면 설정 > Safari > 고급 > 웹 속성을 켜세요')
})().catch(e=>show(false,'USB 확인 실패: '+e.message,'케이블을 다시 꽂고, 안 되면 Mac을 다시 시작하세요')).finally(()=>process.exit(bad));
