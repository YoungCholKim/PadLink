// Link to the Mac, shared by the start page and the main page (ES5). USB talks through Web Inspector and needs nothing here;
// when USB is silent for 5 s this connects over Wi-Fi: N nonce -> A proof -> Y, then E id|code (run) / R id|result, ~... (page -> Mac), X reason.
(function(L){
  var V=2,P=window.PL;
  if(P&&P.v==V){if(L.k){P.u=L.u;P.k=L.k}return}
  if(P&&P.kill)P.kill();
  P=window.PL={v:V,u:L.u,k:L.k,ws:null,on:false,up:false,last:0,stop:false,n:0,h:[]};
  // what happened while the Mac could not see this page; the Mac logs it at the next connection
  function ev(s){P.h.push(new Date().toTimeString().slice(0,8)+' '+s);if(P.h.length>12)P.h.shift()}
  function sha(s){var K=[],H=[],i,j,n=2,p,w=[],m=unescape(encodeURIComponent(s)),l=m.length*8;function f(x){return (x-Math.floor(x))*4294967296|0}
    while(K.length<64){p=true;for(i=2;i*i<=n;i++)if(n%i==0){p=false;break}if(p){if(K.length<8)H.push(f(Math.pow(n,1/2)));K.push(f(Math.pow(n,1/3)))}n++}
    m+='\x80';while(m.length%64!=56)m+='\0';for(i=0;i<m.length;i++)w[i>>2]=(w[i>>2]||0)|m.charCodeAt(i)<<(24-i%4*8);w.push(0,l);
    function r(x,n){return x>>>n|x<<(32-n)}
    for(j=0;j<w.length;j+=16){var W=w.slice(j,j+16),a=H.slice(0);for(i=0;i<64;i++){if(i>15){var x=W[i-15],y=W[i-2];W[i]=(W[i-16]+(r(x,7)^r(x,18)^x>>>3)+W[i-7]+(r(y,17)^r(y,19)^y>>>10))|0}
        var t=(a[7]+(r(a[4],6)^r(a[4],11)^r(a[4],25))+(a[4]&a[5]^~a[4]&a[6])+K[i]+W[i])|0,u=((r(a[0],2)^r(a[0],13)^r(a[0],22))+(a[0]&a[1]^a[0]&a[2]^a[1]&a[2]))|0;a=[(t+u)|0,a[0],a[1],a[2],(a[3]+t)|0,a[4],a[5],a[6]]}
      for(i=0;i<8;i++)H[i]=(H[i]+a[i])|0}
    return H.map(function(h){return ('0000000'+(h>>>0).toString(16)).slice(-8)}).join('')}
  P.sha=sha;
  function note(s){if(window.__note)__note(s)}
  P.beat=function(){P.last=Date.now();if(!P.up){P.up=true;if(window.__lost)__lost(false)}};
  P.send=function(s){if(!P.on)return false;P.ws.send(s);return true};
  P.usb=function(){P.stop=false;if(P.ws){var w=P.ws;P.ws=null;P.on=false;w.close()}P.beat()};
  P.open=function(){if(P.ws||!P.k||!P.u.length)return;var w;try{w=new WebSocket(P.u[P.n++%P.u.length])}catch(e){ev('new '+e);return}P.ws=w;
    var t=setTimeout(function(){w.close();if(P.ws==w)P.ws=null},4000);
    w.onmessage=function(e){if(P.ws!=w)return;var c=e.data.charAt(0),b=e.data.slice(1);
      if(c=='N')w.send('A'+sha(P.k+b));
      else if(c=='Y'){clearTimeout(t);P.on=true;P.last=Date.now();ev('open')}
      else if(c=='X'){var q=b.split('|');ev('X '+q[0]);note(q[1]);if(q[0]!='busy'){P.stop=true;if(q[0]=='key'&&window.__key)__key()}}
      else if(c=='E'){var i=b.indexOf('|'),r,x='0';P.beat();try{r=(0,eval)(b.slice(i+1))}catch(z){x='1';r=String(z)}
        if(P.ws==w&&w.readyState==1)w.send('R'+b.slice(0,i)+'|'+x+JSON.stringify(/^(string|number|boolean)$/.test(typeof r)?r:null))}};
    w.onclose=function(e){clearTimeout(t);if(P.ws==w){if(P.on)ev('closed '+e.code);P.ws=null;P.on=false;P.last=Math.min(P.last,Date.now()-3500)}}};
  var at=Date.now(),ck=setInterval(function(){var n=Date.now();if(n-at>3500){P.last=n;ev('slept '+Math.round((n-at)/1000)+'s')}at=n; // timers slept: give the Mac a moment
    if(n-P.last<5000)return;
    if(P.up){P.up=false;ev('lost');if(P.ws){var w=P.ws;P.ws=null;P.on=false;w.close()}if(window.__lost)__lost(true)}
    if(!P.stop)P.open()},1000);
  // another device took over: touching this screen takes it back
  function tap(){if(P.stop&&P.k){P.stop=false;P.last=0;note('연결하는 중')}}
  document.addEventListener('touchstart',tap,false);
  P.kill=function(){clearInterval(ck);document.removeEventListener('touchstart',tap,false);if(P.ws)P.ws.close()};
})(LINKINFO);
