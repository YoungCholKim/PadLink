'use strict';
// Used by setup.command while PadLink is stopped: turns Wi-Fi on or off and allows the network this Mac is on now.
const wifi=require('../src/wifi');
(async()=>{const l=JSON.parse(process.argv[2]);wifi.info();
  if(l.includes('off')){await wifi.act('off');return console.log('  USB로만 씁니다. 나중에 edit-launchpad.command의 Wi-Fi에서 켤 수 있습니다.')}
  await wifi.act('on');await wifi.act('allow');const s=await wifi.state();
  console.log(!s.urls.length?'  지금은 연결된 네트워크가 없습니다. 나중에 edit-launchpad.command의 Wi-Fi에서 허용하세요.':s.blocked.length?'  지금 네트워크를 알아볼 수 없어 허용하지 못했습니다. edit-launchpad.command의 Wi-Fi에서 다시 해 보세요.':'  OK');
})().catch(e=>console.log('  Wi-Fi 설정: '+e.message)).finally(()=>process.exit(0));
