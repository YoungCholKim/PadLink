// PadLink Mac tool (launchpad, macros, touchpad, Mac status, presentation).
//   PadTool apps <out.json>       list every app
//   PadTool secret set|get|del <account>   mail password in the login keychain (password on stdin / stdout)
//   PadTool serve [watch]         one command per line on stdin, one "=result" line per command (none for M and W)
//     K cmd+shift+s  keys       T <base64 utf8>  type text      A <bundle id>  open app     U <url>      R <path>\t<args>
//     B <n>\t<base64 utf8>  n backspaces, then type text (live typing from the iPad keyboard)
//     P left|right|top|bottom|full|center  place the window opened by the last A/U/R    I <bundle id>  icon as base64 PNG
//     M dx,dy  move pointer     W dx,dy  scroll     C l|r|m|ld|lu  mouse button         S  Mac status as JSON
//     O  Keynote/PowerPoint state as JSON     E <slide>  slide picture (base64 JPEG)     X next|prev|start|here|end|black
//     Q  what macOS allows, as JSON
//   with "watch", "!<bundle id>\t<name>" is printed whenever another program comes to the front
import AppKit
import Carbon
import IOKit.ps
import Security

let outLock = NSLock()
func out(_ s: String) {
  let b = Array((s + "\n").utf8); outLock.lock(); defer { outLock.unlock() }
  b.withUnsafeBytes { r in var i = 0; while i < r.count { let k = write(1, r.baseAddress! + i, r.count - i); if k <= 0 { exit(0) }; i += k } }
}
func json(_ o: Any) -> String { (try? JSONSerialization.data(withJSONObject: o, options: [.withoutEscapingSlashes])).map { String(decoding: $0, as: UTF8.self) } ?? "{}" }
func nap(_ ms: Int) { usleep(UInt32(ms) * 1000) }
func secs() -> Double { ProcessInfo.processInfo.systemUptime }
func runningApp(_ id: String) -> NSRunningApplication? { NSRunningApplication.runningApplications(withBundleIdentifier: id).first { !$0.isTerminated } }
func frontApp() -> NSRunningApplication? { onMain { NSWorkspace.shared.frontmostApplication } }
let NOAX = "error: PadLink is not allowed in System Settings > Privacy & Security > Accessibility"

// ---- apps and icons ----
func appURL(_ id: String) -> URL? { NSWorkspace.shared.urlForApplication(withBundleIdentifier: id) }
func apps(_ file: String) throws {
  let fm = FileManager.default, home = fm.homeDirectoryForCurrentUser.path; var seen = Set<String>(), l = [[String: String]]()
  func add(_ u: URL) {
    guard let b = Bundle(url: u), let id = b.bundleIdentifier, seen.insert(id.lowercased()).inserted else { return }
    var n = fm.displayName(atPath: u.path); if n.hasSuffix(".app") { n.removeLast(4) }
    l.append(["name": n, "id": id])
  }
  func scan(_ dir: String, _ deep: Int) {
    for n in (try? fm.contentsOfDirectory(atPath: dir)) ?? [] where !n.hasPrefix(".") {
      let u = URL(fileURLWithPath: dir + "/" + n); var d: ObjCBool = false
      if n.hasSuffix(".app") { add(u) } else if deep > 0, fm.fileExists(atPath: u.path, isDirectory: &d), d.boolValue { scan(u.path, deep - 1) }
    }
  }
  for id in ["com.apple.finder", "com.apple.Safari"] { if let u = appURL(id) { add(u) } }
  for d in ["/Applications", "/System/Applications", home + "/Applications"] { scan(d, 2) }
  try JSONSerialization.data(withJSONObject: l, options: [.prettyPrinted]).write(to: URL(fileURLWithPath: file))
}
func picture(_ im: NSImage, _ w: Int, _ h: Int, crop: Bool = false, jpeg: Bool) -> String {
  guard im.size.width > 0, im.size.height > 0, let b = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0), let g = NSGraphicsContext(bitmapImageRep: b) else { return "" }
  let a = Double(w) / im.size.width, c = Double(h) / im.size.height, k = crop ? max(a, c) : min(a, c), s = CGSize(width: im.size.width * k, height: im.size.height * k)
  NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = g; g.imageInterpolation = .high
  if jpeg { NSColor.black.setFill(); NSRect(x: 0, y: 0, width: w, height: h).fill() }
  im.draw(in: NSRect(x: (Double(w) - s.width) / 2, y: (Double(h) - s.height) / 2, width: s.width, height: s.height)); NSGraphicsContext.restoreGraphicsState()
  return b.representation(using: jpeg ? .jpeg : .png, properties: jpeg ? [.compressionFactor: 0.8] : [:])?.base64EncodedString() ?? ""
}
func icon(_ id: String) -> String { appURL(id).map { u in onMain { picture(NSWorkspace.shared.icon(forFile: u.path), 96, 96, jpeg: false) } } ?? "" }

