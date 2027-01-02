  // ==== touchpad + number pad, PC status, presentation remote (inserted into page.js) ====
  function bar(t,x){return '<div class="bar"><div class="p f o" data-o="menu">'+svg('home')+'</div><div class="t">'+t+'</div><u></u>'+(x||'')+'</div>'}

  // ---- touchpad ----
  var KEYS=[['esc','esc'],['numdiv','÷'],['nummul','×'],['backspace',0,'erase'],['num7','7'],['num8','8'],['num9','9'],['numsub','−'],['num4','4'],['num5','5'],['num6','6'],['numadd','+'],['num1','1'],['num2','2'],['num3','3'],['tab','tab'],['num0','0'],['numdot','.'],['comma',','],['enter',0,'check']];
  var XK=[['esc','esc'],['tab','tab'],['ctrl','ctrl'],['alt','alt'],['shift','shift'],['win','win'],['left','←'],['up','↑'],['down','↓'],['right','→'],['delete','del'],['enter','enter']];
  $('touch').innerHTML=bar('터치패드','<textarea id="xt" rows="1" autocorrect="off" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea><div class="p" id="xs" data-x="sw">'+svg('swap')+'위치 바꿈</div><div class="p" id="xm" data-x="mx"></div><div class="p" id="xo" data-x="on">'+svg('keyboard')+'키보드</div><div class="p hi" id="xc" data-x="off">완료</div>')+'<div id="tw"><div id="xk">'+XK.map(function(k){return '<div data-h="'+k[0]+'">'+k[1]+'</div>'}).join('')+'</div><div id="tl"><div id="tp"><div id="th">두 손가락: 스크롤 · 벌리고 오므려 확대/축소 · 탭하면 오른쪽 클릭<br>세 손가락: 좌우 앱 전환 · 위로 모든 창 · 아래로 바탕 화면<br>네 손가락: 좌우 데스크톱 전환 · 오므리면 시작 메뉴</div><div id="tn"></div><div id="xh">위 칸에 보이는 글자가 PC에 바로 입력됩니다 · 여기는 터치패드</div></div><div id="tb"><div class="mk" data-h="l">왼쪽</div><div class="mk" data-h="r">오른쪽</div></div></div>'+
    '<div id="np">'+KEYS.map(function(k){return '<div class="nk'+(/^num\d|numdot|comma/.test(k[0])?'':' x')+'" data-h="'+k[0]+'">'+(k[2]?svg(k[2],28):k[1])+'</div>'}).join('')+'</div></div>';
  var F={},fn=0,maxF=0,t0=0,moved=0,upT=0,drag=false,rx=0,ry=0,sx=0,sy=0,held={},rep={};
  // gestures: g is what the fingers on the pad are doing (''=not clear yet), b0 where they were when the last one landed
  var g='',b0=null,zd=0,ax=0,vx=0,vy=0,vt=0,gl=null,tnT=null;
  function send(d){say('M'+d)}
  function geo(){var n=0,x=0,y=0,d=0,k;for(k in F){n++;x+=F[k].x;y+=F[k].y}x/=n;y/=n;for(k in F)d+=Math.sqrt((F[k].x-x)*(F[k].x-x)+(F[k].y-y)*(F[k].y-y));return{x:x,y:y,d:d/n}}
  window.TN=function(s){clearTimeout(tnT);$('tn').textContent=s;$('tn').style.display='block';tnT=setTimeout(function(){$('tn').style.display='none'},s.length>12?2600:800)};
  function gest(c,s){clk('G'+c);if(s)TN(s)}
  function wheel(dx,dy){sx-=dx*4;sy+=dy*4;var wx=Math.round(sx),wy=Math.round(sy);if(Math.abs(wx)<Math.abs(wy)*.6)wx=0;if(Math.abs(wy)<Math.abs(wx)*.6)wy=0;if(wx||wy){sx=sy=0;say('W'+wx+','+wy)}}
  // the page keeps rolling a little after a quick scroll
  function glide(){clearInterval(gl);gl=null;if(Date.now()-vt>60||Math.sqrt(vx*vx+vy*vy)<.3)return;if(Math.abs(vx)<Math.abs(vy)*.6)vx=0;if(Math.abs(vy)<Math.abs(vx)*.6)vy=0;
    gl=setInterval(function(){vx*=.9;vy*=.9;if(mode!='touch'||Math.sqrt(vx*vx+vy*vy)<.04){clearInterval(gl);gl=null;return}wheel(vx*25,vy*25)},25)}
  function multi(dx,dy){if(fn<maxF)return;var c=geo(),x=c.x-b0.x,y=c.y-b0.y,d=c.d-b0.d,t=Math.sqrt(x*x+y*y),now=Date.now();
    if(fn==2){
      if(!g){if(Math.abs(d)>11&&Math.abs(d)*2>t*1.3){g='zoom';zd=Math.max(c.d,10);moved=99}else if(t>=6&&t>Math.abs(d)*1.6){g='scroll';moved=99;vx=vy=0;vt=now}}
      if(g=='scroll'){wheel(dx,dy);var e=Math.max(8,now-vt);vx=vx*.6+dx/e*.4;vy=vy*.6+dy/e*.4;vt=now}
      else if(g=='zoom'){while(c.d>zd*1.12){zd*=1.12;gest('zoomin')}while(c.d<zd/1.12&&zd>12){zd/=1.12;gest('zoomout')}}
      return}
    if(!g){
      if(fn>3&&Math.abs(d)>26&&Math.abs(d)>t*.8){g='done';if(d<0)gest('start','시작 메뉴');else gest('down','바탕 화면')}
      else if(t>36){if(Math.abs(y)>Math.abs(x)*1.2){g='done';if(y<0)gest('up','열린 창 모두 보기');else gest('down','바탕 화면')}
        else if(Math.abs(x)>Math.abs(y)*1.2){if(fn==3){g='app';ax=c.x;gest(x>0?'app':'appback','앱 전환')}else{g='done';gest(x<0?'desknext':'deskprev',x<0?'다음 데스크톱':'이전 데스크톱')}}}
      if(g)moved=99}
    else if(g=='app'){while(c.x-ax>80){ax+=80;gest('appnext')}while(ax-c.x>80){ax-=80;gest('appprev')}}}
  function pad_(ev){if(mode!='touch')return;var e=ev.type,l=ev.changedTouches,now=Date.now(),i,t;
    for(i=0;i<l.length;i++){t=l[i];var id=t.identifier,h=t.target;while(h&&h!=B&&!(h.dataset&&h.dataset.h)&&h.id!='tp')h=h.parentNode;
      if(e=='touchstart'){
        if(h&&h.dataset&&h.dataset.h){ev.preventDefault();var k=h.dataset.h;held[id]=h;h.classList.add('dn');if(k=='l')clk('Cld');else if(k=='r')clk('Cr');else if(/^(ctrl|alt|shift|win)$/.test(k))modDown(k,h);else{k=combo(k);clk('N'+k);(function(id,k){rep[id]=setTimeout(function f(){say('N'+k);rep[id]=setTimeout(f,70)},450)})(id,k)}}
        else if(h&&h.id=='tp'){ev.preventDefault();clearInterval(gl);gl=null;if(!fn){t0=now;moved=0;maxF=0;g='';rx=ry=sx=sy=0;if(now-upT<260){drag=true;clk('Cld')}}F[id]={x:t.clientX,y:t.clientY};fn++;maxF=Math.max(maxF,fn);
          // more fingers right after a tap are a gesture, not a drag; fingers never land at exactly the same time
          if(drag&&fn>1&&moved<8){drag=false;say('Clu')}if(!g||g=='scroll'&&now-t0<250)g='';b0=geo()}}
      else if(e=='touchend'||e=='touchcancel'){
        if(held[id]){ev.preventDefault();held[id].classList.remove('dn');if(held[id].dataset.h=='l')say('Clu');modUp(held[id].dataset.h);delete held[id];clearTimeout(rep[id]);delete rep[id]}
        else if(F[id]){ev.preventDefault();delete F[id];fn--;if(g=='app'){g='done';gest(e=='touchend'?'appok':'appno')}if(!fn){upT=0;if(drag){drag=false;say('Clu');if(moved<8)upT=now}else if(g=='scroll'){if(e=='touchend')glide()}else if(!g&&moved<8&&now-t0<260&&e=='touchend'){if(maxF==1){clk('Cl');upT=now}else if(maxF==2)clk('Cr');else if(maxF==3)clk('Cm');else gest('notify','알림')}}}}}
    if(e=='touchmove'){var dx=0,dy=0,c=0;for(i=0;i<l.length;i++){t=l[i];var p=F[t.identifier];if(p){ev.preventDefault();dx+=t.clientX-p.x;dy+=t.clientY-p.y;p.x=t.clientX;p.y=t.clientY;c++}}
      if(!c)return;dx/=fn;dy/=fn;moved+=Math.abs(dx)+Math.abs(dy);if(fn>1&&!drag)return multi(dx,dy);if(moved<4)return;
      if(fn==1&&maxF==1||drag){var q=1.5+Math.min(2.2,Math.sqrt(dx*dx+dy*dy)*.09);rx+=dx*q;ry+=dy*q;var mx=Math.round(rx),my=Math.round(ry);rx-=mx;ry-=my;if(mx||my)send(mx+','+my)}}}
  function calm(){for(var i in rep)clearTimeout(rep[i]);for(i in held)held[i].classList.remove('dn');if(g=='app')say('Gappno');clearInterval(gl);gl=null;rep={};held={};F={};fn=0;g='';drag=false}
  // where the number pad sits; the PC remembers it
  var ly={sw:0,mx:0};
  window.LY=function(s,m){ly={sw:s,mx:m};var c=$('touch').classList;c[s?'add':'remove']('sw');c[m?'add':'remove']('mx');$('xm').innerHTML=svg(m?'shrink':'expand')+(m?'숫자판':'크게')};
  LY(0,0);
  function layTap(k){ly[k]=ly[k]?0:1;LY(ly.sw,ly.mx);say('L'+ly.sw+','+ly.mx)}

  // ---- the iPad's own keyboard ----
  // The field keeps what was typed since the caret last moved on the PC. Each change is sent as "take back n, add text";
  // that also covers Korean, where iOS replaces the last syllable on every key. Zero-width characters in front give the delete key something to delete.
  var kbOn=false,kAt=0,xv='',xz=0,xt=$('xt'),xw=null,mods={},Z='';while(Z.length<60)Z+='\u200b';
  var CL=/\uD83C[\uDDE6-\uDDFF]\uD83C[\uDDE6-\uDDFF]|(?:[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S])(?:[\uFE0F\u20E3\u0300-\u036F]|\uD83C[\uDFFB-\uDFFF]|\u200D(?:[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]))*/g;
  var JA='ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔㅁㄴㅇㄹㅎㅗㅓㅏㅣㅋㅌㅊㅍㅠㅜㅡㅃㅉㄸㄲㅆㅒㅖ',QW='qwertyuiopasdfghjklzxcvbnmqwertop',SYM={' ':'space','\n':'enter','+':'plus','=':'plus','-':'minus',',':'comma','.':'period','/':'slash',';':'semicolon','`':'backquote'};
  function parts(s){return s.match(CL)||[]}
  function xclear(){xv='';xz=Z.length;xt.value=Z;if(kbOn)try{xt.setSelectionRange(xz,xz)}catch(e){}}
  function anyMod(){for(var k in mods)return true;return false}
  function combo(k){var p='';['ctrl','alt','shift','win'].forEach(function(m){if(mods[m]){p+=m+'+';mods[m].used=true;if(!mods[m].down)modOff(m)}});return p+k}
  function modOff(m){if(mods[m]){mods[m].el.classList.remove('md');delete mods[m]}}
  // tap: for the next key only; hold: for every key until released
  function modDown(m,el){xsend();if(mods[m])return modOff(m);xclear();mods[m]={el:el,down:true,used:false};el.classList.add('md')}
  function modUp(m){if(mods[m]){mods[m].down=false;if(mods[m].used)modOff(m)}}
  // anything that may move the caret on the PC
  function clk(s){if(kbOn){xsend();say(s);xclear()}else say(s)}
  function xsend(){clearTimeout(xw);xw=null;if(!kbOn)return;var v=xt.value,t=v.replace(/\u200b/g,''),z=v.length-t.length,a=parts(xv),b=parts(t),i=0,bs,add;
    while(i<a.length&&i<b.length&&a[i]==b[i])i++;bs=a.length-i;add=b.slice(i);if(!xv&&!t&&z<xz)bs=1;xz=z;
    if(!bs&&!add.length)return;kAt=Date.now();
    if(anyMod()){var c=(add[add.length-1]||'').toLowerCase(),only=mods.shift&&!mods.ctrl&&!mods.alt&&!mods.win,j=JA.indexOf(c),k=!add.length?'backspace':SYM[c]||(/^[a-z0-9]$/.test(c)?c:c&&j>=0?QW.charAt(j):'');
      if(only&&add.length&&c!=' '&&c!='\n'){combo('');say('K0|'+add.join('').toUpperCase())}else if(k)say('N'+combo(k));return xclear()}
    while(add.length>1000){say('K'+bs+'|'+add.splice(0,1000).join(''));bs=0}
    say('K'+bs+'|'+add.join(''));xv=t;
    if(/\n/.test(t)||t.length>400&&/\s$/.test(t)||!t&&xz<12)xclear()}
  // iOS may report one Korean key as two changes (delete, insert): wait for both
  function xin(){if(!xw)xw=setTimeout(xsend,8)}
  function kb(on){if(on==kbOn)return;if(!on)xsend();for(var m in mods)modOff(m);kbOn=on;$('touch').classList[on?'add':'remove']('kb');
    if(on){kAt=Date.now();xclear();xt.focus();setTimeout(function(){window.scrollTo(0,0)},350)}else{xt.blur();window.scrollTo(0,0)}}
  xt.addEventListener('input',xin);xt.addEventListener('blur',function(){kb(false)}); // the keyboard's own hide key

  // ---- PC status ----
  function ring(id,n){return '<div class="rg"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="51" class="ro"/><circle cx="60" cy="60" r="51" class="ri" id="'+id+'r" transform="rotate(-90 60 60)" stroke-dasharray="0 321"/></svg><span>'+n+'</span><b id="'+id+'v"></b><div class="tk"><div id="'+id+'"></div></div><small id="'+id+'s"></small></div>'}
  $('stat').innerHTML=bar('PC 상태','<div class="r2" id="st4"></div>')+'<div id="sc"><div id="st1"><div id="st2"></div><div id="st3"></div></div><div id="rs">'+ring('g1','프로세서')+ring('g2','메모리')+ring('g3','배터리')+ring('g4','C 드라이브')+'</div>'+
    '<div id="np1"><div id="ar"></div><div id="nt"><b id="n1"></b><span id="n2"></span></div><div class="nb" data-r="prev">'+svg('prev',30)+'</div><div class="nb" data-r="playpause">'+svg('play',30)+'</div><div class="nb" data-r="next">'+svg('next',30)+'</div><div class="nb" data-r="volumedown">'+svg('volumedown',30)+'</div><div class="nb" data-r="volumeup">'+svg('volumeup',30)+'</div></div><div id="nw"></div></div>';
  function setR(i,v,c,s){$(i+'r').setAttribute('stroke-dasharray',Math.max(0,v)*3.204+' 321');$(i+'r').style.stroke=c;$(i).style.width=Math.max(0,v)+'%';$(i).style.background=c;$(i+'v').className=v<0?'no':'';$(i+'v').innerHTML=v<0?'없음':v+'<i>%</i>';$(i+'s').textContent=s||''}
  function lvl(v){return v>88?TM.c.levelhigh:v>70?TM.c.levelmid:TM.c.level}
  function sp(b){return b>1e6?(b/1048576).toFixed(1)+' MB/s':Math.round(b/1024)+' KB/s'}
  var ak=null;
  window.QQ=null;
  window.Q=function(s){window.QQ=s;setR('g1',s.cpu,lvl(s.cpu));setR('g2',s.mem,lvl(s.mem),s.memGB+' GB');setR('g3',s.bat,s.bat<20&&!s.ac?TM.c.levelhigh:TM.c.good,s.ac?'충전기 연결됨':s.life>0?Math.floor(s.life/3600)+'시간 '+Math.round(s.life%3600/60)+'분 남음':'');setR('g4',s.disk,lvl(s.disk),s.free+' GB 남음');
    $('nw').textContent='받기 '+sp(s.rx)+'   ·   보내기 '+sp(s.tx);var m=s.media;$('m1').innerHTML=(s.bat<0?'':'노트북 배터리 '+s.bat+'%')+(s.ibat===undefined?'':(s.bat<0?'':'<s> · </s>')+'<u>아이패드 '+s.ibat+'%</u>');$('m2').textContent=m&&m.title&&m.play?m.title+(m.artist?' · '+m.artist:''):'';if(!m||!mus||mus.key!=m.key)art='';mus=m;if(m&&m.art)art='data:image/jpeg;base64,'+m.art;musicFill();$('n1').textContent=m?m.title||'제목 없음':'재생 중인 음악이 없습니다';$('n2').textContent=m?m.artist+(m.play?'':(m.artist?' · ':'')+'일시정지'):'';
    var k=m?m.key:'';if(k!=ak||m&&m.art){ak=k;$('ar').innerHTML=m&&m.art?'':svg('music',40);$('ar').style.backgroundImage=m&&m.art?'url(data:image/jpeg;base64,'+m.art+')':'none'}};

  // ---- presentation remote ----
  $('talk').innerHTML=bar('<span id="k0">발표 리모컨</span>','<div class="p" data-t="-5">−5분</div><div class="p" id="k1" data-t="0"></div><div class="p" data-t="5">+5분</div>')+
    '<div id="kw"><div id="kl"><div id="k2" class="sl"></div><div id="kb"><div class="q" data-r="start">처음부터</div><div class="q" data-r="here">여기부터</div><div class="q" data-r="black">검은 화면</div><div class="q red" data-r="end">끝내기</div></div></div>'+
    '<div id="kr"><div id="k3"><b id="k4">0:00</b><span id="k5"></span><i data-t="r">타이머 초기화</i></div><div class="l">다음</div><div id="k6" class="sl"></div><div class="l">노트</div><div id="k7" class="s"></div></div></div>'+
    '<div id="kn"><div data-r="prev">이전</div><div data-r="next">다음</div></div>';
  var tm={run:false,acc:0,at:0,goal:15,seen:0},pic={},dk={};
  function clockT(){if(mode!='talk')return;var s=Math.floor((tm.acc+(tm.run?Date.now()-tm.at:0))/1000),r=tm.goal*60-s,m=Math.floor(s/60);$('k4').textContent=m+':'+('0'+s%60).slice(-2);$('k4').style.color=r<0?TM.c.bad:r<120?TM.c.warn:TM.c.ink;$('k5').textContent=r<0?Math.ceil(-r/60)+'분 초과':'남은 시간 '+Math.ceil(r/60)+'분';$('k1').textContent='목표 '+tm.goal+'분'}
  var kt=setInterval(clockT,500);
  function timer(on){if(on==tm.run)return;if(on)tm.at=Date.now();else tm.acc+=Date.now()-tm.at;tm.run=on;clockT()}
  function show_(el,id,msg){var u=pic[id];if(el._s===(u?id:msg))return;el._s=u?id:msg;el.style.backgroundImage=u?'url('+u+')':'none';el.innerHTML=u?'':'<div>'+msg+'</div>'}
  window.O=function(d){dk=d;$('k0').textContent=d.on?(d.n>d.total?'발표 끝':d.n+' / '+d.total)+(d.black?' · 검은 화면':''):'발표 리모컨';
    show_($('k2'),d.on&&d.id||'',d.on?d.n>d.total?'마지막 슬라이드가 끝났습니다':'슬라이드를 불러오는 중':'PowerPoint가 열려 있지 않습니다.<br>PDF나 다른 발표 프로그램에서는<br>버튼이 Page Up / Page Down 키로 동작합니다.');
    show_($('k6'),d.on&&d.nid||'',d.on&&!d.nid?'마지막 슬라이드':'');if($('k7')._t!==d.notes){$('k7')._t=d.notes;$('k7').textContent=d.on?d.notes||'노트가 없습니다':'';$('k7').scrollTop=0}
    if(d.on&&d.show!=tm.seen){tm.seen=d.show;timer(!!d.show)}};
  window.OJ=function(id,b){pic[id]='data:image/jpeg;base64,'+b;$('k2')._s=$('k6')._s=null;O(dk)};
  window.OX=function(){pic={}};
  function modeTap(d){if(d.r)say('R'+d.r);else if(d.t=='r'){tm.acc=0;tm.at=Date.now();clockT()}else if(d.t=='0')timer(!tm.run);else if(d.t){tm.goal=Math.max(5,tm.goal+ +d.t);clockT()}}
