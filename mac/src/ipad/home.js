  // ---- main screen extras: weather, mail, to-do. Mac -> page: HM({w,m,t}) ----
  var hd={};
  function cls(){B.className=(FULL?'full ':'')+(TM.light?'lt ':'')+(hd.w||hd.m||hd.t?'hw ':'')+(hd.t?'htd':'')}
  function deg(n){return String(n).replace('-','−')+'°'}
  function rowT(t){return '<div class="tr'+(t.done?' dn':'')+'" data-h="tick" data-v="'+t.id+'">'+svg(t.done?'done':'todo')+'<em>'+esc(t.text)+'</em></div>'}
  function home(){
    var w=hd.w,m=hd.m,l=hd.t;cls();$('h1').style.display=w?'block':'none';$('h2').style.display=m?'block':'none';$('h3').style.display=l?'block':'none';
    if(w)$('h1').innerHTML=w.set?svg('cloudsun')+'<span>날씨<br>눌러서 지역 고르기</span>':w.txt?svg(w.ic)+'<b>'+deg(w.t)+'</b><span>'+esc(w.txt)+(w.rain>=30&&!/[비눈]|뇌우|소나기/.test(w.txt)?'<s> · 비 '+w.rain+'%</s>':'')+'<u><br>'+deg(w.hi)+' / '+deg(w.lo)+'</u></span>':'<span>날씨를 가져오는 중</span>';
    if(m)$('h2').innerHTML=svg('mail')+(m.err?'<span>메일 확인 안 됨<br>Mac 편집기에서 확인하세요</span>':'<b>'+(m.n===null?'–':m.n>999?'999+':m.n)+'</b><span>읽지 않은<br>메일</span>');
    if(l){var o=l.filter(function(t){return !t.done}),a=o.concat(l.filter(function(t){return t.done})),h=$('h3');h.innerHTML='<div class="th3" data-h="todo">할 일'+(o.length?' <b>'+o.length+'</b>':'')+svg('plus')+'</div><div id="tr"></div>';
      var n=Math.max(1,Math.floor((h.clientHeight-$('tr').offsetTop)/(/^aurora$/.test(TM.look)?32:34)));
      $('tr').innerHTML=a.length?a.slice(0,n).map(rowT).join(''):'<div class="tr" data-h="todo"><em>눌러서 할 일을 적으세요</em></div>'}
    if($('tl2'))$('tl2').innerHTML=todoRows();if($('hs1'))setTop()}
  window.HM=function(d){hd=d;home()};
  function todoRows(){return hd.t&&hd.t.length?hd.t.map(function(t){return '<div style="display:flex">'+rowT(t)+'<div class="tx" data-h="del" data-v="'+t.id+'">'+svg('close')+'</div></div>'}).join(''):'<div class="l">아직 없습니다</div>'}
  function tell(o){say('D'+JSON.stringify(o))}
  function addT(){var i=$('ti'),v=i.value.replace(/^\s+|\s+$/g,'');i.value='';if(v)tell({a:'add',text:v})}
  // ---- settings sheet: weather place by the iPad's position or by name, and what to show ----
  var pls=[],fr=null,ft=0,fu=0;
  function setTop(){var c=hd.c||{};$('hs1').innerHTML='<div class="row">'+[['weather','날씨',c.w,c.p],['todo','할 일',c.t,1],['mail','메일 건수',c.m,c.ms]].map(function(k){return '<div class="q'+(k[2]?' y':'')+'" data-h="'+(k[3]?'on':'no')+'" data-v="'+k[0]+'">'+k[1]+'</div>'}).join('')+'</div><div class="l">날씨 지역'+(c.p?': '+esc(c.p):'')+'</div>'}
  function hint(s){if($('hs2'))$('hs2').innerHTML='<div class="l">'+s+'</div>'}
  window.HP=function(l){if(!$('hs2'))return;if(l===null)return hint('저장했습니다');if(!l)return hint('Mac이 날씨 서비스에 연결하지 못했습니다');pls=l;if(!l.length)return hint('찾지 못했습니다. 시·군 이름으로 적어 보세요');$('hs2').innerHTML=l.slice(0,5).map(function(p,i){return '<div class="tr" data-h="place" data-v="'+i+'"><em>'+esc(p.name)+' <s>'+esc(p.sub)+'</s></em></div>'}).join('')};
  // iOS refuses a position to this built-in page, so a small frame from the Mac's own address asks for it
  function unframe(){clearTimeout(ft);if(fr&&fr.parentNode)fr.parentNode.removeChild(fr);fr=null}
  function locate(i){unframe();if(!i)fu=PL.on?[PL.ws.url].concat(PL.u):PL.u.slice(0);if(!fu[i])return hint('아이패드가 Mac과 같은 Wi-Fi에 연결되어 있어야 위치를 쓸 수 있습니다. 도시 이름으로 찾아도 됩니다');
    hint('위치를 확인하는 중입니다. 묻는 창이 뜨면 "승인" 또는 "허용"을 누르세요');fr=D.createElement('iframe');fr.style.cssText='position:absolute;left:0;top:0;width:1px;height:1px;opacity:0;border:0';fr.src=fu[i].replace('ws:','http:').replace(/ws$/,'loc');B.appendChild(fr);ft=setTimeout(function(){locate(i+1)},6000)}
  function gotLoc(e){if(!fr||e.source!=fr.contentWindow)return;var s=String(e.data),m=/^padloc:(-?[\d.]+),(-?[\d.]+)$/.exec(s);if(s=='padloc:?'){clearTimeout(ft);return}setTimeout(unframe,0);
    if(m){hint('지역 이름을 찾는 중');tell({a:'here',lat:+m[1],lon:+m[2]})}else hint(s=='padloc:!1'?'위치 사용이 거절되었습니다. 다시 누르고 "승인"(허용)을 고르거나, 아이패드 설정 → 개인 정보 보호 → 위치 서비스를 켜고 Safari를 허용해 주세요':'지금은 위치를 알 수 없습니다. 도시 이름으로 찾아 주세요')}
  window.addEventListener('message',gotLoc,false);
  function findP(){var v=$('hq').value.replace(/^\s+|\s+$/g,'');if(v.length<2)return hint('두 글자 이상 적어 주세요');hint('찾는 중');tell({a:'find',q:v})}
  function homeTap(d){
    if(d.h=='set'){$('sheet').innerHTML='<div class="l" style="margin-top:0">메인 화면에 보일 것</div><div id="hs1"></div><div class="row"><div class="q" data-h="here">현재 위치로 설정</div></div><div class="row" style="margin-top:10px"><input class="x" id="hq" maxlength="40" placeholder="또는 도시 이름 (예: 수원)" style="flex:3"><div class="q" data-h="find">찾기</div></div><div id="hs2"></div><div class="row" style="margin-top:18px"><div class="q y" data-h="shut">완료</div></div>';setTop();$('dim').style.display='block';$('hq').onkeydown=function(e){if(e.keyCode==13){e.preventDefault();findP()}};return}
    if(d.h=='here')return locate(0);if(d.h=='find')return findP();if(d.h=='place'){var p=pls[+d.v];hint('저장하는 중');return tell({a:'place',name:p.name,lat:p.lat,lon:p.lon})}
    if(d.h=='on'){var c=hd.c||{};return tell({a:'on',k:d.v,v:!(d.v=='weather'?c.w:d.v=='todo'?c.t:c.m)})}
    if(d.h=='no')return hint(d.v=='mail'?'메일은 비밀번호가 필요해서 Mac의 edit-launchpad.command → 메인 화면에서 한 번 연결해야 합니다':'먼저 아래에서 지역을 고르세요');
    if(d.h=='mail')tell({a:'open'});else if(d.h=='tick'||d.h=='del')tell({a:d.h,id:d.v});else if(d.h=='add')addT();
    else if(d.h=='shut'){$('sheet').innerHTML='';$('dim').style.display='none';scrollTo(0,0)}
    else if(d.h=='todo'){$('sheet').innerHTML='<div class="row"><input class="x" id="ti" maxlength="80" placeholder="할 일 적기" style="flex:3"><div class="q" data-h="add">추가</div></div><div id="tl2">'+todoRows()+'</div><div class="row" style="margin-top:18px"><div class="q y" data-h="shut">완료</div></div>';$('dim').style.display='block';$('ti').onkeydown=function(e){if(e.keyCode==13){e.preventDefault();addT()}}}
    else if(d.h=='full'){$('sheet').innerHTML='<div class="fs"><b>주소창 없이 전체화면으로 쓰기</b><p><i>1</i>Safari 오른쪽 위의 '+svg('share')+' 공유 버튼을 누릅니다</p><p><i>2</i>아래 줄에서 <u>홈 화면에 추가</u>를 고르고 <u>추가</u>를 누릅니다</p><p><i>3</i>홈 화면에 생긴 <u>PadLink</u> 아이콘으로 엽니다</p></div><div class="row"><div class="q y" data-h="shut">확인</div></div>';$('dim').style.display='block'}}