// ---- keyboard and mouse ----
let VK: [String: CGKeyCode] = {
  var d: [String: CGKeyCode] = ["enter": 36, "tab": 48, "space": 49, "backspace": 51, "esc": 53, "delete": 117, "insert": 114, "home": 115, "end": 119, "pageup": 116, "pagedown": 121, "left": 123, "right": 124, "down": 125, "up": 126,
    "plus": 24, "minus": 27, "comma": 43, "period": 47, "slash": 44, "semicolon": 41, "backquote": 50, "numdot": 65, "nummul": 67, "numadd": 69, "numdiv": 75, "numsub": 78]
  for (c, k) in zip("asdfhgzxcv", 0...9) { d[String(c)] = CGKeyCode(k) }
  for (c, k) in [("b", 11), ("q", 12), ("w", 13), ("e", 14), ("r", 15), ("y", 16), ("t", 17), ("1", 18), ("2", 19), ("3", 20), ("4", 21), ("6", 22), ("5", 23), ("9", 25), ("7", 26), ("8", 28), ("0", 29), ("o", 31), ("u", 32), ("i", 34), ("p", 35), ("l", 37), ("j", 38), ("k", 40), ("n", 45), ("m", 46)] { d[c] = CGKeyCode(k) }
  for (i, k) in [82, 83, 84, 85, 86, 87, 88, 89, 91, 92].enumerated() { d["num\(i)"] = CGKeyCode(k) }
  for (i, k) in [122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111, 105, 107, 113, 106, 64, 79, 80, 90].enumerated() { d["f\(i + 1)"] = CGKeyCode(k) }
  return d
}()
let MODS: [String: (CGKeyCode, CGEventFlags)] = ["ctrl": (59, .maskControl), "shift": (56, .maskShift), "alt": (58, .maskAlternate), "cmd": (55, .maskCommand)]
let MEDIA: [String: Int] = ["volumeup": 0, "volumedown": 1, "mute": 7, "playpause": 16, "next": 17, "prev": 18]
let typing = CGEventSource(stateID: .privateState)
func press(_ k: CGKeyCode, _ down: Bool, _ f: CGEventFlags) {
  guard let e = CGEvent(keyboardEventSource: typing, virtualKey: k, keyDown: down) else { return }
  var f = f; switch k { case 123...126: f.formUnion([.maskNumericPad, .maskSecondaryFn]); case 65, 67, 69, 75, 78, 82...92: f.insert(.maskNumericPad)
  case 64, 79, 80, 90, 96...122: f.insert(.maskSecondaryFn); default: break }
  e.flags = f; e.post(tap: .cghidEventTap)
}
func media(_ key: Int) {
  for down in [true, false] {
    NSEvent.otherEvent(with: .systemDefined, location: .zero, modifierFlags: NSEvent.ModifierFlags(rawValue: down ? 0xA00 : 0xB00), timestamp: 0, windowNumber: 0, context: nil, subtype: 8, data1: key << 16 | (down ? 0xA : 0xB) << 8, data2: -1)?.cgEvent?.post(tap: .cghidEventTap)
  }
}
func symbol<T>(_ lib: String, _ name: String, _ t: T.Type) -> T? { dlopen(lib, RTLD_LAZY).flatMap { dlsym($0, name) }.map { unsafeBitCast($0, to: t) } }
func lockScreen() -> String {
  guard let f = symbol("/System/Library/PrivateFrameworks/login.framework/login", "SACLockScreenImmediate", (@convention(c) () -> Int32).self) else { return keys("ctrl+cmd+q") }
  _ = f(); return "ok"
}
// Mission Control and "show desktop", whatever keys the user gave them
func dock(_ what: String) -> String {
  guard let f = symbol("/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices", "CoreDockSendNotification", (@convention(c) (CFString, Int32) -> Int32).self) else { return "error: not available" }
  _ = f(what as CFString, 0); return "ok"
}
// next keyboard (한/영): the system's own shortcut when it is on, because switching to Korean from outside does not always take effect
func nextKeyboard() -> String {
  let sky = "/System/Library/PrivateFrameworks/SkyLight.framework/SkyLight"
  if let on = symbol(sky, "CGSIsSymbolicHotKeyEnabled", (@convention(c) (Int32) -> Bool).self), on(60),
     let get = symbol(sky, "CGSGetSymbolicHotKeyValue", (@convention(c) (Int32, UnsafeMutablePointer<UInt16>, UnsafeMutablePointer<UInt16>, UnsafeMutablePointer<UInt32>) -> Int32).self) {
    var c: UInt16 = 0, k: UInt16 = 0, m: UInt32 = 0
    if get(60, &c, &k, &m) == 0, k != 0xFFFF {
      let f = CGEventFlags(rawValue: UInt64(m)), held = MODS.values.filter { f.contains($0.1) }; var now: CGEventFlags = []
      for h in held { now.insert(h.1); press(h.0, true, now) }; press(CGKeyCode(k), true, now); press(CGKeyCode(k), false, now); for h in held.reversed() { now.remove(h.1); press(h.0, false, now) }
      return "ok"
    }
  }
  return onMain {
    let want = [kTISPropertyInputSourceCategory as String: kTISCategoryKeyboardInputSource as String, kTISPropertyInputSourceIsSelectCapable as String: true] as CFDictionary
    guard let l = TISCreateInputSourceList(want, false)?.takeRetainedValue() as? [TISInputSource], l.count > 1, let cur = TISCopyCurrentKeyboardInputSource()?.takeRetainedValue() else { return "error: only one keyboard" }
    let i = l.firstIndex { CFEqual($0, cur) } ?? 0
    return TISSelectInputSource(l[(i + 1) % l.count]) == noErr ? "ok" : "error: keyboard"
  }
}
func keys(_ s: String) -> String {
  let s = s.lowercased()
  if s == "lock" { return lockScreen() }; if s == "showdesktop" { return dock("com.apple.showdesktop.awake") }; if s == "missioncontrol" { return dock("com.apple.expose.awake") }
  if !AXIsProcessTrusted() { return NOAX }
  if let m = MEDIA[s] { media(m); return "ok" }
  if s == "hangul" { return nextKeyboard() }; if s == "hanja" { return keys("alt+enter") }
  if s.hasPrefix("tile"), ["left", "right", "top", "bottom", "full", "center"].contains(String(s.dropFirst(4))) { return tileFront(String(s.dropFirst(4))) }
  var mods = [(CGKeyCode, CGEventFlags)](), plain = [CGKeyCode]()
  for t0 in s.split(separator: "+") { var t = t0.trimmingCharacters(in: .whitespaces); if t == "win" { t = "cmd" }; if let m = MODS[t] { mods.append(m) } else if let k = VK[t] { plain.append(k) } else { return "unknown key \(t)" } }
  if mods.isEmpty && plain.isEmpty { return "no key" }
  var f: CGEventFlags = []
  for m in mods { f.insert(m.1); press(m.0, true, f) }
  for k in plain { press(k, true, f) }; for k in plain.reversed() { press(k, false, f) }
  for m in mods.reversed() { f.remove(m.1); press(m.0, false, f) }
  return "ok"
}
func typeText(_ t: String) -> String {
  if !AXIsProcessTrusted() { return NOAX }
  for c in t.replacingOccurrences(of: "\r\n", with: "\n") {
    if c == "\n" { _ = keys("enter"); nap(8); continue }; if c == "\t" { _ = keys("tab"); continue }
    // a whole character at a time, so the parts of an emoji stay together
    let u = Array(String(c).utf16)
    for down in [true, false] { guard let e = CGEvent(keyboardEventSource: typing, virtualKey: 0, keyDown: down) else { return "error: event" }; e.flags = []; e.keyboardSetUnicodeString(stringLength: u.count, unicodeString: u); e.post(tap: .cghidEventTap) }
    nap(3)
  }
  return "ok"
}
// A Korean syllable grows by replacing it: backspace + new syllable. Excel's auto-complete would swallow that backspace, so a dot first takes the place of its suggestion.
func live(_ s: String) -> String {
  let p = s.components(separatedBy: "\t"); guard p.count == 2, var n = Int(p[0]), let d = Data(base64Encoded: p[1]) else { return "?" }; let t = String(decoding: d, as: UTF8.self)
  if n > 0, !t.isEmpty, frontApp()?.bundleIdentifier?.lowercased() == "com.microsoft.excel" { _ = typeText("."); n += 1 }
  for _ in 0..<n { let r = keys("backspace"); if r != "ok" { return r }; if n > 8 { nap(1) } }
  return t.isEmpty ? "ok" : typeText(t)
}
let mouse = Mouse()
func move(_ dx: Int, _ dy: Int) {
  let o = pointer(); var p = CGPoint(x: o.x + Double(dx), y: o.y + Double(dy)); let l = displays().map(CGDisplayBounds)
  if !l.contains(where: { $0.contains(p) }), let b = l.first(where: { $0.contains(o) }) ?? l.first { p.x = max(b.minX, min(b.maxX - 1, p.x)); p.y = max(b.minY, min(b.maxY - 1, p.y)) }
  mouse.move(p, dx: dx, dy: dy)
}
func button(_ b: String) -> String {
  if !AXIsProcessTrusted() { return NOAX }
  let p = pointer(); switch b { case "l": mouse.click(p); case "r": mouse.right(p); case "m": mouse.middle(p); case "ld": mouse.down(p); case "lu": mouse.up(p); default: return "?" }; return "ok"
}

