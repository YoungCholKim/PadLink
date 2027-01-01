// PadLink helper: captures one monitor (DXGI Desktop Duplication), emits JPEG tiles + cursor, injects touch.
// stdout: [u32 LE length][type byte][payload]   stdin: text lines
using System;using System.Collections.Generic;using System.Diagnostics;using System.Drawing;using System.Drawing.Imaging;
using System.Globalization;using System.IO;using System.Runtime.InteropServices;using System.Text;using System.Threading;using System.Threading.Tasks;

static unsafe class P {
  // ---------- native ----------
  [StructLayout(LayoutKind.Sequential)] public struct RECT{public int L,T,R,B;}
  [StructLayout(LayoutKind.Sequential)] public struct PT{public int X,Y;}
  [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct DISPDEV{public int cb;[MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)]public string Name;[MarshalAs(UnmanagedType.ByValTStr,SizeConst=128)]public string Str;public int Flags;[MarshalAs(UnmanagedType.ByValTStr,SizeConst=128)]public string ID;[MarshalAs(UnmanagedType.ByValTStr,SizeConst=128)]public string Key;}
  [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct DEVMODE{[MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)]public string dn;public short sv,dv,size,extra;public int fields;public int px,py,orient,fixedOut;public short color,duplex,yres,tt,collate;[MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)]public string form;public short logpix;public int bpp,w,h,flags,freq,a,b,c,d,e,f,g,i;}
  [DllImport("user32",CharSet=CharSet.Unicode)] static extern bool EnumDisplayDevices(string d,int i,ref DISPDEV dd,int f);
  [DllImport("user32",CharSet=CharSet.Unicode)] static extern bool EnumDisplaySettings(string d,int m,ref DEVMODE dm);
  [DllImport("user32",CharSet=CharSet.Unicode)] static extern int ChangeDisplaySettingsEx(string d,ref DEVMODE dm,IntPtr h,int fl,IntPtr l);
  [DllImport("user32",CharSet=CharSet.Unicode)] static extern int ChangeDisplaySettingsEx(string d,IntPtr dm,IntPtr h,int fl,IntPtr l);
  [DllImport("user32")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("winmm")] static extern int timeBeginPeriod(int p);
  [DllImport("dxgi")] static extern int CreateDXGIFactory1(ref Guid g,out IntPtr f);
  [DllImport("d3d11")] static extern int D3D11CreateDevice(IntPtr ad,int type,IntPtr sw,uint flags,IntPtr fl,uint nfl,uint sdk,out IntPtr dev,IntPtr got,out IntPtr ctx);
  [StructLayout(LayoutKind.Sequential)] struct FRAMEINFO{public long present,mouse;public uint acc;public int coal,prot;public int px,py,pvis;public uint meta,shape;}
  [StructLayout(LayoutKind.Sequential)] struct TEXDESC{public uint W,H,mips,arr,fmt,sc,sq,usage,bind,cpu,misc;}
  [StructLayout(LayoutKind.Sequential)] struct MAPPED{public IntPtr p;public int row,depth;}
  [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int dEnum(IntPtr t,uint i,out IntPtr o);
  [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int dDesc(IntPtr t,IntPtr d);
  [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int dQI(IntPtr t,ref Guid g,out IntPtr o);
  [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int dDup(IntPtr t,IntPtr dev,out IntPtr o);
  [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int dAcq(IntPtr t,uint ms,out FRAMEINFO fi,out IntPtr res);
  [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int dRects(IntPtr t,uint sz,IntPtr buf,out uint need);
  [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int dRel(IntPtr t);
  [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int dTex(IntPtr t,ref TEXDESC d,IntPtr init,out IntPtr tex);
  [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate void dCopy(IntPtr t,IntPtr dst,IntPtr src);
  [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int dMap(IntPtr t,IntPtr r,uint sub,uint type,uint fl,out MAPPED m);
  [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate void dUnmap(IntPtr t,IntPtr r,uint sub);
  static T V<T>(IntPtr o,int i){return (T)(object)Marshal.GetDelegateForFunctionPointer(Marshal.ReadIntPtr(Marshal.ReadIntPtr(o),i*IntPtr.Size),typeof(T));}
  static void Rel(ref IntPtr p){if(p!=IntPtr.Zero){Marshal.Release(p);p=IntPtr.Zero;}}
  static IntPtr QI(IntPtr o,string g){Guid u=new Guid(g);IntPtr r;int hr=Marshal.QueryInterface(o,ref u,out r);if(hr<0)throw new Exception("QI "+hr.ToString("x"));return r;}

  // ---------- output ----------
  static Stream so;static readonly object ol=new object();
  static void Emit(char t,string s){byte[] b=new byte[5+s.Length];int n=s.Length+1;b[0]=(byte)n;b[1]=(byte)(n>>8);b[2]=(byte)(n>>16);b[3]=(byte)(n>>24);b[4]=(byte)t;Encoding.ASCII.GetBytes(s,0,s.Length,b,5);lock(ol){so.Write(b,0,b.Length);so.Flush();}}
  static void Log(string s){Emit('L',s);}

  // ---------- monitor ----------
  static string dev;static RECT mon;static bool virt;
  static string FindVirtual(){string first=null;DISPDEV d=new DISPDEV();d.cb=Marshal.SizeOf(d);for(int i=0;EnumDisplayDevices(null,i,ref d,0);i++){if(d.Str.IndexOf("Virtual Display Driver",StringComparison.OrdinalIgnoreCase)>=0){if((d.Flags&1)!=0)return d.Name;if(first==null)first=d.Name;}d.cb=Marshal.SizeOf(d);}return first;}
  static string Primary(){DISPDEV d=new DISPDEV();d.cb=Marshal.SizeOf(d);for(int i=0;EnumDisplayDevices(null,i,ref d,0);i++){if((d.Flags&4)!=0)return d.Name;d.cb=Marshal.SizeOf(d);}return null;}
  static bool Cur(string n,out DEVMODE m){m=new DEVMODE();m.size=(short)Marshal.SizeOf(m);return EnumDisplaySettings(n,-1,ref m)&&m.w>0;}
  [DllImport("user32")] static extern int SetDisplayConfig(uint np,byte[] p,uint nm,byte[] m,uint f);
  [DllImport("user32")] static extern int GetDisplayConfigBufferSizes(uint f,out uint np,out uint nm);
  [DllImport("user32")] static extern int QueryDisplayConfig(uint f,ref uint np,[Out]byte[] p,ref uint nm,[Out]byte[] m,IntPtr t);
  [DllImport("user32")] static extern int DisplayConfigGetDeviceInfo([In,Out]byte[] b);
  static bool On(){DISPDEV d=new DISPDEV();d.cb=Marshal.SizeOf(d);for(int i=0;EnumDisplayDevices(null,i,ref d,0);i++){if(d.Name==dev)return (d.Flags&1)!=0;d.cb=Marshal.SizeOf(d);}return false;}
  // a screen size the driver does not offer (newer iPads): the closest shape, then the closest size
  static void Nearest(ref int w,ref int h){DEVMODE m=new DEVMODE();m.size=(short)Marshal.SizeOf(m);int bw=0,bh=0;double best=1e9;
    for(int i=0;EnumDisplaySettings(dev,i,ref m);i++){if(m.w==w&&m.h==h)return;double e=Math.Abs(Math.Log((double)m.w*h/((double)m.h*w)))*4+Math.Abs(Math.Log((double)m.w*m.h/((double)w*h)));if(e<best){best=e;bw=m.w;bh=m.h;}}
    if(bw>0){Log("size "+w+"x"+h+" -> "+bw+"x"+bh);w=bw;h=bh;}}
  static void Attach(int w,int h){
    if(!On()){int e=SetDisplayConfig(0,null,0,null,0x84);for(int i=0;i<30;i++){Thread.Sleep(100);dev=FindVirtual();if(On())break;}Log("extend -> "+e+" "+dev+" on="+On());}
    DEVMODE p,c;Cur(Primary(),out p);bool on=Cur(dev,out c);
    Nearest(ref w,ref h);if(on&&c.w==w&&c.h==h){Scale(200);return;}
    int best=0;DEVMODE m=new DEVMODE();m.size=(short)Marshal.SizeOf(m);
    for(int i=0;EnumDisplaySettings(dev,i,ref m);i++)if(m.w==w&&m.h==h&&m.freq<=60&&m.freq>best)best=m.freq;
    m=new DEVMODE();m.size=(short)Marshal.SizeOf(m);m.fields=0x20|0x80000|0x100000|0x40000;m.px=on?c.px:p.px+p.w;m.py=on?c.py:p.py;m.w=w;m.h=h;m.bpp=32;if(best>0){m.fields|=0x400000;m.freq=best;}
    int r=ChangeDisplaySettingsEx(dev,ref m,IntPtr.Zero,1|0x10000000,IntPtr.Zero);int r2=ChangeDisplaySettingsEx(null,IntPtr.Zero,IntPtr.Zero,0,IntPtr.Zero);
    Log("attach "+w+"x"+h+"@"+best+" -> "+r+","+r2);Thread.Sleep(300);Scale(200);Thread.Sleep(300);
  }
  // Windows display scale for our monitor only (same call the Settings app uses)
  [DllImport("user32")] static extern int DisplayConfigSetDeviceInfo([In]byte[] b);
  static readonly int[] SC={100,125,150,175,200,225,250,300,350,400,450,500};
  static void Scale(int pct){try{uint np,nm;if(GetDisplayConfigBufferSizes(2,out np,out nm)!=0)return;byte[] p=new byte[np*72],m=new byte[nm*64];if(QueryDisplayConfig(2,ref np,p,ref nm,m,IntPtr.Zero)!=0)return;
    for(int i=0;i<np;i++){byte[] b=new byte[84];b[0]=1;b[4]=84;Array.Copy(p,i*72,b,8,12);if(DisplayConfigGetDeviceInfo(b)!=0||Encoding.Unicode.GetString(b,20,64).TrimEnd('\0')!=dev)continue;
      byte[] g=new byte[32];BitConverter.GetBytes(-3).CopyTo(g,0);g[4]=32;Array.Copy(p,i*72,g,8,12);if(DisplayConfigGetDeviceInfo(g)!=0)return;int min=BitConverter.ToInt32(g,20),cur=BitConverter.ToInt32(g,24),max=BitConverter.ToInt32(g,28);
      int rel=Math.Max(min,Math.Min(max,Array.IndexOf(SC,pct)+min));if(rel==cur)return;byte[] s=new byte[24];BitConverter.GetBytes(-4).CopyTo(s,0);s[4]=24;Array.Copy(p,i*72,s,8,12);BitConverter.GetBytes(rel).CopyTo(s,20);Log("scale "+pct+"% -> "+DisplayConfigSetDeviceInfo(s));}}catch(Exception e){Log("scale "+e.Message);}}
  // turn off only our monitor; every other monitor keeps its settings
  static void Detach(){uint np,nm;if(!On()||GetDisplayConfigBufferSizes(2,out np,out nm)!=0)return;byte[] p=new byte[np*72],m=new byte[nm*64];if(QueryDisplayConfig(2,ref np,p,ref nm,m,IntPtr.Zero)!=0||np<2)return;
    for(int i=0;i<np;i++){byte[] b=new byte[84];b[0]=1;b[4]=84;Array.Copy(p,i*72,b,8,12);if(DisplayConfigGetDeviceInfo(b)==0&&Encoding.Unicode.GetString(b,20,64).TrimEnd('\0')==dev)p[i*72+68]=0;}
    int r=SetDisplayConfig(np,p,nm,m,0x80|0x20|0x400|0x200);if(r!=0)Log("detach "+r);}
  // Windows may turn our monitor on again by itself (after sleep, or when another monitor is plugged in).
  // This watches for that and turns it off unless a monitor session holds the mutex.
  const string BUSY="PadLinkMonitorInUse";
  // The driver itself is off while no monitor session runs, so Windows does not list a monitor at all.
  // Two tasks made by scripts\monitor-switch.ps1 do it; without them the monitor is only turned off.
  static bool Driver(bool on){try{var i=new ProcessStartInfo(Environment.SystemDirectory+"\\schtasks.exe","/run /tn \"PadLink monitor "+(on?"on":"off")+"\""){UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true};
    using(var p=Process.Start(i)){p.WaitForExit(5000);return p.HasExited&&p.ExitCode==0;}}catch(Exception){return false;}}
  static bool stuck; // the driver is installed but Windows did not turn it on
  static bool Until(bool there,int ms){for(int t=0;t<ms;t+=100){dev=FindVirtual();if((dev!=null)==there)return true;Thread.Sleep(100);}return false;}
  static bool Busy(){Mutex x;if(!Mutex.TryOpenExisting(BUSY,out x))return false;x.Dispose();return true;}
  // one switch at a time, so a session that starts while the driver goes off waits and turns it on again
  static void Switch(bool on){using(var k=new Mutex(false,"PadLinkMonitorSwitch")){bool got=false;try{got=k.WaitOne(16000);}catch(AbandonedMutexException){got=true;}
    try{dev=FindVirtual();if(on?dev==null:dev!=null&&!Busy())if(Driver(on)){if(!Until(on,on?15000:8000)){Log("driver "+(on?"on":"off")+": no change");stuck=on;}else if(on)Thread.Sleep(300);}}finally{if(got)k.ReleaseMutex();}}}
  static void Guard(){int seen=0,idle=0;while(true){Thread.Sleep(1000);try{if(Busy()){seen=idle=0;continue;}
    if(FindVirtual()==null)idle=0;else if(++idle==10)Switch(false);else if(idle>300)idle=0;
    dev=FindVirtual();if(dev==null||!On()){seen=0;continue;}if(++seen<2)continue;Detach();if(!On()){Log("guard off");seen=0;}else seen=-28;}catch(Exception e){Log("guard "+e.Message);}}}

  // ---------- capture ----------
  static IntPtr d3d,ctx,dup,last,stage;static int W,H;
  static dAcq acq;static dRects dirtyR,moveR;static dRel relF;static dCopy copy;static dMap map;static dUnmap unmap;
  static void Close(){Rel(ref dup);Rel(ref last);Rel(ref stage);Rel(ref ctx);Rel(ref d3d);}
  static bool Open(){
    Close();IntPtr fac,ad,o;Guid g=new Guid("770aae78-f26f-4dba-a829-253c83d1b387");if(CreateDXGIFactory1(ref g,out fac)<0)return false;
    try{for(uint a=0;V<dEnum>(fac,12)(fac,a,out ad)>=0;a++){try{for(uint k=0;V<dEnum>(ad,7)(ad,k,out o)>=0;k++){try{
      IntPtr d=Marshal.AllocHGlobal(256);V<dDesc>(o,7)(o,d);string n=Marshal.PtrToStringUni(d);RECT r=(RECT)Marshal.PtrToStructure(d+64,typeof(RECT));Marshal.FreeHGlobal(d);
      if(n!=dev)continue;
      int hr=D3D11CreateDevice(ad,0,IntPtr.Zero,0x20,IntPtr.Zero,0,7,out d3d,IntPtr.Zero,out ctx);if(hr<0){Log("d3d "+hr.ToString("x"));return false;}
      IntPtr o1=QI(o,"00cddea8-939b-4b83-a340-a685226666cc");hr=V<dDup>(o1,22)(o1,d3d,out dup);Marshal.Release(o1);if(hr<0){dup=IntPtr.Zero;Log("duplicate "+hr.ToString("x"));return false;}
      mon=r;W=r.R-r.L;H=r.B-r.T;
      TEXDESC t=new TEXDESC();t.W=(uint)W;t.H=(uint)H;t.mips=1;t.arr=1;t.fmt=87;t.sc=1;t.usage=0;t.bind=0x20|8;
      if(V<dTex>(d3d,5)(d3d,ref t,IntPtr.Zero,out last)<0)return false;t.usage=3;t.bind=0;t.cpu=0x20000;if(V<dTex>(d3d,5)(d3d,ref t,IntPtr.Zero,out stage)<0)return false;
      acq=V<dAcq>(dup,8);dirtyR=V<dRects>(dup,9);moveR=V<dRects>(dup,10);relF=V<dRel>(dup,14);copy=V<dCopy>(ctx,47);map=V<dMap>(ctx,14);unmap=V<dUnmap>(ctx,15);
      cw=(W+CS-1)/CS;ch=(H+CS-1)/CS;dirty=new bool[cw*ch];soft=new bool[cw*ch];Fill(dirty);
      Emit('D',W+","+H);return true;
    }finally{Marshal.Release(o);}}}finally{Marshal.Release(ad);}}}finally{Marshal.Release(fac);}
    return false;
  }
  const int CS=64;static int cw,ch;static bool[] dirty,soft;
  static void Fill(bool[] a){for(int i=0;i<a.Length;i++)a[i]=true;}
  static void Mark(RECT r){int x0=Math.Max(0,r.L)/CS,y0=Math.Max(0,r.T)/CS,x1=Math.Min(cw-1,(r.R-1)/CS),y1=Math.Min(ch-1,(r.B-1)/CS);for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++)dirty[y*cw+x]=true;}
  static int Count(bool[] a){int n=0;for(int i=0;i<a.Length;i++)if(a[i])n++;return n;}
  // merge marked cells into rectangles (cell units); stops after maxCells
  static List<Rectangle> Rects(bool[] a,int maxCells){
    var l=new List<Rectangle>();bool[] u=(bool[])a.Clone();int used=0;
    for(int y=0;y<ch;y++)for(int x=0;x<cw;x++){if(!u[y*cw+x])continue;if(used>=maxCells)return l;
      int w=1;while(x+w<cw&&u[y*cw+x+w])w++;int h=1;while(y+h<ch&&used+w*(h+1)<=Math.Max(maxCells,w)){bool ok=true;for(int i=0;i<w;i++)if(!u[(y+h)*cw+x+i]){ok=false;break;}if(!ok)break;h++;}
      for(int j=0;j<h;j++)for(int i=0;i<w;i++)u[(y+j)*cw+x+i]=false;used+=w*h;l.Add(new Rectangle(x,y,w,h));}
    return l;
  }
  static ImageCodecInfo jpg;
  static string Encode(byte* src,int pitch,Rectangle r,int dv,long q){
    int w=(r.Width+dv-1)/dv,h=(r.Height+dv-1)/dv;
    using(var bmp=new Bitmap(w,h,PixelFormat.Format32bppRgb)){
      var bd=bmp.LockBits(new Rectangle(0,0,w,h),ImageLockMode.WriteOnly,PixelFormat.Format32bppRgb);
      for(int y=0;y<h;y++){uint* d=(uint*)((byte*)bd.Scan0+y*bd.Stride);
        if(dv==1){uint* s=(uint*)(src+(r.Y+y)*pitch)+r.X;for(int x=0;x<w;x++)d[x]=s[x];}
        else if(dv==3){int y0=Math.Min(r.Y+3*y,H-1),yb=Math.Min(y0+1,H-1),yc=Math.Min(y0+2,H-1);uint* a=(uint*)(src+y0*pitch)+r.X,b=(uint*)(src+yb*pitch)+r.X,c=(uint*)(src+yc*pitch)+r.X;int mx=r.Width-1;
          for(int x=0;x<w;x++){int i=3*x,j=Math.Min(i+1,mx),k=Math.Min(i+2,mx);uint R=0,G=0,B=0;
            for(int z=0;z<9;z++){uint* u=z<3?a:z<6?b:c;int zi=z%3;uint p=u[zi==0?i:zi==1?j:k];R+=(p>>16)&255;G+=(p>>8)&255;B+=p&255;}
            d[x]=((R*7282+32768)>>16)<<16|((G*7282+32768)>>16)<<8|((B*7282+32768)>>16);}}
        else{int y1=Math.Min(r.Y+2*y+1,H-1);uint* a=(uint*)(src+(r.Y+2*y)*pitch)+r.X,b=(uint*)(src+y1*pitch)+r.X;int mx=r.Width-1;
          for(int x=0;x<w;x++){int i=2*x,j=i<mx?i+1:i;uint p=a[i],q1=a[j],s=b[i],t=b[j];
            uint rb=(((p&0xff00ff)+(q1&0xff00ff)+(s&0xff00ff)+(t&0xff00ff)+0x20002)>>2)&0xff00ff;
            uint gg=(((p&0xff00)+(q1&0xff00)+(s&0xff00)+(t&0xff00)+0x200)>>2)&0xff00;d[x]=rb|gg;}}}
      bmp.UnlockBits(bd);
      var ep=new EncoderParameters(1);ep.Param[0]=new EncoderParameter(System.Drawing.Imaging.Encoder.Quality,q);
      using(var ms=new MemoryStream(65536)){bmp.Save(ms,jpg,ep);return Convert.ToBase64String(ms.GetBuffer(),0,(int)ms.Length);}
    }
  }
  static int credit=1,seq=0;static long qFast=40,qSharp=78;static int fastDiv=2;static bool light;static volatile bool quit; // light = Wi-Fi: moving parts are sent small, and sharpened when they stop
  static void Send(bool[] a,bool allowHalf,int maxCells){
    int n=Count(a);bool half=allowHalf&&n>(light?3:cw*ch/6);long q=half?qFast:qSharp;int dv=half?fastDiv:1;
    var cells=Rects(a,maxCells);
    if(cells.Count>6){int x0=999,y0=999,x1=0,y1=0;foreach(var c in cells){x0=Math.Min(x0,c.X);y0=Math.Min(y0,c.Y);x1=Math.Max(x1,c.Right);y1=Math.Max(y1,c.Bottom);}
      if((x1-x0)*(y1-y0)<=n*2){cells.Clear();cells.Add(new Rectangle(x0,y0,x1-x0,y1-y0));}}
    // split large areas into strips: parallel encode on PC
    var t=new List<Rectangle>();foreach(var c in cells){int parts=1;for(int i=0;i<parts;i++){int a0=c.Y+c.Height*i/parts,a1=c.Y+c.Height*(i+1)/parts;t.Add(new Rectangle(c.X,a0,c.Width,a1-a0));}}
    var sw=Stopwatch.StartNew();copy(ctx,stage,last);MAPPED m;if(map(ctx,stage,0,1,0,out m)<0)return;
    string[] o=new string[t.Count];byte* bp=(byte*)m.p;
    try{Parallel.For(0,t.Count,i=>{var c=t[i];var r=Rectangle.FromLTRB(c.X*CS,c.Y*CS,Math.Min(W,c.Right*CS),Math.Min(H,c.Bottom*CS));o[i]="["+r.X+","+r.Y+","+r.Width+","+r.Height+",'"+Encode(bp,m.row,r,dv,q)+"']";});}
    finally{unmap(ctx,stage,0);}
    foreach(var c in cells)for(int y=c.Y;y<c.Bottom;y++)for(int x=c.X;x<c.Right;x++){dirty[y*cw+x]=false;soft[y*cw+x]=half;}
    Interlocked.Decrement(ref credit);
    if(half){int len=0;foreach(string z in o)len+=z.Length;if(fastDiv==2&&len>70000)fastDiv=3;else if(fastDiv==3&&len<24000)fastDiv=2;} // keep big frames light for the 2012 CPU
    Emit('F',"F("+(++seq)+",["+string.Join(",",o)+"])//"+sw.ElapsedMilliseconds+"/"+dv);
  }
  static void Capture(){
    long quiet=0;IntPtr buf=Marshal.AllocHGlobal(1<<20);var clk=Stopwatch.StartNew();
    while(!quit){
      if(dup==IntPtr.Zero){if(!Open()){Close();Thread.Sleep(300);continue;}}
      bool pend=Count(dirty)>0;FRAMEINFO fi;IntPtr res;
      int hr=acq(dup,(uint)(pend&&credit>0?0:pend?2:16),out fi,out res);
      if(hr==0){
        if(fi.present!=0){
          IntPtr tex=QI(res,"6f15aaf2-d208-4e89-9ab4-489535d34f9c");copy(ctx,last,tex);Marshal.Release(tex);uint need;
          if(fi.meta==0)Fill(dirty);else{
            if(moveR(dup,1<<20,buf,out need)>=0)for(int i=0;i<need/24;i++)Mark(*(RECT*)((byte*)buf+i*24+8)); else Fill(dirty);
            if(dirtyR(dup,1<<20,buf,out need)>=0)for(int i=0;i<need/16;i++)Mark(((RECT*)buf)[i]); else Fill(dirty);}
          quiet=clk.ElapsedMilliseconds;
        }
        Marshal.Release(res);relF(dup);
      }else if(hr!=unchecked((int)0x887A0027)){Log("capture restart "+hr.ToString("x"));Close();Thread.Sleep(100);continue;}
      if(credit>0){
        if(Count(dirty)>0)Send(dirty,true,1<<30);
        else if(clk.ElapsedMilliseconds-quiet>120&&Count(soft)>0)Send(soft,false,cw*ch/8); // sharpen in small pieces
      }
    }
    Close();
  }

  // ---------- cursor ----------
  [StructLayout(LayoutKind.Sequential)] struct CURSORINFO{public int cb,flags;public IntPtr h;public PT p;}
  [StructLayout(LayoutKind.Sequential)] struct ICONINFO{public bool icon;public int hx,hy;public IntPtr mask,color;}
  [DllImport("user32")] static extern bool GetCursorInfo(ref CURSORINFO c);
  [DllImport("user32")] static extern bool GetIconInfo(IntPtr h,out ICONINFO i);
  [DllImport("user32")] static extern bool DrawIconEx(IntPtr dc,int x,int y,IntPtr h,int w,int hh,int s,IntPtr b,int f);
  [DllImport("gdi32")] static extern bool DeleteObject(IntPtr h);
  [DllImport("gdi32",CharSet=CharSet.Unicode)] static extern int GetObject(IntPtr h,int c,byte[] b);
  static string Shape(IntPtr h){
    ICONINFO ii;if(!GetIconInfo(h,out ii))return null;byte[] b=new byte[32];GetObject(ii.color!=IntPtr.Zero?ii.color:ii.mask,32,b);int w=BitConverter.ToInt32(b,4),hh=BitConverter.ToInt32(b,8);if(ii.color==IntPtr.Zero)hh/=2;
    if(ii.color!=IntPtr.Zero)DeleteObject(ii.color);DeleteObject(ii.mask);if(w<1||hh<1||w>256||hh>256)return null;
    using(var k=new Bitmap(w,hh,PixelFormat.Format32bppRgb))using(var v=new Bitmap(w,hh,PixelFormat.Format32bppRgb))using(var o=new Bitmap(w,hh,PixelFormat.Format32bppArgb)){
      foreach(var p in new[]{k,v})using(var g=Graphics.FromImage(p)){g.Clear(p==k?Color.Black:Color.White);IntPtr dc=g.GetHdc();DrawIconEx(dc,0,0,h,0,0,0,IntPtr.Zero,3);g.ReleaseHdc(dc);}
      for(int y=0;y<hh;y++)for(int x=0;x<w;x++){Color a=k.GetPixel(x,y),c=v.GetPixel(x,y);int al=255-(c.G-a.G);
        if(al>255)o.SetPixel(x,y,Color.Black);else if(al>0)o.SetPixel(x,y,Color.FromArgb(al,Math.Min(255,a.R*255/al),Math.Min(255,a.G*255/al),Math.Min(255,a.B*255/al)));}
      using(var ms=new MemoryStream()){o.Save(ms,ImageFormat.Png);return "S('"+Convert.ToBase64String(ms.ToArray())+"',"+w+","+hh+","+ii.hx+","+ii.hy+")";}}
  }
  static void Cursor(){
    IntPtr lh=IntPtr.Zero;string lp="";bool was=false;
    while(!quit){Thread.Sleep(6);if(W==0)continue;CURSORINFO c=new CURSORINFO();c.cb=Marshal.SizeOf(c);if(!GetCursorInfo(ref c))continue;
      bool dn=(GetAsyncKeyState(1)&0x8000)!=0;if(dn&&!was&&Environment.TickCount-lastT>700)Arm(Inside(c.p.X,c.p.Y));was=dn;
      bool vis=c.flags==1&&c.p.X>=mon.L&&c.p.X<mon.R&&c.p.Y>=mon.T&&c.p.Y<mon.B;
      if(vis&&c.h!=lh){lh=c.h;try{string s=Shape(c.h);if(s!=null)Emit('S',s);}catch(Exception e){Log("cursor "+e.Message);}}
      string p=vis?"C("+(c.p.X-mon.L)+","+(c.p.Y-mon.T)+")":"C(-1,-1)";if(p!=lp){lp=p;Emit('C',p);}}
  }

  // ---------- open new windows where the user tapped ----------
  // Windows lets each app choose its own position (usually the last one). If the last tap/click was on the iPad,
  // a window that appears shortly afterwards is moved there. A click on another monitor cancels it.
  delegate void WEP(IntPtr h,uint ev,IntPtr w,int obj,int child,uint th,uint t);
  [DllImport("user32")] static extern IntPtr SetWinEventHook(uint a,uint b,IntPtr m,WEP p,uint pid,uint tid,uint f);
  [DllImport("user32")] static extern int GetMessage(IntPtr m,IntPtr w,uint a,uint b);
  [DllImport("user32")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32")] static extern IntPtr GetWindow(IntPtr w,uint c);
  [DllImport("user32")] static extern IntPtr GetAncestor(IntPtr w,uint c);
  [DllImport("user32")] static extern int GetWindowLong(IntPtr w,int i);
  [DllImport("user32")] static extern bool GetWindowRect(IntPtr w,out RECT r);
  [DllImport("user32")] static extern bool IsZoomed(IntPtr w);
  [DllImport("user32")] static extern bool IsIconic(IntPtr w);
  [DllImport("user32")] static extern bool ShowWindowAsync(IntPtr w,int c);
  [DllImport("user32")] static extern bool SetWindowPos(IntPtr w,IntPtr a,int x,int y,int cx,int cy,uint f);
  [DllImport("user32",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr w,StringBuilder s,int n);
  [DllImport("user32")] static extern IntPtr MonitorFromPoint(PT p,uint f);
  [StructLayout(LayoutKind.Sequential)] struct MONINFO{public int cb;public RECT mon,work;public int fl;}
  [DllImport("user32")] static extern bool GetMonitorInfo(IntPtr h,ref MONINFO m);
  [DllImport("dwmapi")] static extern int DwmGetWindowAttribute(IntPtr w,int a,out int v,int cb);
  [DllImport("user32")] static extern short GetAsyncKeyState(int k);
  static bool follow=true;static volatile bool armed;static volatile int armT;static WEP hook;static readonly HashSet<IntPtr> busy=new HashSet<IntPtr>();
  static bool Inside(int x,int y){return x>=mon.L&&x<mon.R&&y>=mon.T&&y<mon.B;}
  static void Arm(bool on){armed=on;armT=Environment.TickCount;}
  static bool AppWindow(IntPtr w){
    if(!IsWindowVisible(w)||IsIconic(w)||GetAncestor(w,2)!=w||GetWindow(w,4)!=IntPtr.Zero)return false;
    int st=GetWindowLong(w,-16),ex=GetWindowLong(w,-20),cl;if((ex&0x80)!=0||(st&0x40C00000)==0x40000000)return false;
    if((st&0xC00000)!=0xC00000&&(ex&0x40000)==0&&(st&0x40000)==0)return false;
    if(DwmGetWindowAttribute(w,14,out cl,4)==0&&cl!=0)return false;
    var s=new StringBuilder(100);GetClassName(w,s,100);string c=s.ToString();if(c.StartsWith("Shell_")||c=="Windows.UI.Core.CoreWindow"||c=="Progman"||c=="WorkerW"||c.StartsWith("XamlExplorerHost")||c=="TopLevelWindowForOverflowXamlIsland")return false;
    RECT r;return GetWindowRect(w,out r)&&r.R-r.L>=120&&r.B-r.T>=80;
  }
  static void Bring(IntPtr w){
    RECT r;GetWindowRect(w,out r);if(Inside((r.L+r.R)/2,(r.T+r.B)/2))return;
    PT c;c.X=(mon.L+mon.R)/2;c.Y=(mon.T+mon.B)/2;MONINFO mi=new MONINFO();mi.cb=Marshal.SizeOf(mi);if(!GetMonitorInfo(MonitorFromPoint(c,2),ref mi))return;RECT a=mi.work;
    bool max=IsZoomed(w);if(max){ShowWindowAsync(w,9);Thread.Sleep(120);}
    SetWindowPos(w,IntPtr.Zero,a.L+40,a.T+40,0,0,0x4015);Thread.Sleep(120); // the app rescales itself for this monitor first
    GetWindowRect(w,out r);int W1=Math.Min(r.R-r.L,a.R-a.L),H1=Math.Min(r.B-r.T,a.B-a.T);
    bool fixedSize=(GetWindowLong(w,-16)&0x40000)==0;
    SetWindowPos(w,IntPtr.Zero,a.L+(a.R-a.L-W1)/2,a.T+(a.B-a.T-H1)/2,W1,H1,fixedSize?0x4015u:0x4014u);
    if(max)ShowWindowAsync(w,3);
    var s=new StringBuilder(100);GetClassName(w,s,100);Log("window -> iPad: "+System.Text.RegularExpressions.Regex.Replace(s.ToString(),"[^ -~]","?"));
  }
  static void Shown(IntPtr h,uint ev,IntPtr w,int obj,int child,uint th,uint t){
    if(obj!=0||child!=0||w==IntPtr.Zero||!armed||Environment.TickCount-armT>12000)return;
    lock(busy)if(!busy.Add(w))return;
    ThreadPool.QueueUserWorkItem(delegate{try{foreach(int d in new[]{60,350,900}){Thread.Sleep(d);if(quit||!armed)break;if(AppWindow(w))Bring(w);}}catch{}finally{lock(busy)busy.Remove(w);}});
  }
  static void Follow(){
    hook=Shown;SetWinEventHook(0x8002,0x8002,IntPtr.Zero,hook,0,0,2);SetWinEventHook(0x8018,0x8018,IntPtr.Zero,hook,0,0,2);
    IntPtr m=Marshal.AllocHGlobal(64);while(GetMessage(m,IntPtr.Zero,0,0)>0){}
  }

  // ---------- touch ----------
  [StructLayout(LayoutKind.Sequential)] struct PTI{public int type;public uint id,frame;public int flags;public IntPtr src,hwnd;public PT px,hm,pxr,hmr;public uint time,hist;public int input;public uint keys;public ulong perf;public int btn,pad;public int tflags,tmask;public RECT contact,contactRaw;public uint orient,pressure;}
  [DllImport("user32",SetLastError=true)] static extern bool InitializeTouchInjection(uint n,uint mode);
  [DllImport("user32",SetLastError=true)] static extern bool InjectTouchInput(uint n,[In]PTI[] c);
  class Con{public int x,y;public char st;}
  static readonly Dictionary<int,Con> cons=new Dictionary<int,Con>();static bool tok;static int terr;
  static void Inject(){
    if(cons.Count==0||!tok)return;var a=new PTI[cons.Count];int i=0;
    foreach(var kv in cons){var c=kv.Value;PTI p=new PTI();p.type=2;p.id=(uint)kv.Key;p.flags=c.st=='D'?0x10006:c.st=='U'?0x40000:c.st=='X'?0x48000:0x20006;p.px.X=c.x;p.px.Y=c.y;p.tmask=7;p.contact.L=c.x-3;p.contact.R=c.x+3;p.contact.T=c.y-3;p.contact.B=c.y+3;p.orient=90;p.pressure=512;a[i++]=p;}
    if(!InjectTouchInput((uint)a.Length,a)){int e=Marshal.GetLastWin32Error();if(terr++<20)Log("touch error "+e);}
    var gone=new List<int>();foreach(var kv in cons){if(kv.Value.st=='U'||kv.Value.st=='X')gone.Add(kv.Key);else kv.Value.st='M';}foreach(int k in gone)cons.Remove(k);
  }
  static void Touch(string s){lock(cons){foreach(string e in s.Split(';')){string[] f=e.Split(',');int id=int.Parse(f[1]);
      if(f[0]=="A"){foreach(var c0 in cons.Values)c0.st='X';continue;}
      Con c;if(f[0]=="D"){if(cons.Count>=10)continue;c=new Con();cons[id]=c;}else if(!cons.TryGetValue(id,out c))continue;
      if(f[0]=="D"||f[0]=="M"){c.x=mon.L+(int)Math.Max(0,Math.Min(W-1,double.Parse(f[2],CultureInfo.InvariantCulture)*W));c.y=mon.T+(int)Math.Max(0,Math.Min(H-1,double.Parse(f[3],CultureInfo.InvariantCulture)*H));if(f[0]=="D"){c.st='D';Arm(true);}}else c.st=f[0][0];}
    Inject();lastT=Environment.TickCount;}}
  static int lastT;
  static void Hold(){while(!quit){Thread.Sleep(20);lock(cons)if(cons.Count>0&&Environment.TickCount-lastT>60){Inject();lastT=Environment.TickCount;}}}

  static int Main(string[] av){
    SetProcessDpiAwarenessContext(new IntPtr(-4));timeBeginPeriod(1);so=Console.OpenStandardOutput();
    foreach(var c in ImageCodecInfo.GetImageEncoders())if(c.MimeType=="image/jpeg")jpg=c;
    dev=FindVirtual();virt=dev!=null;
    if(av.Length>0&&av[0]=="mirror"){dev=Primary();virt=false;}
    if(av.Length>0&&av[0]=="detach"){if(virt)Detach();return 0;}
    if(av.Length>0&&av[0]=="guard"){var gt=new Thread(Guard);gt.IsBackground=true;gt.Start();while(Console.In.ReadLine()!=null){}if(!Busy())Driver(false);return 0;}
    var busy=new Mutex(false,BUSY);if(av.Length>0&&av[0]!="mirror"){Switch(true);virt=dev!=null;}
    if(dev==null){Log("no virtual display");return stuck?3:2;}
    if(virt&&av.Length>1)Attach(int.Parse(av[0]),int.Parse(av[1]));
    foreach(string s in av){if(s=="nofollow")follow=false;if(s=="light"){light=true;qSharp=70;}}
    if(virt&&follow){var ft=new Thread(Follow);ft.IsBackground=true;ft.Start();}
    tok=InitializeTouchInjection(10,3);if(!tok)Log("touch init error "+Marshal.GetLastWin32Error());
    Process.GetCurrentProcess().PriorityClass=ProcessPriorityClass.High;
    foreach(ThreadStart t in new ThreadStart[]{Capture,Cursor,Hold}){var th=new Thread(t);th.IsBackground=true;th.Start();}
    string l;while((l=Console.In.ReadLine())!=null){if(l=="G")Interlocked.Increment(ref credit);else if(l=="Q")break;else if(l=="R"){if(dirty!=null)Fill(dirty);}else if(l.StartsWith("T "))try{Touch(l.Substring(2));}catch(Exception e){Log("touch "+e.Message);}}
    lock(cons){foreach(var c in cons.Values)c.st='X';Inject();}
    quit=true;Thread.Sleep(80);if(virt)Detach();GC.KeepAlive(busy);return 0;
  }
}
