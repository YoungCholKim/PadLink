# Adds the open-source (MIT) Virtual Display Driver as one virtual monitor. Needs administrator rights.
$ErrorActionPreference='Stop'; $here=Split-Path $PSScriptRoot; $log=Join-Path $here 'logs\driver-install.log'; New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null
try {
  New-Item -ItemType Directory -Force C:\VirtualDisplayDriver | Out-Null
  # someone who already used this driver keeps a copy of their own settings
  $old='C:\VirtualDisplayDriver\vdd_settings.xml'; if ((Test-Path $old) -and -not (Test-Path "$old.before-padlink") -and (Get-FileHash $old).Hash -ne (Get-FileHash "$here\driver\vdd_settings.xml").Hash) { Copy-Item $old "$old.before-padlink" }
  Copy-Item "$here\driver\vdd_settings.xml" C:\VirtualDisplayDriver\vdd_settings.xml -Force
  if (Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.HardwareID -contains 'Root\MttVDD' }) { 'already installed' | Out-File $log -Encoding utf8; exit 0 }
  Add-Type @'
using System;using System.Text;using System.ComponentModel;using System.Runtime.InteropServices;
public static class Vdd{
 [StructLayout(LayoutKind.Sequential)] struct DI{public int cb;public Guid g;public int inst;public IntPtr r;}
 [DllImport("setupapi",SetLastError=true)] static extern IntPtr SetupDiCreateDeviceInfoList(ref Guid g,IntPtr h);
 [DllImport("setupapi",SetLastError=true,CharSet=CharSet.Unicode)] static extern bool SetupDiCreateDeviceInfoW(IntPtr s,string n,ref Guid g,string d,IntPtr h,int f,ref DI i);
 [DllImport("setupapi",SetLastError=true)] static extern bool SetupDiSetDeviceRegistryPropertyW(IntPtr s,ref DI i,int p,byte[] b,int n);
 [DllImport("setupapi",SetLastError=true)] static extern bool SetupDiCallClassInstaller(int f,IntPtr s,ref DI i);
 [DllImport("setupapi",SetLastError=true)] static extern bool SetupDiDestroyDeviceInfoList(IntPtr s);
 [DllImport("newdev",SetLastError=true,CharSet=CharSet.Unicode)] static extern bool UpdateDriverForPlugAndPlayDevicesW(IntPtr h,string id,string inf,int f,out bool reboot);
 static void Ck(bool b,string w){if(!b)throw new Exception(w+": "+new Win32Exception(Marshal.GetLastWin32Error()).Message);}
 public static bool Install(string inf){
  Guid g=new Guid("4d36e968-e325-11ce-bfc1-08002be10318");IntPtr s=SetupDiCreateDeviceInfoList(ref g,IntPtr.Zero);DI i=new DI();i.cb=Marshal.SizeOf(i);bool rb;
  Ck(SetupDiCreateDeviceInfoW(s,"Display",ref g,null,IntPtr.Zero,1,ref i),"create");
  byte[] id=Encoding.Unicode.GetBytes("Root\\MttVDD\0\0");Ck(SetupDiSetDeviceRegistryPropertyW(s,ref i,1,id,id.Length),"hwid");
  Ck(SetupDiCallClassInstaller(0x19,s,ref i),"register");
  bool ok=UpdateDriverForPlugAndPlayDevicesW(IntPtr.Zero,"Root\\MttVDD",inf,1,out rb);
  if(!ok){int e=Marshal.GetLastWin32Error();SetupDiCallClassInstaller(5,s,ref i);SetupDiDestroyDeviceInfoList(s);throw new Exception("driver: "+new Win32Exception(e).Message+" "+e.ToString("x"));}
  SetupDiDestroyDeviceInfoList(s);return rb;}
}
'@
  $r=[Vdd]::Install("$here\driver\MttVDD.inf"); "installed reboot=$r" | Out-File $log -Encoding utf8
} catch { "FAILED $_" | Out-File $log -Encoding utf8; exit 1 }
