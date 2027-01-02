// PadLink PC tool (launchpad, macros, touchpad, PC status, presentation).
//   PadTool.exe apps <out.json>   list every Start-menu app
//   PadTool.exe serve [watch]     one command per line on stdin, one "=result" line per command (none for M and W)
//     K ctrl+shift+s  keys      T <base64 utf8>  type text      A <AppID>  open app      U <url>      R <path>\t<args>
//     B <n>\t<base64 utf8>  n backspaces, then type text (live typing from the iPad keyboard)
//     P left|right|top|bottom|full|center  place the window opened by the last A/U/R    I <AppID>  icon as base64 PNG
//     M dx,dy  move pointer     W dx,dy  scroll     C l|r|m|ld|lu  mouse button         S  PC status as JSON
//     O  PowerPoint state as JSON     E <slide>  slide picture (base64 JPEG)     X next|prev|start|here|end|black
//   with "watch", "!<exe>" is printed whenever another program comes to the front
using System;using System.Collections.Generic;using System.Diagnostics;using System.Drawing;using System.Drawing.Imaging;using System.Globalization;using System.IO;using System.Net.NetworkInformation;using System.Runtime.CompilerServices;using System.Runtime.InteropServices;using System.Text;using System.Threading;
static unsafe class PadTool{
  static StreamWriter so;static readonly object ol=new object();
  static void Out(string s){lock(ol)so.WriteLine(s);}
  static string Q(string s){var b=new StringBuilder("\"");foreach(char c in s??""){if(c=='"'||c=='\\')b.Append('\\').Append(c);else if(c=='\n'||c=='\r'||c==11)b.Append("\\n");else if(c<32)b.Append(' ');else b.Append(c);}return b.Append('"').ToString();}

