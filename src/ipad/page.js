// Runs inside Safari 9 on the iPad (ES5 only). Injected over USB; nothing is installed on the iPad.
// PC -> page: V(mode) I F S C (monitor)  P J L (launchpad)  TH TL (themes)     page -> PC: console.log('~NONCE.n|<letter>payload')
(function(){
  if(window.__off)__off();
  var D=document,B=D.body,n=0,mode='',TM=THEME;
  function say(s){s='~'+NONCE+'.'+(++n)+'|'+s;if(!PL.send(s))console.log(s)}
  window.__note=function(s){$('msg').textContent=s?' · '+s:'';linkState()};
  // opened from the home screen: no Safari bars, content runs under the 20 px status bar
  var FULL=!!navigator.standalone,TOP=FULL?20:0;
  function icon(){var c=D.createElement('canvas'),x=c.getContext('2d');c.width=c.height=152;
    function rr(a,b,w,h,r){x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath();x.fill()}
    x.fillStyle='#000';x.fillRect(0,0,152,152);x.fillStyle='#f2f1ee';rr(28,38,96,68,12);x.fillStyle='#ff6a3d';rr(78,62,50,60,11);return c.toDataURL('image/png')}
  D.title='PadLink';
  D.head.innerHTML='<title>PadLink</title><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="PadLink"><link rel="apple-touch-icon" href="'+icon()+'"><style id="css">'+TM.css+'</style>';
  B.removeAttribute('style');B.className=FULL?'full':'';
  var IC=ICON_SET;
  function svg(n,z){return '<svg class="i" viewBox="0 0 24 24"'+(z?' width="'+z+'" height="'+z+'"':'')+'>'+(IC[n]||IC.command).replace(/#fff/g,'currentColor')+'</svg>'}
  // a colour is #rrggbb, "#background/#ink" or p0-p7 (a slot of the theme's palette)
  function shade(h,f){var o='#';for(var i=1;i<7;i+=2){var v=parseInt(h.substr(i,2),16);v=Math.round(f>0?v+(255-v)*f:v*(1+f));o+=('0'+v.toString(16)).slice(-2)}return o}
  function paint(h){if(/^p[0-7]$/.test(h||''))h=TM.pal[+h.charAt(1)];if(!/^#[0-9a-f]{6}(\/#[0-9a-f]{6})?$/i.test(h||''))return '';var a=h.split('/'),v=function(i){return parseInt(a[0].substr(i,2),16)};
    return 'background:'+a[0]+(TM.fill=='gradient'?';background:linear-gradient(150deg,'+shade(a[0],.24)+','+shade(a[0],-.18)+')':'')+';color:'+(a[1]||(v(1)*.3+v(3)*.59+v(5)*.11>TM.at?'#1c0a03':'#ffffff'))+';'}
  var CARDS=[['monitor','desktop','확장 모니터','터치되는 두 번째 화면'],['pad','grid','런치패드','앱과 단축키를 한 번에'],['touch','mouse','터치패드','마우스, 키보드, 숫자'],['stat','gauge','PC 상태','배터리, 성능, 음악'],['talk','present','발표 리모컨','슬라이드, 노트, 타이머'],['timer','timer','타임타이머','남은 시간을 한눈에']];
  function cards(){$('cards').innerHTML=CARDS.map(function(c,i){return '<div class="card" data-o="'+c[0]+'" style="'+(TM.cards?paint(TM.cards[i]):'')+'">'+svg(c[1])+'<b>'+c[2]+'</b><span>'+c[3]+'</span></div>'}).join('')}
  B.innerHTML='<div id="bg"></div><div class="v" id="mon"><canvas id="c" style="position:absolute"></canvas><img id="p" style="position:absolute;left:0;top:0;display:none;pointer-events:none"><div id="mb"></div></div>'+
    '<div class="v" id="menu"><div id="clock"></div><div id="mi"><div id="date"></div><div id="m1"></div><div id="m2"></div></div><div class="p f o" id="tbn" data-o="theme">'+svg('palette')+'<i>테마</i></div><div id="cards"></div><div id="hm"><div id="h1" data-h="set"></div><div id="h2" data-h="mail"></div><div id="h3"></div></div><div id="ms"><span id="cns"></span><span id="msg"></span>'+(FULL?'':' · <div id="fu" data-h="full">주소창 없이 전체화면으로 쓰는 방법</div>')+'</div></div>'+
    '<div class="v s" id="pad"><div class="bar"><div class="p f o" data-o="menu">'+svg('home')+'</div><div class="t" id="pt"></div><u></u>'+
      '<div class="p ne" data-o="monitor">'+svg('desktop')+'모니터</div><div class="p ne" data-m="edit">'+svg('edit')+'꾸미기</div>'+
      '<div class="p ed" data-o="theme">'+svg('palette')+'테마</div><div class="p ed" data-s="-1">작게 −</div><div class="p ed" data-s="1">크게 +</div><div class="p ed" data-e="1">'+svg('plus')+'앱</div><div class="p ed hi" data-m="done">완료</div></div><div id="pg"></div><div style="height:34px"></div></div>'+
    '<div class="v s" id="edit"><div class="bar"><div class="t" style="margin-left:4px">런치패드에 넣을 앱</div><u></u><div class="p hi" data-o="pad">완료</div></div><div id="el"></div></div>'+
    '<div class="v" id="ipad"><div id="ip">'+svg('tablet')+'<b>일반 아이패드 모드</b><p>홈 버튼을 눌러 평소처럼 쓰세요</p><div class="p" data-o="menu">PadLink 메뉴로 돌아가기</div></div></div>'+
    '<div class="v" id="touch"></div><div class="v s" id="stat"></div><div class="v" id="talk"></div>'+
    '<div class="v s" id="thm"><div class="bar"><div class="t" style="margin-left:4px">테마</div><u></u><div class="p" data-h="set">'+svg('home')+'메인 화면 설정</div><div class="p hi" data-o="untheme">완료</div></div><div id="tg"></div></div>'+
    '<div id="dim"><div id="sheet"></div></div><div id="cnb"></div>';
  function $(i){return D.getElementById(i)}
  // ---- time timer: beside the body, so that a running timer survives when the PC sends this page again ----
  var tw=$('tmw');if(!tw){tw=D.createElement('div');tw.id='tmw';D.documentElement.appendChild(tw)}
  tw.innerHTML||(tw.innerHTML='<p></p><div class="p f o" data-o="menu"></div>');tw.lastChild.innerHTML=svg('home');tw.style.top=TOP+'px';
  function tfit(){var f=tw.querySelector('iframe');if(f){f.style.width=innerWidth+'px';f.style.height=innerHeight-TOP+'px'}}
  // the site itself, opened by the iPad. It may not replace PadLink's page. Read again after 3 hours, when no timer can be running any more
  var tAt=+tw.getAttribute('data-at')||0;
  function ttOpen(){var f=tw.querySelector('iframe'),n=Date.now();if(f&&n-tAt<10800000)return tfit();if(f)tw.removeChild(f);tsay('');
    if(navigator.onLine===false)return toff();var got=false;tnote('인터넷이 필요한 메뉴입니다');
    f=D.createElement('iframe');f.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');
    // old iOS stretches a scrolling frame to its content, and the page, sized by the frame, would grow without end
    if(/ OS ([3-9]|1[0-2])_/.test(navigator.userAgent))f.setAttribute('scrolling','no');
    tw.setAttribute('data-at',tAt=n);tw.insertBefore(f,tw.lastChild);tfit();f.onload=function(){got=true};f.src='https://timetimer.072s.com/';
    // another site's frame does not tell whether it failed, so two small pictures are tried
    function fail(){if(!got&&f.parentNode==tw){tw.removeChild(f);toff()}}
    function probe(l){var i=new Image(),t=setTimeout(next,9000);function next(){clearTimeout(t);i.onload=i.onerror=null;if(l.length>1)probe(l.slice(1));else fail()}i.onload=function(){clearTimeout(t)};i.onerror=next;i.src=l[0]+'?'+n}
    probe(['https://timetimer.072s.com/cdn-cgi/images/cf-icon-browser.png','https://www.google.com/favicon.ico'])}
  function tsay(h){tw.firstChild.innerHTML=h}
  function toff(){tsay('<b>인터넷이 필요한 메뉴입니다</b>아이패드를 인터넷에 연결한 뒤 다시 시도하세요<br><i data-o="timer">다시 시도</i>')}
  var tnT2;function tnote(s){var u=tw.querySelector('u')||tw.insertBefore(D.createElement('u'),tw.lastChild);u.textContent=s;u.style.display='block';clearTimeout(tnT2);tnT2=setTimeout(function(){u.style.display='none'},2600)}
  function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;')}
  window.V=function(m){mode=m;['mon','menu','pad','edit','ipad','touch','stat','talk'].forEach(function(i){$(i).style.display=(i==(m=='monitor'?'mon':m))?'block':'none'});tw.style.display=m=='timer'?'block':'none';(m=='timer'?tw:B).insertBefore($('cnb'),m=='timer'?tw.lastChild:null);if(m=='timer')ttOpen();$('bg').style.display=m=='monitor'?'none':'block';$('mb').style.display=m=='monitor'?'block':'none';$('thm').style.display='none';$('dim').style.display='none';if(m!='pad'&&m!='edit')edit(false);if(m=='monitor')size();if(m=='pad')lay();if(m=='menu')home();kb(false);calm();clockT()};
  window.G=function(s){$('msg').textContent=s?' · '+s:''};

  // ---- link to the PC: a line on the main screen, and a notice on every screen while it is lost ----
  var lst='',lat=PL.lat||0,lwas=!!PL.was; // PL outlives this page, which the PC sends again after a loss
  function linkState(){var n=Date.now(),s=PL.stop?'taken':!PL.up?'lost':PL.on?'wifi':lst!='usb'&&n-PL.last>3000?'lost':'usb',b=$('cnb'),ok=s=='wifi'||s=='usb';if(s!=lst){if(ok&&lwas)lat=PL.lat=n;else if(!ok&&(lst=='wifi'||lst=='usb'||!lst))lat=n;lwas=PL.was=!ok;lst=s;
      $('cns').innerHTML='<i class="'+(ok?'on':'no')+'"></i>'+(s=='wifi'?'Wi-Fi로 연결됨':s=='usb'?'USB로 연결됨':s=='taken'?'연결 안 됨':'PC와 연결 끊김')}
    var t=ok?(lat&&n-lat<3500?'PC와 다시 연결되었습니다 ('+(s=='wifi'?'Wi-Fi':'USB')+')':''):s=='taken'?'PC와 연결되어 있지 않습니다. 화면을 누르면 다시 연결합니다':n-lat<15000?'PC와 연결이 끊겼습니다. 다시 연결하는 중':'PC를 찾을 수 없습니다. PC가 켜져 있고 같은 Wi-Fi인지 확인하세요';
    if(mode=='ipad')t='';b.style.display=t?'block':'none';b.className=ok?'on':'no';if(t&&b.textContent!=t)b.textContent=t}
  window.__lost=linkState;var lt=setInterval(linkState,1000);

  // ---- clock: PC time, because an offline iPad may be wrong ----
  var skew=0;window.H=function(t){skew=t-Date.now();tick()};
  function tick(){var d=new Date(Date.now()+skew),h=d.getUTCHours(),m=('0'+d.getUTCMinutes()).slice(-2),t=(TM.zero&&h<10?'0':'')+h+':'+m;if($('clock').textContent==t)return;$('clock').innerHTML=t.replace(':','<i>:</i>');$('pt').textContent=$('st2').textContent=$('st4').textContent=t;$('st3').textContent=$('date').textContent=(d.getUTCMonth()+1)+'월 '+d.getUTCDate()+'일 '+'일월화수목금토'.charAt(d.getUTCDay())+'요일'}
  var ck=setInterval(tick,2000);

  // ---- themes ----
  window.TH=function(t){TM=t;$('css').textContent=t.css;cards();home();$('clock').textContent='';tick();if(window.QQ)Q(QQ);clockT();if(mode=='pad')lay();mark()};
  function mark(){var l=D.querySelectorAll('.th');for(var i=0;i<l.length;i++)l[i].classList[l[i].getAttribute('data-g')==TM.id?'add':'remove']('y')}
  // small picture of each theme, drawn from its colours
  function box(l,t,w,h,c,r){return '<u style="left:'+l+'%;top:'+t+'%;width:'+w+'%;height:'+h+'%;border-radius:'+r+'px;background:'+c+'"></u>'}
  window.TL=function(l){$('tg').innerHTML=l.map(function(t){var c=t.c,o='',i,k=function(i){return t.cards?t.cards[i].split('/')[0]:c.tile},ck=function(s){return '<b style="color:'+c.ink+";font-family:"+t.nums.replace(/"/g,"'")+';'+s+'">9<span style="color:'+(t.look=='night'?c.accent:'inherit')+'">:</span>41</b>'};
      if(t.look=='paper'){o=ck('left:7%;top:10%;font-weight:400;font-size:62px');for(i=0;i<5;i++)o+=box(62,16+i*15,i?22:28,3.5,i?c.ink:c.accent,2)}
      else if(t.look=='night'){o=ck('left:0;right:0;top:12%;text-align:center;font-size:84px;letter-spacing:-4px');for(i=0;i<6;i++)o+=box(9+i*14.5,76,8.500,13,i==1?c.accent:c.tile,6)}
      else if(t.look=='pieces')o=box(4,6,44,56,k(0),12)+box(52,6,44,26,c.ink,12)+box(52,36,20,26,k(1),10)+box(76,36,20,26,k(2),10)+box(4,67,20,27,k(3),10)+box(28,67,44,27,k(4),10)+box(76,67,20,27,k(5),10);
      else{o=ck('left:0;right:0;top:9%;text-align:center;font-size:40px');for(i=0;i<6;i++)o+=box(8+(i%3)*29,40+(i>2?28:0),26,24,k(i),9)}
      return '<div class="th" data-g="'+t.id+'"><div class="tv" style="background:'+t.page.replace(/"/g,"'")+'">'+o+'</div>'+esc(t.name)+'</div>'}).join('');mark()};

  // ---- taps ----
  // iOS Safari does not send click to document for plain divs, so taps are detected from touches (also ~300 ms faster).
  var tp=null,DK=['x','h','g','o','b','e','y','m','s','z','w','n','k','d','r','t'];
  function A(ev){if(mode=='monitor')return;var l=ev.changedTouches[0],e=ev.type;
    if(e=='touchstart')tp=ev.touches.length==1?{x:l.clientX,y:l.clientY,t:ev.target}:null;
    else if(e=='touchmove'){if(tp&&Math.abs(l.clientX-tp.x)+Math.abs(l.clientY-tp.y)>14)tp=null}
    else{if(e=='touchend'&&tp&&tp.t.tagName!='INPUT'&&K(tp.t))ev.preventDefault();tp=null}}
  function K(t){while(t&&t!=B&&!(t.dataset&&DK.some(function(k){return t.dataset[k]!==undefined})))t=t.parentNode;if(!t||t==B)return false;var d=t.dataset;
    if(D.activeElement&&D.activeElement.tagName=='INPUT')D.activeElement.blur();
    if(d.n===undefined&&d.k===undefined){t.classList.add('on');setTimeout(function(){t.classList.remove('on')},140)}
    if(d.x=='sw'||d.x=='mx')layTap(d.x);else if(d.x)kb(d.x=='on');
    else if(d.h)homeTap(d);
    else if(d.g)say('H'+d.g);
    else if(d.o=='theme'){$('thm').style.display='block';say('H')}
    else if(d.o=='untheme')$('thm').style.display='none';
    else if(d.o)say('O'+d.o);
    else if(d.r||d.t)modeTap(d);
    else if(d.b){if(ed)open_(d.b);else say('B'+d.b)}
    else if(d.e){$('el').innerHTML='<h2>목록을 불러오는 중...</h2>';V('edit');edit(true);say('E')}
    else if(d.y){t.classList.toggle('y');say('Y'+d.y)}
    else if(d.m)edit(d.m=='edit');
    else if(d.s){ui.scale=Math.max(.7,Math.min(1.8,Math.round((ui.scale+.1*d.s)*10)/10));lay();op({act:'scale',v:ui.scale})}
    else sheetTap(d,t);
    return true}

  // ---- launchpad: tiles on a grid; s = 1x1, w = 2x1, l = 2x2 ----
  var gs=[],ui={scale:1},ed=false,img={},cu=null;
  function edit(b){ed=b;$('pad').classList[b?'add':'remove']('editing')}
  window.P=function(g,u){gs=g;ui=u;ui.scale=ui.scale||1;if(mode=='pad')lay()};
  window.J=function(k,u){img[k]=u;var l=D.querySelectorAll('[data-i]');for(var i=0;i<l.length;i++)if(l[i].getAttribute('data-i')!=k)continue;else if(l[i].tagName=='IMG')l[i].src=u;else l[i].style.backgroundImage='url('+u+')'};
  // three ways to place picture and name; app buttons without a colour get class "a"
  function tile(b,w,h,at,pos,lead){
    var sz=b.size||'s',S=ui.scale,R=Math.sqrt(S),big=sz=='l',wide=sz=='w',i=b.ic||{},full=i.k=='img',pic=i.k=='app'||i.k=='pic',app=b.type=='app'&&!b.color&&!full,name=b.name?esc(b.name):'',L=TM.tile,
      col=b.color||(app?'':lead&&!TM.tints?TM.c.accent+'/'+TM.c.onaccent:TM.tints&&b.tint!==''?'p'+b.tint:L=='center'?'':TM.c.tile),ink=paint(col);
    function px(s,v){return s+':'+Math.round(v)+'px;'}
    var f,z,m,y,o='<div class="b'+(app?' a':'')+(big?' l':wide?' w':'')+(ink?' ink':'')+'" data-b="'+at+'" style="'+px('left',pos[0])+px('top',pos[1])+px('width',w)+px('height',h)+ink+'">';
    function face(z,t){return i.k=='svg'?svg(i.v,Math.round(z)):i.k=='emoji'?'<div style="'+px('font-size',z*.9)+px('line-height',z)+'">'+esc(i.v)+'</div>':i.k=='text'?'<div class="d" style="'+px('font-size',z*t)+px('line-height',z)+'white-space:nowrap">'+esc(i.v)+'</div>':'<img data-i="'+esc(i.v)+'" style="'+px('width',z)+px('height',z)+'"'+(img[i.v]?' src="'+img[i.v]+'"':'')+'>'}
    function put(cs,z,t,ns){return o+'<div class="c" style="'+cs+'">'+face(z,t)+'</div>'+(name?'<em style="'+ns+'">'+name+'</em>':'')+'</div>'}
    if(full)return o+'<div class="full" data-i="'+esc(i.v)+'"'+(img[i.v]?' style="background-image:url('+img[i.v]+')"':'')+'></div>'+(name?'<div class="sh"></div><em style="top:auto;'+px('bottom',10*S)+px('font-size',(big?20:wide?17:14)*R)+'color:#fff">'+name+'</em>':'')+'</div>';
    if(L=='icon'){f=(big?20:wide?17:14)*R;z=(big?92:wide?46:44)*(pic?1.16:1)*S;
      if(wide)return put(px('left',20*S)+'right:auto;'+px('top',(h-z)/2),z,.6,px('left',34*S+z)+px('top',h/2-f*.65)+px('font-size',f)+'font-weight:600');
      y=(h-z-(name?f*1.8:0))/2;return put(px('top',y),z,.6,px('top',y+z+f*.4)+px('font-size',f))}
    if(L=='corner'){f=(big?25:wide?19:15)*R;m=(big?20:14)*R;
      if(app){z=(big?150:58)*S;f=14*R;y=(h-z-(name?f*1.7:0))/2;return put(px('top',y),z,1,px('top',y+z+f*.4)+px('font-size',f))}
      z=(i.k=='svg'?(big?46:27):big?84:38)*S;return put(px('left',m)+px('top',m),z,.8,px('left',m)+'right:6px;'+px('bottom',m*.8)+px('font-size',f))}
    f=(big?29:wide?18:13)*R;z=(big?(pic?110:64):wide?(pic?50:32):pic?52:30)*S;
    if(big)return put('',z,.82,px('font-size',f)+'font-weight:300');
    if(wide)return put(px('left',22*S)+px('top',(h-z)/2),z,.82,px('left',38*S+z)+px('top',h/2-f*.65)+px('font-size',f));
    m=(pic?7:11)*S;y=(h-z-(name?m+f*1.3:0))/2;return put(px('top',y),z,.82,px('top',y+z+m)+px('font-size',f))}
  // now playing: fills the free end of the first group, or gets its own row
  var mus=null,art='';
  function music(l,t,w,h){return '<div class="b mu" id="mu" style="left:'+l+'px;top:'+t+'px;width:'+w+'px;height:'+h+'px"><div class="a" id="ma"></div><div class="t"><b id="mt"></b><span id="ms2"></span></div><div class="k" data-r="prev">'+svg('prev')+'</div><div class="k" data-r="playpause">'+svg('play')+'</div><div class="k" data-r="next">'+svg('next')+'</div></div>'}
  function musicFill(){if(!$('mu'))return;$('mt').textContent=mus?mus.title||'제목 없음':'재생 중인 곡 없음';$('ms2').textContent=mus?(mus.play?mus.artist:'일시정지'):'';$('ma').style.backgroundImage=art?'url('+art+')':'none';$('ma').innerHTML=art?'':svg('music',24)}
  function lay(){var U=Math.round(106*ui.scale),gap=TM.gap,W0=innerWidth-2*TM.side,n=Math.max(2,Math.floor((W0+gap)/(U+gap))),u=Math.floor((W0+gap)/n)-gap,top=$('pad').scrollTop,h=U;
    $('pg').innerHTML=gs.map(function(g,gi){var m=[],bot=0,o='',y0=0;
      g.items.forEach(function(b,i){if(g.app&&!i&&(b.size||'s')=='s'&&TM.lead!='s'){var bb={};for(var bk in b)bb[bk]=b[bk];bb.size=TM.lead;b=bb}var cw=b.size=='w'||b.size=='l'?2:1,chh=b.size=='l'?2:1,x,y,done=false;if(b.line)y0=bot; // this button and the ones after it stay below what came before
        for(y=y0;!done;y++)for(x=0;x+cw<=n;x++){var ok=true;for(var p=0;p<cw;p++)for(var q=0;q<chh;q++)if(m[(y+q)*n+x+p])ok=false;if(ok){for(p=0;p<cw;p++)for(q=0;q<chh;q++)m[(y+q)*n+x+p]=1;bot=Math.max(bot,y+chh);o+=tile(b,cw*u+(cw-1)*gap,chh*h+(chh-1)*gap,g.g+','+i,[x*(u+gap),y*(h+gap)],g.app&&!i);done=true;break}}});
      if(!gi&&TM.music){var fr=0,la=bot-1;while(bot&&fr<n&&!m[la*n+n-1-fr])fr++;if(fr<3||bot<1){la=bot;fr=n<8?n:5;bot++;o+=music(0,la*(h+gap),fr*u+(fr-1)*gap,h)}else o+=music((n-fr)*(u+gap),la*(h+gap),fr*u+(fr-1)*gap,h)}
      return '<h2'+(g.app?' class="ap"':'')+'>'+esc(g.title)+'</h2><div class="g" style="height:'+Math.max(0,bot*(h+gap)-gap)+'px">'+o+'</div>'}).join('');$('pad').scrollTop=top;musicFill()}
  window.L=function(l){$('el').innerHTML=l.map(function(a,i){return '<div class="r'+(a[1]?' y':'')+'" data-y="'+i+'">'+esc(a[0])+'</div>'}).join('')};

HOME_JS
  // ---- edit sheet ----
  function op(o){say('U'+JSON.stringify(o))}
  function patch(p){for(var k in p)cu.it[k]=p[k];op({act:'set',g:cu.g,i:cu.i,patch:p})}
  function grp(n){return gs.filter(function(g){return g.g==n})[0]}
  function open_(at){var a=at.split(',');cu={g:+a[0],i:+a[1],it:grp(a[0]).items[a[1]],del:false};draw()}
  function draw(){var t=cu.it,sz=t.size||'s',cur=t.ic&&t.ic.k=='svg'?t.ic.v:'';
    $('sheet').innerHTML='<input class="x" id="nm" maxlength="30" value="'+esc(t.name)+'" placeholder="이름 (비워도 됩니다)">'+
      '<div class="l">크기</div><div class="row">'+[['s','작게'],['w','넓게'],['l','크게']].map(function(z){return '<div class="q'+(sz==z[0]?' y':'')+'" data-z="'+z[0]+'">'+z[1]+'</div>'}).join('')+'</div>'+
      '<div class="l">그림</div><div class="row"><div class="q">사진 고르기<input type="file" accept="image/*" id="ph"></div><input class="x" id="em" maxlength="8" placeholder="이모지 입력" style="text-align:center;height:46px"><div class="q" data-w="reset">기본 그림</div></div>'+
      '<div id="gl" style="margin-top:12px">'+Object.keys(IC).filter(function(n){return !/^(sun|moon|cloud|cloudsun|fog|rain|snow|todo|done|share)$/.test(n)}).map(function(n){return '<div data-n="'+n+'"'+(n==cur?' class="y"':'')+'>'+svg(n,22)+'</div>'}).join('')+'</div>'+
      '<div class="l">색</div><div class="row" id="sw">'+TM.pal.map(function(c,i){c='p'+i;return '<div data-k="'+c+'" style="'+paint(c)+'"'+(t.color==c?' class="y"':'')+'></div>'}).join('')+'</div>'+
      '<div class="row" style="margin-top:22px"><div class="q" data-w="-1">앞으로</div><div class="q" data-w="1">뒤로</div><div class="q red" data-w="del">'+(cu.del?'한 번 더 누르면 삭제':'삭제')+'</div><div class="q y" data-w="close">완료</div></div>';
    $('dim').style.display='block';
    $('nm').onchange=function(){patch({name:this.value})};$('em').onchange=function(){if(this.value)patch({icon:'emoji:'+this.value})};$('ph').onchange=photo}
  function sheetTap(d,t){
    if(d.z)patch({size:d.z});else if(d.n)patch({icon:'svg:'+d.n});else if(d.k)patch({color:d.k==cu.it.color?'':d.k});
    else if(d.w=='reset')patch({icon:'',color:cu.it.type=='app'?'':cu.it.color});
    else if(d.w=='close'){$('dim').style.display='none';scrollTo(0,0);return}
    else if(d.w=='del'){if(!cu.del){cu.del=true}else{op({act:'del',g:cu.g,i:cu.i});$('dim').style.display='none';return}}
    else if(d.w){var j=cu.i+ +d.w;if(j>=0&&grp(cu.g)&&j<grp(cu.g).items.length){op({act:'move',g:cu.g,i:cu.i,to:j});cu.i=j}return}
    if(d.n)cu.it.ic={k:'svg',v:d.n};draw()}
  // photo from this iPad: cropped square, shrunk, sent to the PC in pieces
  function photo(){var f=this.files[0];if(!f)return;var u=URL.createObjectURL(f),m=new Image(),me=cu;m.onload=function(){var c=D.createElement('canvas'),n=400,s=Math.min(m.width,m.height);c.width=c.height=n;c.getContext('2d').drawImage(m,(m.width-s)/2,(m.height-s)/2,s,s,0,0,n,n);URL.revokeObjectURL(u);
      var b=c.toDataURL('image/jpeg',.8).split(',')[1],z=20000,k=Math.ceil(b.length/z);for(var i=0;i<k;i++)say('X'+[me.g,me.i,i,k].join(',')+'|'+b.substr(i*z,z));$('dim').style.display='none'};m.src=u}

MODES_JS
  TH(TM);

  // ---- monitor ----
  var c=$('c'),x=c.getContext('2d'),p=$('p'),k=1,ox=0,oy=0,W=0,H=0,q=[],pool=[],hx=0,hy=0,cx=-1,cy=-1;
  function fit(){if(!W)return;var vh=innerHeight-TOP;k=Math.min(innerWidth/W,vh/H);ox=(innerWidth-W*k)/2;oy=(vh-H*k)/2;c.style.width=W*k+'px';c.style.height=H*k+'px';c.style.left=ox+'px';c.style.top=oy+'px'}
  window.I=function(w,h){W=c.width=w;H=c.height=h;q=[];fit()};
  function flush(){while(q.length&&!q[0].left){var f=q.shift();for(var i=0;i<f.t.length;i++){var t=f.t[i];if(t[4].width)x.drawImage(t[4],t[0],t[1],t[2],t[3]);t[4].onload=t[4].onerror=null;pool.push(t[4])}say('F'+f.s)}}
  // the n= part makes every data URL unique: iOS 9 fires no load event for a repeated one
  window.F=function(s,t){var f={s:s,left:t.length,t:t};q.push(f);t.forEach(function(e){var g=pool.pop()||new Image();g.onload=g.onerror=function(){f.left--;flush()};var d=e[4];e[4]=g;g.src='data:image/jpeg;n='+(++n)+';base64,'+d})};
  function cur(){if(cx<0){p.style.display='none';return}p.style.display='block';p.style.webkitTransform='translate3d('+(ox+(cx-hx)*k)+'px,'+(oy+(cy-hy)*k)+'px,0)'}
  window.S=function(b,w,h,a,d){hx=a;hy=d;p.src='data:image/png;base64,'+b;p.style.width=w*k+'px';p.style.height=h*k+'px';cur()};
  window.C=function(a,b){cx=a;cy=b;cur()};
  var ids={},free=[0,1,2,3,4,5,6,7,8,9];
  function T(ev){if(mode!='monitor')return;ev.preventDefault();var o=[],l=ev.changedTouches,e=ev.type;
    for(var i=0;i<l.length;i++){var t=l[i],d=t.identifier;
      if(t.target==$('mb')){if(e=='touchend')say('Omenu');continue}
      if(e=='touchstart'){if(!free.length)continue;ids[d]=free.shift()}
      if(ids[d]===undefined)continue;
      if(e=='touchstart'||e=='touchmove')o.push((e=='touchstart'?'D,':'M,')+ids[d]+','+((t.clientX-ox)/(W*k)).toFixed(5)+','+((t.clientY-TOP-oy)/(H*k)).toFixed(5));
      else{o.push((e=='touchend'?'U,':'X,')+ids[d]);free.push(ids[d]);delete ids[d]}}
    if(o.length)say('T'+o.join(';'))}
  var TE=['touchstart','touchmove','touchend','touchcancel'];EO=false;
  // iOS 11+ ignores preventDefault unless the listener says it is not passive
  try{window.addEventListener('test',null,Object.defineProperty({},'passive',{get:function(){EO={passive:false}}}))}catch(e){}
  TE.forEach(function(e){D.addEventListener(e,A,EO);D.addEventListener(e,pad_,EO);D.addEventListener(e,T,EO)});
  var z;function size(){say('Z'+innerWidth+','+(innerHeight-TOP))}
  function R(){fit();tfit();if(mode=='pad')lay();clearTimeout(z);z=setTimeout(function(){if(mode=='monitor')size()},400)}
  window.addEventListener('resize',R);

  // ---- keep the iPad awake in monitor/launchpad mode ----
  // iOS < 10 restarts its idle timer whenever a page load begins; the load is cancelled at once, so nothing changes.
  var OLD=/ OS [3-9]_/.test(navigator.userAgent);
  var aw=setInterval(function(){if(!OLD)return;if(mode&&mode!='menu'&&mode!='ipad'){window.__aw=(window.__aw||0)+1;
    // Wi-Fi: an address on the PC that never answers. A refused or answered one can replace this page, and only USB could bring it back
    if(Date.now()-PL.last>2000||Date.now()-kAt<60000||Date.now()-tAt<25000)return; // stop() below would also cut off the timer page while it loads
    location.href=PL.on?PL.ws.url.replace('ws:','http:').replace(/ws$/,'awake'):'http://127.0.0.1:9/padlink-awake';setTimeout(function(){window.stop()},0)}},15000);
  window.__off=function(){B.appendChild($('cnb'));window.removeEventListener('message',gotLoc,false);unframe();clearInterval(aw);clearInterval(lt);if(window.__lost===linkState)window.__lost=null;clearInterval(ck);window.removeEventListener('resize',R);clearInterval(kt);calm();TE.forEach(function(e){D.removeEventListener(e,A,EO);D.removeEventListener(e,pad_,EO);D.removeEventListener(e,T,EO)})};
})();void 0