// ---- windows ----
func area(_ pos: String, _ a: CGRect) -> CGRect {
  switch pos {
  case "left": return CGRect(x: a.minX, y: a.minY, width: (a.width / 2).rounded(), height: a.height)
  case "right": let w = (a.width / 2).rounded(); return CGRect(x: a.maxX - w, y: a.minY, width: w, height: a.height)
  case "top": return CGRect(x: a.minX, y: a.minY, width: a.width, height: (a.height / 2).rounded())
  case "bottom": let h = (a.height / 2).rounded(); return CGRect(x: a.minX, y: a.maxY - h, width: a.width, height: h)
  case "full": return a
  default: let w = (a.width * 2 / 3).rounded(), h = (a.height * 0.8).rounded(); return CGRect(x: a.minX + ((a.width - w) / 2).rounded(), y: a.minY + ((a.height - h) / 2).rounded(), width: w, height: h)
  }
}
func put(_ w: AXUIElement, _ r: CGRect) {
  for _ in 0..<2 { axMove(w, r.origin); axResize(w, r.size); axMove(w, r.origin); nap(60) }
  // a window that cannot become that small must still stay on the screen
  if let f = axFrame(w), let d = displays().map(CGDisplayBounds).first(where: { $0.contains(r.origin) }), f.maxX > d.maxX { axMove(w, CGPoint(x: max(d.minX, d.maxX - f.width), y: f.minY)) }
}
func frontWindow() -> AXUIElement? { frontApp().flatMap { a in let e = axApp(a.processIdentifier); return axElement(e, kAXFocusedWindowAttribute) ?? axElement(e, kAXMainWindowAttribute) } }
func tileFront(_ pos: String) -> String {
  guard let w = frontWindow(), let f = axFrame(w) else { return "no window" }
  let c = CGPoint(x: f.midX, y: f.midY), d = displays().first { CGDisplayBounds($0).contains(c) } ?? CGMainDisplayID()
  put(w, area(pos, workArea(d))); return "ok"
}
var before = Set<CGWindowID>(), beforeFront: CGWindowID = 0
func remember() { before = Set(windows(all: true).map(\.id)); beforeFront = frontWindow().map(axNumber) ?? 0 }
// a splash screen that closes right away does not count: place the window that follows it
func place(_ pos: String) -> String {
  if !AXIsProcessTrusted() { return NOAX }
  let t0 = secs()
  while true {
    guard let w = nextWindow(t0) else { return "no window" }
    nap(250); before.insert(axNumber(w))
    if axValue(w, kAXMinimizedAttribute) as? Bool == true { AXUIElementSetAttributeValue(w, kAXMinimizedAttribute as CFString, kCFBooleanFalse); nap(300) }
    put(w, area(pos, workArea(CGMainDisplayID())))
    for _ in 0..<12 { if axFrame(w) == nil { break }; nap(100) }
    if axFrame(w) != nil || secs() - t0 > 10 { return "ok" }
  }
}
func nextWindow(_ t0: Double) -> AXUIElement? {
  while secs() - t0 < 10 {
    nap(100)
    for w in windows() where !before.contains(w.id) { if let e = axWindow(w), axOrdinary(e) { return e } }
    if let f = frontWindow(), axOrdinary(f) { let t = secs() - t0; if t > 1.2 && axNumber(f) != beforeFront || t > 4 { return f } }
  }
  return nil
}
var lastFront = ""
func watch() {
  guard let a = NSWorkspace.shared.frontmostApplication, a.activationPolicy == .regular, let id = a.bundleIdentifier?.lowercased(), id != lastFront else { return }
  // the desktop is not "another program"
  if id == "com.apple.finder", !windows().contains(where: { $0.pid == a.processIdentifier }) { return }
  lastFront = id; out("!\(id)\t\((a.localizedName ?? "").replacingOccurrences(of: "\n", with: " "))")
}