  // ---- apps and icons ----
  [StructLayout(LayoutKind.Sequential)] struct SIZE{public int cx,cy;}
  [ComImport,Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IImg{[PreserveSig]int GetImage(SIZE s,int f,out IntPtr h);}
  [DllImport("shell32",CharSet=CharSet.Unicode)] static extern int SHCreateItemFromParsingName(string n,IntPtr b,ref Guid g,[MarshalAs(UnmanagedType.Interface)]out IImg o);
  [StructLayout(LayoutKind.Sequential)] struct DIB{public int type,w,h,wb;public short planes,bpp;public IntPtr bits;public int biSize,biW,biH;public short biP,biB;public int comp,img,x,y,used,imp,m0,m1,m2;public IntPtr sec;public int off;}
  [DllImport("gdi32")] static extern int GetObject(IntPtr h,int c,out DIB d);
  [DllImport("gdi32")] static extern bool DeleteObject(IntPtr h);
  static string Icon(string id){
    Guid g=new Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b");IImg f;if(SHCreateItemFromParsingName("shell:AppsFolder\\"+id,IntPtr.Zero,ref g,out f)<0)return "";
    SIZE s;s.cx=s.cy=96;IntPtr h;if(f.GetImage(s,4,out h)<0)return "";DIB d;
    try{if(GetObject(h,Marshal.SizeOf(typeof(DIB)),out d)==0||d.bpp!=32||d.bits==IntPtr.Zero)return "";
      using(var v=new Bitmap(d.w,d.h,d.w*4,PixelFormat.Format32bppPArgb,d.bits))using(var b=new Bitmap(d.w,d.h,PixelFormat.Format32bppArgb)){using(var gr=Graphics.FromImage(b))gr.DrawImageUnscaled(v,0,0);if(d.biH>0)b.RotateFlip(RotateFlipType.RotateNoneFlipY);
        using(var m=new MemoryStream()){b.Save(m,ImageFormat.Png);return Convert.ToBase64String(m.ToArray());}}}
    finally{DeleteObject(h);}
  }
  static void Apps(string file){
    dynamic sh=Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));var o=new List<string>();
    foreach(dynamic i in sh.NameSpace("shell:AppsFolder").Items()){string n=i.Name,p=i.Path;o.Add("{\"name\":"+Q(n)+",\"id\":"+Q(p)+"}");}
    File.WriteAllText(file,"[\n"+string.Join(",\n",o)+"\n]",new UTF8Encoding(false));
  }

  // ---- keyboard and mouse ----
  [StructLayout(LayoutKind.Sequential)] struct INPUT{public int type;int pad;public ushort vk,scan;public uint flags,time;public IntPtr extra;long pad2;}
  [StructLayout(LayoutKind.Sequential)] struct MINPUT{public int type;int pad;public int dx,dy,data;public uint flags,time;public IntPtr extra;}
  [DllImport("user32",SetLastError=true)] static extern uint SendInput(uint n,INPUT[] i,int cb);
  [DllImport("user32",SetLastError=true,EntryPoint="SendInput")] static extern uint SendMouse(uint n,MINPUT[] i,int cb);
  [DllImport("user32")] static extern uint MapVirtualKey(uint c,uint t);
  [DllImport("user32")] static extern bool LockWorkStation();
  static readonly Dictionary<string,int> VK=new Dictionary<string,int>{{"ctrl",0x11},{"shift",0x10},{"alt",0x12},{"win",0x5B},{"enter",13},{"esc",27},{"tab",9},{"space",32},{"backspace",8},{"delete",46},{"insert",45},{"home",36},{"end",35},{"pageup",33},{"pagedown",34},{"left",37},{"up",38},{"right",39},{"down",40},{"printscreen",44},{"hangul",0x15},{"hanja",0x19},{"volumeup",0xAF},{"volumedown",0xAE},{"mute",0xAD},{"playpause",0xB3},{"next",0xB0},{"prev",0xB1},{"stop",0xB2},{"plus",0xBB},{"minus",0xBD},{"comma",0xBC},{"period",0xBE},{"slash",0xBF},{"semicolon",0xBA},{"backquote",0xC0},{"nummul",0x6A},{"numadd",0x6B},{"numsub",0x6D},{"numdot",0x6E},{"numdiv",0x6F}};
  static bool Ext(int v){return v>=33&&v<=46||v==0x5B||v==0x6F||v>=0xAD&&v<=0xB3;}
  static string Keys(string s){
    if(s=="lock")return LockWorkStation()?"ok":"lock failed";
    var k=new List<int>();foreach(string t0 in s.ToLowerInvariant().Split('+')){string t=t0.Trim();int v,f;if(VK.TryGetValue(t,out v))k.Add(v);else if(t.Length==1&&(t[0]>='a'&&t[0]<='z'||t[0]>='0'&&t[0]<='9'))k.Add(char.ToUpperInvariant(t[0]));else if(t.Length==4&&t.StartsWith("num")&&t[3]>='0'&&t[3]<='9')k.Add(0x60+t[3]-'0');else if(t.Length>1&&t[0]=='f'&&int.TryParse(t.Substring(1),out f)&&f>=1&&f<=24)k.Add(0x6F+f);else return "unknown key "+t;}
    var a=new INPUT[k.Count*2];for(int i=0;i<k.Count;i++){INPUT d=new INPUT();d.type=1;d.vk=(ushort)k[i];d.scan=(ushort)MapVirtualKey((uint)k[i],0);d.flags=Ext(k[i])?1u:0u;a[i]=d;d.flags|=2;a[a.Length-1-i]=d;}
    return Sent(SendInput((uint)a.Length,a,Marshal.SizeOf(typeof(INPUT)))==a.Length);
  }
  static string Sent(bool ok){return ok?"ok":"blocked by Windows ("+Marshal.GetLastWin32Error()+")";}
  static string TypeText(string b64){
    string t=Encoding.UTF8.GetString(Convert.FromBase64String(b64)).Replace("\r\n","\n");
    for(int i=0;i<t.Length;i++){char c=t[i];
      if(c=='\n'){Keys("enter");Thread.Sleep(8);continue;}if(c=='\t'){Keys("tab");continue;}
      // the two halves of an emoji go together
      int n=char.IsHighSurrogate(c)&&i+1<t.Length?2:1;var a=new INPUT[n*2];for(int j=0;j<n;j++){INPUT d=new INPUT();d.type=1;d.scan=t[i+j];d.flags=4;a[j*2]=d;d.flags=6;a[j*2+1]=d;}i+=n-1;
      if(SendInput((uint)a.Length,a,Marshal.SizeOf(typeof(INPUT)))!=a.Length)return Sent(false);Thread.Sleep(2);}
    return "ok";
  }
  // A Korean syllable grows by replacing it: backspace + new syllable. Excel's auto-complete would swallow that backspace, so a dot first takes the place of its suggestion.
  static string Live(string s){string[] p=s.Split('\t');int n=int.Parse(p[0]);
    if(n>0&&p[1]!=""&&Exe(GetForegroundWindow())=="excel.exe"){TypeText("Lg==");n++;}
    for(int i=0;i<n;i++){string r=Keys("backspace");if(r!="ok")return r;if(n>8)Thread.Sleep(1);}return p[1]==""?"ok":TypeText(p[1]);}
  static string Mouse(uint f,int dx,int dy,int data){MINPUT m=new MINPUT();m.dx=dx;m.dy=dy;m.data=data;m.flags=f;return Sent(SendMouse(1,new[]{m},Marshal.SizeOf(typeof(MINPUT)))==1);}
  static string Button(string b){switch(b){case "l":Mouse(2,0,0,0);return Mouse(4,0,0,0);case "r":Mouse(8,0,0,0);return Mouse(16,0,0,0);case "m":Mouse(32,0,0,0);return Mouse(64,0,0,0);case "ld":return Mouse(2,0,0,0);case "lu":return Mouse(4,0,0,0);}return "?";}

  // ---- touchpad gestures ----
  // the alt+tab list and the all-windows view are the same kind of window; keys meant for them must never reach an app
  static bool Overlay(){IntPtr w=GetForegroundWindow();int cl;if(!IsWindowVisible(w)||DwmInt(w,14,out cl,4)==0&&cl!=0)return false;string c=Class(w);return c=="XamlExplorerHostIslandWindow"||c=="MultitaskingViewFrame"||c=="ForegroundStaging";}
  static bool WaitOverlay(int ms){for(int t=0;t<ms;t+=20){if(Overlay())return true;Thread.Sleep(20);}return Overlay();}
  // the list can miss a key while it is still opening: press again until it is gone
  static string Leave(string key){string r="ok";for(int i=0;i<4&&Overlay()&&r=="ok";i++){r=Keys(key);for(int t=0;t<350&&Overlay();t+=20)Thread.Sleep(20);}return r;}
  static int Desktops(){using(var k=Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Explorer\VirtualDesktops")){var b=k==null?null:k.GetValue("VirtualDesktopIDs") as byte[];return b==null?1:b.Length/16;}}
  static bool shown,picking;static IntPtr was; // we showed the desktop; the alt+tab list is ours; the window before it
  static string Zoom(int n){INPUT d=new INPUT();d.type=1;d.vk=0x11;d.scan=(ushort)MapVirtualKey(0x11,0);SendInput(1,new[]{d},Marshal.SizeOf(typeof(INPUT)));try{return Mouse(0x800,0,0,n);}finally{d.flags=2;SendInput(1,new[]{d},Marshal.SizeOf(typeof(INPUT)));}}
  static string Gesture(string s){string r;switch(s){
    case "zoomin":return Zoom(120);case "zoomout":return Zoom(-120);
    case "app":case "appback":was=GetForegroundWindow();r=Keys(s=="app"?"ctrl+alt+tab":"ctrl+alt+shift+tab");picking=r=="ok"&&WaitOverlay(900);if(picking)Thread.Sleep(60);return r;
    case "appnext":case "appprev":return picking&&Overlay()?Keys(s=="appnext"?"right":"left"):"ok";
    case "appok":case "appno":r=picking?Leave(s=="appok"?"enter":"esc"):"ok";if(picking&&s=="appno")SetForegroundWindow(was);picking=false;return r;
    case "up":{if(Overlay())return "ok";string c=Class(GetForegroundWindow());if(shown&&(c=="WorkerW"||c=="Progman")){shown=false;return Keys("win+d");}shown=false;return Keys("win+tab");}
    case "down":{if(Overlay())return Leave("esc");string c=Class(GetForegroundWindow());if(c=="WorkerW"||c=="Progman")return "ok";shown=true;return Keys("win+d");}
    case "desknext":case "deskprev":if(Desktops()<2)return "one";return Keys(s=="desknext"?"ctrl+win+right":"ctrl+win+left");
    case "start":return Keys("win");case "notify":return Keys("win+n");}return "unknown";}

  // ---- windows ----
  [StructLayout(LayoutKind.Sequential)] struct RECT{public int L,T,R,B;}
  [StructLayout(LayoutKind.Sequential)] struct MONINFO{public int cb;public RECT mon,work;public int fl;}
  delegate bool EWP(IntPtr w,IntPtr l);
  [DllImport("user32")] static extern bool EnumWindows(EWP p,IntPtr l);
  [DllImport("user32")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr w);
  [DllImport("user32")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32")] static extern bool IsZoomed(IntPtr w);
  [DllImport("user32")] static extern bool IsIconic(IntPtr w);
  [DllImport("user32")] static extern IntPtr GetWindow(IntPtr w,uint c);
  [DllImport("user32")] static extern int GetWindowLong(IntPtr w,int i);
  [DllImport("user32")] static extern bool ShowWindowAsync(IntPtr w,int c);
  [DllImport("user32")] static extern bool GetWindowRect(IntPtr w,out RECT r);
  [DllImport("user32")] static extern bool SetWindowPos(IntPtr w,IntPtr a,int x,int y,int cx,int cy,uint f);
  [DllImport("user32",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr w,StringBuilder s,int n);
  [DllImport("user32")] static extern IntPtr MonitorFromPoint(long p,uint f);
  [DllImport("user32")] static extern bool GetMonitorInfo(IntPtr h,ref MONINFO m);
  [DllImport("dwmapi")] static extern int DwmGetWindowAttribute(IntPtr w,int a,out RECT v,int cb);
  [DllImport("dwmapi",EntryPoint="DwmGetWindowAttribute")] static extern int DwmInt(IntPtr w,int a,out int v,int cb);
  [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr w,out uint pid);
  [DllImport("kernel32")] static extern IntPtr OpenProcess(uint a,bool i,uint pid);
  [DllImport("kernel32")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32",CharSet=CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h,int f,StringBuilder s,ref int n);
  [DllImport("user32")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  static string Class(IntPtr w){var s=new StringBuilder(100);GetClassName(w,s,100);return s.ToString();}
  static bool AppWindow(IntPtr w){int cl;RECT r;if(!IsWindowVisible(w)||GetWindow(w,4)!=IntPtr.Zero)return false;int st=GetWindowLong(w,-16),ex=GetWindowLong(w,-20);
    if((ex&0x80)!=0||(st&0xC00000)!=0xC00000&&(ex&0x40000)==0&&(st&0x40000)==0)return false;if(DwmInt(w,14,out cl,4)==0&&cl!=0)return false;string c=Class(w);
    if(c.StartsWith("Shell_")||c=="Progman"||c=="WorkerW"||c=="Windows.UI.Core.CoreWindow"||c.StartsWith("XamlExplorerHost"))return false;return IsIconic(w)||GetWindowRect(w,out r)&&r.R-r.L>=120&&r.B-r.T>=80;}
  static HashSet<IntPtr> before=new HashSet<IntPtr>();static IntPtr beforeFg;
  static void Remember(){before.Clear();EnumWindows(delegate(IntPtr w,IntPtr l){if(AppWindow(w))before.Add(w);return true;},IntPtr.Zero);beforeFg=GetForegroundWindow();}
  [DllImport("user32")] static extern bool IsWindow(IntPtr w);
  // a splash screen or console that closes right away does not count: place the window that follows it
  static string Place(string pos){var sw=Stopwatch.StartNew();while(true){IntPtr w;string r=PlaceNext(pos,sw,out w);if(r!="ok")return r;for(int i=0;i<12&&IsWindow(w)&&IsWindowVisible(w);i++)Thread.Sleep(100);if(IsWindow(w)&&IsWindowVisible(w)||sw.ElapsedMilliseconds>10000)return r;}}
  static string PlaceNext(string pos,Stopwatch sw,out IntPtr found){
    IntPtr w=found=IntPtr.Zero;
    while(w==IntPtr.Zero&&sw.ElapsedMilliseconds<10000){Thread.Sleep(100);IntPtr fresh=IntPtr.Zero;EnumWindows(delegate(IntPtr h,IntPtr l){if(!before.Contains(h)&&AppWindow(h)){fresh=h;return false;}return true;},IntPtr.Zero);
      IntPtr fg=GetForegroundWindow();if(fresh!=IntPtr.Zero)w=fresh;else if(sw.ElapsedMilliseconds>1200&&fg!=beforeFg&&AppWindow(fg))w=fg;else if(sw.ElapsedMilliseconds>4000&&AppWindow(fg))w=fg;}
    if(w==IntPtr.Zero)return "no window";found=w;
    Thread.Sleep(250);if(IsZoomed(w)||IsIconic(w)){ShowWindowAsync(w,9);Thread.Sleep(250);}
    if(pos=="full"){before.Add(w);ShowWindowAsync(w,3);return "ok";}
    MONINFO mi=new MONINFO();mi.cb=Marshal.SizeOf(mi);GetMonitorInfo(MonitorFromPoint(0,1),ref mi);RECT a=mi.work;int W=a.R-a.L,H=a.B-a.T,x=a.L,y=a.T,cw=W,ch=H;
    switch(pos){case "left":cw=W/2;break;case "right":cw=W/2;x+=W-cw;break;case "top":ch=H/2;break;case "bottom":ch=H/2;y+=H-ch;break;default:cw=W*2/3;ch=H*4/5;x+=(W-cw)/2;y+=(H-ch)/2;break;}
    for(int i=0;i<2;i++){RECT o,f;GetWindowRect(w,out o);int l=0,t=0,rr=0,bb=0;if(DwmGetWindowAttribute(w,9,out f,16)==0){l=f.L-o.L;t=f.T-o.T;rr=o.R-f.R;bb=o.B-f.B;} // invisible resize borders
      SetWindowPos(w,IntPtr.Zero,x-l,y-t,cw+l+rr,ch+t+bb,0x4014);Thread.Sleep(200);}
    before.Add(w);return "ok";
  }
  static string Exe(IntPtr w){uint pid;GetWindowThreadProcessId(w,out pid);IntPtr h=OpenProcess(0x1000,false,pid);if(h==IntPtr.Zero)return "";try{var s=new StringBuilder(600);int n=600;return QueryFullProcessImageName(h,0,s,ref n)?Path.GetFileName(s.ToString()).ToLowerInvariant():"";}finally{CloseHandle(h);}}
  static void Watch(){string last="";while(true){try{IntPtr w=GetForegroundWindow();string c=w==IntPtr.Zero?"":Class(w),e=w==IntPtr.Zero?"":Exe(w);
      // the taskbar, desktop and Start menu are not "another program"
      if(e!=""&&e!=last&&!(e=="explorer.exe"&&c!="CabinetWClass")&&!e.StartsWith("startmenu")&&!e.StartsWith("search")&&!e.StartsWith("shellexperience")&&!e.StartsWith("shellhost")){last=e;Out("!"+e);}}catch{}Thread.Sleep(250);}}

  // ---- PC status ----
  [DllImport("kernel32")] static extern bool GetSystemTimes(out long idle,out long kern,out long user);
  [StructLayout(LayoutKind.Sequential)] struct MEM{public int len,load;public ulong tp,ap,tpf,apf,tv,av,ae;}
  [DllImport("kernel32")] static extern bool GlobalMemoryStatusEx(ref MEM m);
  [StructLayout(LayoutKind.Sequential)] struct PWR{public byte ac,flag,pct,sys;public int life,full;}
  [DllImport("kernel32")] static extern bool GetSystemPowerStatus(out PWR p);
  static long pi,pt,prx,ptx;static readonly Stopwatch clk=Stopwatch.StartNew();static double pn;static string artKey="",art="";
  static string Status(){
    long i,k,u;GetSystemTimes(out i,out k,out u);long tot=k+u;int cpu=pt==0||tot==pt?0:(int)(100-100.0*(i-pi)/(tot-pt));pi=i;pt=tot;
    MEM m=new MEM();m.len=Marshal.SizeOf(m);GlobalMemoryStatusEx(ref m);PWR p;GetSystemPowerStatus(out p);
    long rx=0,tx=0;foreach(var n in NetworkInterface.GetAllNetworkInterfaces())if(n.OperationalStatus==OperationalStatus.Up&&(n.NetworkInterfaceType==NetworkInterfaceType.Wireless80211||n.NetworkInterfaceType==NetworkInterfaceType.Ethernet)&&n.Description.IndexOf("Virtual",StringComparison.OrdinalIgnoreCase)<0){var s=n.GetIPv4Statistics();rx+=s.BytesReceived;tx+=s.BytesSent;}
    double now=clk.Elapsed.TotalSeconds,dt=Math.Max(.1,now-pn);long dr=pn==0||rx<prx?0:(long)((rx-prx)/dt),ds=pn==0||tx<ptx?0:(long)((tx-ptx)/dt);prx=rx;ptx=tx;pn=now;
    var c=new DriveInfo("C");string media="null";try{media=Media();}catch(Exception){}
    return "{\"cpu\":"+Math.Max(0,Math.Min(100,cpu))+",\"mem\":"+m.load+",\"memGB\":"+(m.tp/1073741824.0).ToString("0",CultureInfo.InvariantCulture)+",\"bat\":"+(p.pct>100?-1:p.pct)+",\"ac\":"+(p.ac==1?1:0)+",\"life\":"+p.life+",\"disk\":"+(int)(100-100.0*c.TotalFreeSpace/c.TotalSize)+",\"free\":"+c.TotalFreeSpace/1073741824+",\"rx\":"+dr+",\"tx\":"+ds+",\"media\":"+media+"}";
  }
  // now playing, from any app that shows in the Windows volume flyout
  // Join, not Sleep: it keeps COM messages flowing, which the album art stream needs
  static T Wait<T>(Windows.Foundation.IAsyncOperation<T> o){for(int i=0;i<150&&o.Status==Windows.Foundation.AsyncStatus.Started;i++)Thread.CurrentThread.Join(10);if(o.Status!=Windows.Foundation.AsyncStatus.Completed)throw new TimeoutException();return o.GetResults();}
  static Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager mgr;
  [MethodImpl(MethodImplOptions.NoInlining)] static string Media(){
    if(mgr==null)mgr=Wait(Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager.RequestAsync());var s=mgr.GetCurrentSession();if(s==null)return "null";
    var p=Wait(s.TryGetMediaPropertiesAsync());bool play=s.GetPlaybackInfo().PlaybackStatus==Windows.Media.Control.GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;string key=p.Title+"|"+p.Artist+"|"+p.AlbumTitle;
    if(key!=artKey||art==""){artKey=key;art="";try{if(p.Thumbnail!=null){var st=Wait(p.Thumbnail.OpenReadAsync());var rd=new Windows.Storage.Streams.DataReader(st);var lo=rd.LoadAsync((uint)Math.Min(st.Size,4000000UL));for(int i=0;i<150&&lo.Status==Windows.Foundation.AsyncStatus.Started;i++)Thread.CurrentThread.Join(10);byte[] b=new byte[rd.UnconsumedBufferLength];rd.ReadBytes(b);using(var im=Image.FromStream(new MemoryStream(b)))art=Jpeg(im,240,240,true);}}catch(Exception){art="";}}
    return "{\"title\":"+Q(p.Title)+",\"artist\":"+Q(p.Artist)+",\"play\":"+(play?1:0)+",\"key\":"+Q(artKey)+",\"art\":\""+art+"\"}";
  }
  static string Jpeg(Image im,int w,int h,bool crop){using(var b=new Bitmap(w,h,PixelFormat.Format24bppRgb)){using(var g=Graphics.FromImage(b)){g.InterpolationMode=System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;float k=crop?Math.Max((float)w/im.Width,(float)h/im.Height):Math.Min((float)w/im.Width,(float)h/im.Height);g.DrawImage(im,(w-im.Width*k)/2,(h-im.Height*k)/2,im.Width*k,im.Height*k);}
      var e=new EncoderParameters(1);e.Param[0]=new EncoderParameter(System.Drawing.Imaging.Encoder.Quality,80L);using(var m=new MemoryStream()){foreach(var c in ImageCodecInfo.GetImageEncoders())if(c.MimeType=="image/jpeg")b.Save(m,c,e);return Convert.ToBase64String(m.ToArray());}}}

  // ---- PowerPoint ----
  static dynamic Ppt(){try{return Marshal.GetActiveObject("PowerPoint.Application");}catch{return null;}}
  static string Notes(dynamic s){try{foreach(dynamic h in s.NotesPage.Shapes)if((int)h.Type==14&&(int)h.PlaceholderFormat.Type==2)return (string)h.TextFrame.TextRange.Text;}catch{}return "";}
  static string Deck(){
    dynamic a=Ppt();if(a==null||(int)a.Presentations.Count==0)return "{\"on\":0}";
    bool show=(int)a.SlideShowWindows.Count>0;dynamic p=show?a.SlideShowWindows[1].Presentation:a.ActivePresentation;int n=1,tot=p.Slides.Count,black=0;
    if(show){dynamic v=a.SlideShowWindows[1].View;int st=v.State;black=st==3?1:0;n=st==5?tot+1:(int)v.CurrentShowPosition;}else try{n=a.ActiveWindow.View.Slide.SlideIndex;}catch{}
    string id="",nid="",notes="";if(n>=1&&n<=tot){dynamic s=p.Slides[n];id=((int)s.SlideID).ToString();notes=Notes(s);}if(n+1<=tot)nid=((int)p.Slides[n+1].SlideID).ToString();
    return "{\"on\":1,\"show\":"+(show?1:0)+",\"black\":"+black+",\"n\":"+n+",\"total\":"+tot+",\"name\":"+Q((string)p.Name)+",\"id\":"+Q(id)+",\"nid\":"+Q(nid)+",\"notes\":"+Q(notes)+"}";
  }
  static string SlidePic(int n){dynamic a=Ppt();if(a==null)return "";dynamic p=(int)a.SlideShowWindows.Count>0?a.SlideShowWindows[1].Presentation:a.ActivePresentation;string f=Path.Combine(Path.GetTempPath(),"padlink-slide-"+Process.GetCurrentProcess().Id+".png");
    p.Slides[n].Export(f,"PNG",960,540);try{using(var im=Image.FromFile(f))return Jpeg(im,im.Width,im.Height,false);}finally{File.Delete(f);}}
  static string Show(string c){
    dynamic a=Ppt();bool on=a!=null&&(int)a.Presentations.Count>0,show=on&&(int)a.SlideShowWindows.Count>0;
    if(!on)return Keys(c=="next"?"pagedown":c=="prev"?"pageup":c=="start"?"f5":c=="here"?"shift+f5":c=="end"?"esc":"b"); // PDF, Hancom, web slides
    if(show){dynamic v=a.SlideShowWindows[1].View;if(c=="next")v.Next();else if(c=="prev")v.Previous();else if(c=="end")v.Exit();else if(c=="black")v.State=(int)v.State==3?1:3;else return "already showing";return "ok";}
    dynamic pr=a.ActivePresentation;if(c=="start"||c=="here"){dynamic s=pr.SlideShowSettings;int at=1;if(c=="here")try{at=a.ActiveWindow.View.Slide.SlideIndex;}catch{}s.Run();if(at>1){Thread.Sleep(400);a.SlideShowWindows[1].View.GotoSlide(at);}return "ok";}
    if(c=="next"||c=="prev"){dynamic v=a.ActiveWindow.View;int i=(int)v.Slide.SlideIndex+(c=="next"?1:-1);if(i>=1&&i<=(int)pr.Slides.Count)v.GotoSlide(i);return "ok";}
    return "no show";
  }
  // PowerPoint refuses calls for a moment while it is busy
  static string Retry(Func<string> f){for(int i=0;;i++)try{return f();}catch(COMException e){if(i>=8||(uint)e.ErrorCode!=0x80010001&&(uint)e.ErrorCode!=0x8001010A&&(uint)e.ErrorCode!=0x800AC472)throw;Thread.Sleep(120);}}

  static void Open(string f,string a){Process.Start(new ProcessStartInfo(f,a){UseShellExecute=true});}
  [STAThread] static int Main(string[] v){
    SetProcessDpiAwarenessContext(new IntPtr(-4));
    if(v.Length==2&&v[0]=="apps"){Apps(v[1]);return 0;}
    var si=new StreamReader(Console.OpenStandardInput(),new UTF8Encoding(false));so=new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false));so.AutoFlush=true;string l;
    if(v.Length>1&&v[1]=="watch"){var t=new Thread(Watch);t.IsBackground=true;t.Start();}
    while((l=si.ReadLine())!=null){if(l.Length<1)continue;string a=l.Length>2?l.Substring(2):"",r="ok";
      try{switch(l[0]){
        case 'M':case 'W':{string[] p=a.Split(',');int x=int.Parse(p[0]),y=int.Parse(p[1]);if(l[0]=='M')Mouse(1,x,y,0);else{if(y!=0)Mouse(0x800,0,0,y);if(x!=0)Mouse(0x1000,0,0,x);}continue;}
        case 'C':r=Button(a);break;case 'K':r=Keys(a);break;case 'T':r=TypeText(a);break;case 'B':r=Live(a);break;case 'G':r=Gesture(a);break;case 'P':r=Place(a);break;case 'I':r=Icon(a);break;case 'S':r=Status();break;
        case 'O':r=Retry(Deck);break;case 'E':r=Retry(()=>SlidePic(int.Parse(a)));break;case 'X':r=Retry(()=>Show(a));break;
        case 'A':Remember();Open("explorer.exe","\"shell:AppsFolder\\"+a+"\"");break;
        case 'U':if(a.StartsWith("https://")||a.StartsWith("http://")){Remember();Open(a,"");}else r="only http/https";break;
        case 'R':{Remember();string[] p=a.Split('\t');Open(Environment.ExpandEnvironmentVariables(p[0]),p.Length>1?p[1]:"");break;}
        default:r="?";break;}}catch(Exception e){r=l[0]=='O'?"{\"on\":0}":l[0]=='E'||l[0]=='I'?"":"error: "+e.Message;}
      // let go of PowerPoint, or it would stay in memory after the user closes it
      if(l[0]=='O'||l[0]=='E'||l[0]=='X'){GC.Collect();GC.WaitForPendingFinalizers();}
      Out("="+r.Replace('\r',' ').Replace('\n',' '));}
    return 0;
  }
}