// ---- Mac status ----
var cpuWas = [UInt32](), netWas = (rx: UInt64(0), tx: UInt64(0), at: 0.0)
func cpu() -> Int {
  var i = host_cpu_load_info(), n = mach_msg_type_number_t(MemoryLayout<host_cpu_load_info>.size / MemoryLayout<integer_t>.size)
  let r = withUnsafeMutablePointer(to: &i) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(n)) { host_statistics(mach_host_self(), HOST_CPU_LOAD_INFO, $0, &n) } }
  guard r == KERN_SUCCESS else { return 0 }
  let t = [i.cpu_ticks.0, i.cpu_ticks.1, i.cpu_ticks.2, i.cpu_ticks.3]; defer { cpuWas = t }; guard cpuWas.count == 4 else { return 0 }
  let d = zip(t, cpuWas).map { Double($0 &- $1) }, all = d.reduce(0, +); return all > 0 ? Int((100 - 100 * d[2] / all).rounded()) : 0
}
func memory() -> Int { // like "memory used" in Activity Monitor
  var v = vm_statistics64(), n = mach_msg_type_number_t(MemoryLayout<vm_statistics64>.size / MemoryLayout<integer_t>.size)
  let r = withUnsafeMutablePointer(to: &v) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(n)) { host_statistics64(mach_host_self(), HOST_VM_INFO64, $0, &n) } }
  guard r == KERN_SUCCESS else { return 0 }
  let used = Double(v.internal_page_count) - Double(v.purgeable_count) + Double(v.wire_count) + Double(v.compressor_page_count)
  return max(0, min(100, Int(used * Double(vm_kernel_page_size) / Double(ProcessInfo.processInfo.physicalMemory) * 100)))
}
func network() -> (UInt64, UInt64) { // real adapters only (en0, en1, ...), 64-bit counters
  var mib: [Int32] = [CTL_NET, PF_ROUTE, 0, 0, NET_RT_IFLIST2, 0], len = 0, rx: UInt64 = 0, tx: UInt64 = 0
  guard sysctl(&mib, 6, nil, &len, nil, 0) == 0 else { return (0, 0) }; var b = [UInt8](repeating: 0, count: len); guard sysctl(&mib, 6, &b, &len, nil, 0) == 0 else { return (0, 0) }
  b.withUnsafeBytes { r in var i = 0
    while i + MemoryLayout<if_msghdr>.size <= len { let h = r.loadUnaligned(fromByteOffset: i, as: if_msghdr.self); if h.ifm_msglen == 0 { break }
      if Int32(h.ifm_type) == RTM_IFINFO2, i + MemoryLayout<if_msghdr2>.size <= len { let m = r.loadUnaligned(fromByteOffset: i, as: if_msghdr2.self); var n = [CChar](repeating: 0, count: Int(IF_NAMESIZE))
        if if_indextoname(UInt32(m.ifm_index), &n) != nil, String(cString: n).hasPrefix("en") { rx += m.ifm_data.ifi_ibytes; tx += m.ifm_data.ifi_obytes } }
      i += Int(h.ifm_msglen) } }
  return (rx, tx)
}
func battery() -> (Int, Int, Int) { // percent or -1, plugged in, seconds left or -1
  guard let s = IOPSCopyPowerSourcesInfo()?.takeRetainedValue(), let l = IOPSCopyPowerSourcesList(s)?.takeRetainedValue() as? [CFTypeRef] else { return (-1, 1, -1) }
  for p in l { guard let d = IOPSGetPowerSourceDescription(s, p)?.takeUnretainedValue() as? [String: Any], d[kIOPSTypeKey] as? String == kIOPSInternalBatteryType, let c = d[kIOPSCurrentCapacityKey] as? Int, let m = d[kIOPSMaxCapacityKey] as? Int, m > 0 else { continue }
    let left = d[kIOPSTimeToEmptyKey] as? Int ?? -1; return (c * 100 / m, d[kIOPSPowerSourceStateKey] as? String == kIOPSACPowerValue ? 1 : 0, left > 0 ? left * 60 : -1) }
  return (-1, 1, -1)
}
func status() -> String {
  let b = battery(), n = network(), now = secs(), dt = max(0.1, now - netWas.at), first = netWas.at == 0
  let rx = first || n.0 < netWas.rx ? 0 : Int(Double(n.0 - netWas.rx) / dt), tx = first || n.1 < netWas.tx ? 0 : Int(Double(n.1 - netWas.tx) / dt); netWas = (n.0, n.1, now)
  let v = try? URL(fileURLWithPath: NSHomeDirectory()).resourceValues(forKeys: [.volumeTotalCapacityKey, .volumeAvailableCapacityForImportantUsageKey]), total = Double(v?.volumeTotalCapacity ?? 1), free = Double(v?.volumeAvailableCapacityForImportantUsage ?? 0)
  return json(["cpu": max(0, min(100, cpu())), "mem": memory(), "memGB": Int((Double(ProcessInfo.processInfo.physicalMemory) / 1073741824).rounded()), "bat": b.0, "ac": b.1, "life": b.2,
    "disk": max(0, min(100, Int(100 - 100 * free / total))), "free": Int(free / 1e9), "rx": rx, "tx": tx, "media": media() ?? NSNull()] as [String: Any])
}
// Now playing, from any app shown in Control Center. macOS answers this question only to its own programs, so a small script inside osascript asks.
final class Playing {
  private var p: Process?, i: FileHandle?, buf = Data(), lock = NSLock(), ready = DispatchSemaphore(value: 0), failed = 0
  private let script = """
  ObjC.import('Foundation');$.NSBundle.bundleWithPath('/System/Library/PrivateFrameworks/MediaRemote.framework/').load;
  const R=$.NSClassFromString('MRNowPlayingRequest'),F=$.NSFileHandle,rd=F.fileHandleWithStandardInput,wr=F.fileHandleWithStandardOutput,K='kMRMediaRemoteNowPlayingInfo';let was='';
  const text=(d,k)=>{const v=d.objectForKey(K+k);return v.isNil()?'':String(ObjC.unwrap(v.description))};
  for(;;){if(Number(rd.availableData.length)==0)break;let o=null;
    try{const it=R.localNowPlayingItem;if(!it.isNil()&&!it.nowPlayingInfo.isNil()){const d=it.nowPlayingInfo;o={title:text(d,'Title'),artist:text(d,'Artist'),album:text(d,'Album'),rate:Number(text(d,'PlaybackRate'))||0,art:''};
      const key=o.title+o.artist+o.album,a=d.objectForKey(K+'ArtworkData');if(!a.isNil()&&Number(a.length)<6000000){o.has=1;if(key!=was){o.art=ObjC.unwrap(a.base64EncodedStringWithOptions(0));was=key}}}}catch(e){o=null}
    wr.writeData($(JSON.stringify(o)+'\\n').dataUsingEncoding(4))}
  """
  private func start() {
    let t = Process(), a = Pipe(), b = Pipe(); t.executableURL = URL(fileURLWithPath: "/usr/bin/osascript"); t.arguments = ["-l", "JavaScript", "-e", script]; t.standardInput = a; t.standardOutput = b; t.standardError = FileHandle.nullDevice
    b.fileHandleForReading.readabilityHandler = { [weak self] h in let d = h.availableData; guard let s = self else { return }; if d.isEmpty { h.readabilityHandler = nil; return }; s.lock.lock(); s.buf.append(d); let full = d.contains(10); s.lock.unlock(); if full { s.ready.signal() } }
    do { try t.run(); p = t; i = a.fileHandleForWriting; buf = Data(); ready = DispatchSemaphore(value: 0) } catch { failed += 1 }
  }
  func ask() -> [String: Any]? {
    if failed > 3 { return nil }; if p?.isRunning != true { start() }
    guard let i, (try? i.write(contentsOf: Data([10]))) != nil, ready.wait(timeout: .now() + 2.5) == .success else { p?.terminate(); p = nil; failed += 1; return nil }
    lock.lock(); let d = buf; buf = Data(); lock.unlock(); failed = 0; return (try? JSONSerialization.jsonObject(with: d, options: [.fragmentsAllowed])) as? [String: Any]
  }
}
let playing = Playing(); var art = "", artKey = ""
func media() -> [String: Any]? {
  guard let m = playing.ask(), let t = m["title"] as? String, let a = m["artist"] as? String, !(t + a).isEmpty else { return nil }
  let key = t + "|" + a + "|" + (m["album"] as? String ?? "")
  if key != artKey { artKey = key; art = "" }
  if let b = m["art"] as? String, !b.isEmpty, let d = Data(base64Encoded: b), let im = NSImage(data: d) { art = onMain { picture(im, 240, 240, crop: true, jpeg: true) } }
  return ["title": t, "artist": a, "play": (m["rate"] as? Double ?? 0) > 0 ? 1 : 0, "key": key, "art": art]
}

// ---- Keynote and PowerPoint ----
struct Failed: Error { let text: String; init(_ t: String) { text = t } }
var compiled = [String: NSAppleScript]()
@discardableResult func script(_ app: String, _ body: String) throws -> NSAppleEventDescriptor {
  let s = "with timeout of 5 seconds\ntell application id \"\(app)\"\n\(body)\nend tell\nend timeout"
  return try onMain { () -> Result<NSAppleEventDescriptor, Error> in
    if compiled.count > 60 { compiled = [:] }
    guard let c = compiled[s] ?? NSAppleScript(source: s) else { return .failure(Failed("script")) }; compiled[s] = c; var e: NSDictionary?; let r = c.executeAndReturnError(&e)
    if let e { return .failure(Failed(e[NSAppleScript.errorNumber] as? Int == -1743 ? "PadLink is not allowed in System Settings > Privacy & Security > Automation" : e[NSAppleScript.errorMessage] as? String ?? "script")) }
    return .success(r) }.get()
}
struct Deck { var app = "", show = false, black = false, n = 1, total = 0, name = "", notes = "", ids = [String]() }
let KEYNOTE = ["com.apple.Keynote", "com.apple.iWork.Keynote"], PPT = "com.microsoft.Powerpoint"
var blackout = false
func deck() throws -> Deck? {
  var found: Deck?, problem: Error?
  for app in [PPT] + KEYNOTE where runningApp(app) != nil { do { // asking an app that is not running would start it
    let r = try script(app, app == PPT ? """
      if (count of presentations) is 0 then return {0}
      set l to {}
      if (count of slide show windows) > 0 then
        set p to presentation of slide show window 1
        set v to slide show view of slide show window 1
        set st to slide state of v
        set b to 0
        if st is slide show state black screen then set b to 1
        set t to count of slides of p
        if st is slide show state done then
          set n to t + 1
        else
          set n to current show position of v
        end if
        set s to 1
      else
        set p to active presentation
        set t to count of slides of p
        set s to 0
        set b to 0
        set n to 1
        try
          set n to slide index of slide of view of active window
        end try
      end if
      set x to ""
      try
        if n ≤ t then set x to content of text range of text frame of place holder 2 of notes page of slide n of p
      end try
      return {1, s, n, t, name of p, x, b, slide ID of every slide of p}
      """ : """
      if (count of documents) is 0 then return {0}
      set d to front document
      set s to 0
      if playing then set s to 1
      set c to current slide of d
      return {1, s, slide number of c, count of slides of d, name of d, presenter notes of c}
      """)
    guard r.atIndex(1)?.int32Value == 1 else { continue }
    var d = Deck(app: app, show: r.atIndex(2)?.int32Value == 1, n: Int(r.atIndex(3)?.int32Value ?? 1), total: Int(r.atIndex(4)?.int32Value ?? 0), name: r.atIndex(5)?.stringValue ?? "", notes: r.atIndex(6)?.stringValue ?? "")
    if app == PPT { d.black = r.atIndex(7)?.int32Value == 1; if let l = r.atIndex(8), l.numberOfItems > 0 { d.ids = (1...l.numberOfItems).map { l.atIndex($0)?.stringValue ?? "" } } } else { if !d.show { blackout = false }; d.black = blackout }
    if d.show { return d }; if found == nil { found = d }
  } catch { problem = error } }
  if found == nil, let problem { throw problem }
  return found
}
// Pictures: the whole presentation is exported once, in the background, when the remote opens or the slides change
final class Slides: @unchecked Sendable {
  private var key = "", round = 0, files = [URL](), busy = false, tries = 0, retry = 0.0; private let lock = NSLock()
  private static func folder(_ app: String) -> URL { // Office may write only inside its own folder
    (app == PPT ? FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Group Containers/UBF8T346G9.Office") : FileManager.default.temporaryDirectory).appendingPathComponent("padlink-slides-\(getpid())") }
  func id(_ d: Deck, _ n: Int) -> String { n < 1 || n > d.total ? "" : "\(round)-\(d.ids.count >= n ? d.ids[n - 1] : String(n))" }
  func update(_ d: Deck) {
    lock.lock(); defer { lock.unlock() }; let k = [d.app, d.name, String(d.total), d.ids.joined(separator: ",")].joined(separator: "|")
    if k != key { if busy { return }; key = k; round += 1; files = []; tries = 0 } else if !files.isEmpty || tries > 5 || secs() < retry { return }
    if busy { return }; busy = true; tries += 1; let mine = round, dir = Self.folder(d.app).appendingPathComponent(String(round)), app = d.app
    DispatchQueue.global().async {
      let fm = FileManager.default; try? fm.removeItem(at: dir); try? fm.createDirectory(at: app == PPT ? dir.deletingLastPathComponent() : dir, withIntermediateDirectories: true)
      let t = Process(); t.executableURL = URL(fileURLWithPath: "/usr/bin/osascript"); t.standardOutput = FileHandle.nullDevice; t.standardError = FileHandle.nullDevice
      t.arguments = ["-e", "on run a", "-e", "with timeout of 180 seconds", "-e", "tell application id \"\(app)\"", "-e",
        app == PPT ? "save active presentation in (item 1 of a) as save as JPG" : "export front document to (POSIX file (item 1 of a)) as slide images with properties {image format:JPEG, compression factor:0.7, skipped slides:true}", "-e", "end tell", "-e", "end timeout", "-e", "end run", dir.path]
      try? t.run(); t.waitUntilExit()
      let num = { (u: URL) in Int(u.deletingPathExtension().lastPathComponent.split { !$0.isNumber }.last ?? "") ?? 0 }
      let l = ((fm.enumerator(at: dir, includingPropertiesForKeys: nil)?.allObjects as? [URL]) ?? []).filter { ["jpg", "jpeg"].contains($0.pathExtension.lowercased()) }.sorted { num($0) < num($1) }
      self.lock.lock(); if mine == self.round { self.files = l }; self.busy = false; self.retry = secs() + 10; self.lock.unlock()
    }
  }
  func picture(_ n: Int) -> String { lock.lock(); let l = files; lock.unlock(); guard n >= 1, n <= l.count, let im = NSImage(contentsOf: l[n - 1]) else { return "" }
    return onMain { PadLinkTool.jpeg(im) } }
  func clean() { for a in [PPT, KEYNOTE[0]] { let f = Self.folder(a); if FileManager.default.fileExists(atPath: f.path) { try? FileManager.default.removeItem(at: f) } } }
}
enum PadLinkTool { static func jpeg(_ im: NSImage) -> String { let k = min(960 / im.size.width, 720 / im.size.height); return picture(im, Int(im.size.width * k), Int(im.size.height * k), jpeg: true) } }
let slides = Slides()
func talk() throws -> String {
  guard let d = try deck() else { return "{\"on\":0}" }; slides.update(d)
  return json(["on": 1, "show": d.show ? 1 : 0, "black": d.black ? 1 : 0, "n": d.n, "total": d.total, "name": d.name, "id": slides.id(d, d.n), "nid": slides.id(d, d.n + 1), "notes": d.notes.replacingOccurrences(of: "\r", with: "\n").replacingOccurrences(of: "\u{0B}", with: "\n")] as [String: Any])
}
func show(_ c: String) throws -> String {
  guard let d = try deck() else { // PDF, web slides
    let preview = frontApp()?.bundleIdentifier == "com.apple.Preview"
    return keys(c == "next" ? "pagedown" : c == "prev" ? "pageup" : c == "end" ? "esc" : c == "black" ? "b" : preview ? "cmd+shift+f" : "cmd+enter")
  }
  let ppt = d.app == PPT, view = "slide show view of slide show window 1"
  func front() { onMain { _ = runningApp(d.app)?.activate() }; nap(250) }
  if d.show {
    switch c {
    case "next": try script(d.app, ppt ? "go to next slide \(view)" : "show next")
    case "prev": try script(d.app, ppt ? "go to previous slide \(view)" : "show previous")
    case "end": try script(d.app, ppt ? "exit slide show \(view)" : "stop front document")
    case "black":
      if ppt { try script(d.app, "set slide state of \(view) to slide show state \(d.black ? "running" : "black screen")") }
      else { front(); let r = keys("b"); if r != "ok" { return r }; blackout.toggle() }
    default: return "already showing"
    }
    return "ok"
  }
  switch c {
  case "start", "here":
    let here = c == "here"
    if ppt { front(); return keys(here ? "cmd+enter" : "cmd+shift+enter") }
    // Keynote answers only after the show is up, which can take long: look for the show instead of waiting for the answer
    try script(d.app, "activate\nset s to \(here ? "current slide" : "slide 1") of front document\nignoring application responses\nstart front document from s\nend ignoring")
    for _ in 0..<40 { nap(250); if (try? script(d.app, "return playing"))?.booleanValue == true { return "ok" } }; return "error: the show did not start"
  case "next", "prev":
    let n = d.n + (c == "next" ? 1 : -1); guard n >= 1, n <= d.total else { return "ok" }
    try script(d.app, ppt ? "go to slide (view of active window) number \(n)" : "set current slide of front document to slide \(n) of front document"); return "ok"
  default: return "no show"
  }
}

// ---- opening things ----
func open(_ urls: [URL], app: URL? = nil, args: [String] = []) -> String {
  let c = NSWorkspace.OpenConfiguration(), done = DispatchSemaphore(value: 0), r = Box("error: no answer"); c.arguments = args; c.activates = true
  let end: @Sendable (NSRunningApplication?, Error?) -> Void = { _, e in r.v = e.map { "error: \($0.localizedDescription)" } ?? "ok"; done.signal() }
  if let app { NSWorkspace.shared.openApplication(at: app, configuration: c, completionHandler: end) } else { NSWorkspace.shared.open(urls[0], configuration: c, completionHandler: end) }
  return done.wait(timeout: .now() + 15) == .success ? r.v : "ok"
}
final class Box: @unchecked Sendable { var v: String; init(_ v: String) { self.v = v } }
func words(_ s: String) -> [String] { // "two words" stay together
  var l = [String](), w = "", q: Character?, any = false
  for c in s { if let k = q { if c == k { q = nil } else { w.append(c) } } else if c == "\"" || c == "'" { q = c; any = true } else if c == " " { if any || !w.isEmpty { l.append(w) }; w = ""; any = false } else { w.append(c) } }
  if any || !w.isEmpty { l.append(w) }; return l
}
func run(_ path: String, _ args: String) -> String {
  var p = path; for (k, v) in ProcessInfo.processInfo.environment { p = p.replacingOccurrences(of: "${\(k)}", with: v) }
  p = (p as NSString).expandingTildeInPath; var dir: ObjCBool = false; guard p.hasPrefix("/"), FileManager.default.fileExists(atPath: p, isDirectory: &dir) else { return "error: not found: \(path)" }
  let u = URL(fileURLWithPath: p), a = words(args)
  if p.hasSuffix(".app") { return open([], app: u, args: a) }
  if !dir.boolValue, FileManager.default.isExecutableFile(atPath: p), !a.isEmpty || ["", "sh", "py", "rb", "pl"].contains(u.pathExtension) { // a program without windows
    let t = Process(); t.executableURL = u; t.arguments = a; t.currentDirectoryURL = u.deletingLastPathComponent(); t.standardInput = FileHandle.nullDevice; t.standardOutput = FileHandle.nullDevice; t.standardError = FileHandle.nullDevice
    do { try t.run(); return "ok" } catch { return "error: \(error.localizedDescription)" } }
  return open([u])
}

// ---- keychain ----
func secret(_ op: String, _ account: String) -> Int32 {
  let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "PadLink Mail", kSecAttrAccount as String: account]
  switch op {
  case "set": let d = FileHandle.standardInput.readDataToEndOfFile(); SecItemDelete(q as CFDictionary); return SecItemAdd(q.merging([kSecValueData as String: d, kSecAttrLabel as String: "PadLink Mail"]) { $1 } as CFDictionary, nil) == errSecSuccess ? 0 : 1
  case "get": var r: CFTypeRef?; guard SecItemCopyMatching(q.merging([kSecReturnData as String: true]) { $1 } as CFDictionary, &r) == errSecSuccess, let d = r as? Data else { return 1 }; FileHandle.standardOutput.write(d); return 0
  case "del": let s = SecItemDelete(q as CFDictionary); return s == errSecSuccess || s == errSecItemNotFound ? 0 : 1
  default: return 2 }
}

func answer(_ l: String) -> String? {
  let k = l.first!, a = String(l.dropFirst(2)); func text() -> String { Data(base64Encoded: a).map { String(decoding: $0, as: UTF8.self) } ?? "" }
  switch k {
  case "M", "W":
    let p = a.split(separator: ",").compactMap { Int($0) }; guard p.count == 2 else { return nil }
    if k == "M" { move(p[0], p[1]) } else { mouse.scroll(-p[0] / 2, p[1] / 2) }; return nil // the page counts 120 per wheel notch, and to the right
  case "C": return button(a); case "K": return keys(a); case "T": return typeText(text()); case "B": return live(a); case "P": return place(a); case "I": return icon(a); case "S": return status()
  case "O": return (try? talk()) ?? "{\"on\":0}"; case "E": return slides.picture(Int(a) ?? 0)
  case "X": do { return try show(a) } catch { return "error: " + ((error as? Failed)?.text ?? "\(error)") }
  case "A": remember(); guard let u = appURL(a) else { return "error: app not found: \(a)" }; return open([], app: u)
  case "U": guard a.hasPrefix("https://") || a.hasPrefix("http://"), let u = URL(string: a) ?? a.addingPercentEncoding(withAllowedCharacters: .urlFragmentAllowed).flatMap(URL.init) else { return "only http/https" }; remember(); return open([u])
  case "R": remember(); let p = a.components(separatedBy: "\t"); return run(p[0], p.count > 1 ? p[1] : "")
  case "Q": return json(["ax": AXIsProcessTrusted() ? 1 : 0, "screen": CGPreflightScreenCaptureAccess() ? 1 : 0])
  default: return "?" }
}

@main enum Main { static func main() {
  let v = Array(CommandLine.arguments.dropFirst()); signal(SIGPIPE, SIG_IGN)
  if v.count == 2, v[0] == "apps" { do { try apps(v[1]); exit(0) } catch { exit(1) } }
  if v.count == 3, v[0] == "secret" { exit(secret(v[1], v[2])) }
  guard v.first == "serve" else { print("PadTool serve [watch] | apps <file> | secret set|get|del <account>"); exit(1) }
  NSApplication.shared.setActivationPolicy(.prohibited)
  let busy = ProcessInfo.processInfo.beginActivity(options: [.userInitiatedAllowingIdleSystemSleep, .latencyCritical], reason: "iPad input")
  if v.contains("watch") { let t = Timer(timeInterval: 0.25, repeats: true) { _ in watch() }; RunLoop.main.add(t, forMode: .common) }
  Thread.detachNewThread {
    while let l = readLine() { if l.isEmpty { continue }; autoreleasepool { if let r = answer(l) { out("=" + r.replacingOccurrences(of: "\r", with: " ").replacingOccurrences(of: "\n", with: " ")) } } }
    mouse.up(pointer()); slides.clean(); exit(0)
  }
  withExtendedLifetime(busy) { NSApplication.shared.run() }
} }
