// PadLink helper: adds a virtual monitor, captures it (ScreenCaptureKit), emits JPEG tiles + cursor, turns touches into mouse input.
//   PadHelper <width> <height> [nofollow] [light] [fast]      size in pixels; the monitor is a Retina one, so it looks half as large
// stdout: [u32 LE length][type byte][payload]   stdin: text lines (G credit, R repaint, T touches, Q quit)
// The monitor exists only as long as this process runs. Exit code 2: no monitor, 3: screen recording is not allowed, 4: no pictures from macOS.
import AppKit
import ImageIO
@preconcurrency import ScreenCaptureKit
import UniformTypeIdentifiers

// ---------- output ----------
let outLock = NSLock()
func emit(_ type: Character, _ s: String) {
  let p = Array(s.utf8), n = UInt32(p.count + 1)
  var b = [UInt8(n & 255), UInt8(n >> 8 & 255), UInt8(n >> 16 & 255), UInt8(n >> 24), type.asciiValue!]; b += p
  outLock.lock(); defer { outLock.unlock() }
  b.withUnsafeBytes { r in var i = 0; while i < r.count { let k = write(1, r.baseAddress! + i, r.count - i); if k <= 0 { exit(0) }; i += k } }
}
func log(_ s: String) { emit("L", String(s.map { $0.isASCII ? $0 : "?" })) }
func secs() -> Double { ProcessInfo.processInfo.systemUptime }

// ---------- monitor ----------
var monitor: CGVirtualDisplay?, display: CGDirectDisplayID = 0, scale = 2.0 // pixels per point
func attach(_ w: Int, _ h: Int) -> Bool {
  let d = CGVirtualDisplayDescriptor()
  d.name = "PadLink"; d.vendorID = 0x504C; d.productID = 1; d.serialNum = 1 // always the same, so macOS remembers where the user put it
  d.maxPixelsWide = UInt32(w); d.maxPixelsHigh = UInt32(h); d.queue = .main
  d.sizeInMillimeters = CGSize(width: Double(w) / 264 * 25.4, height: Double(h) / 264 * 25.4)
  guard let v = CGVirtualDisplay(descriptor: d) else { return false }
  let s = CGVirtualDisplaySettings(); s.hiDPI = 1; s.modes = [CGVirtualDisplayMode(width: UInt32(w / 2), height: UInt32(h / 2), refreshRate: 60)]
  guard v.apply(s), v.displayID != 0 else { return false }
  monitor = v; display = v.displayID
  for _ in 0..<40 { if displays().contains(display) { break }; RunLoop.main.run(until: Date() + 0.05) }
  if CGDisplayIsInMirrorSet(display) != 0 { // it should extend the desktop, never repeat it
    var c: CGDisplayConfigRef?
    if CGBeginDisplayConfiguration(&c) == .success { CGConfigureDisplayMirrorOfDisplay(c, display, kCGNullDirectDisplay); CGCompleteDisplayConfiguration(c, .forSession) }
  }
  // macOS may start with the mode it remembers from another iPad position, or with one that makes everything tiny.
  // The change takes a moment, and asking again too early cancels it. Saved for good: the next start then has the right mode at once.
  var good = 0, ask = 0.0; let until = secs() + 10
  while good < 6 && secs() < until {
    let cur = CGDisplayCopyDisplayMode(display)
    if cur?.width == w / 2 && cur?.pixelWidth == w { good += 1 } else {
      good = 0
      let all = CGDisplayCopyAllDisplayModes(display, [kCGDisplayShowDuplicateLowResolutionModes: true] as CFDictionary) as? [CGDisplayMode] ?? []
      if secs() >= ask, let m = all.first(where: { $0.width == w / 2 && $0.height == h / 2 && $0.pixelWidth == w }) {
        var c: CGDisplayConfigRef?
        if CGBeginDisplayConfiguration(&c) == .success { CGConfigureDisplayWithDisplayMode(c, display, m, nil); CGCompleteDisplayConfiguration(c, .permanently) }
        ask = secs() + 2.5
      }
    }
    RunLoop.main.run(until: Date() + 0.05)
  }
  let b = CGDisplayBounds(display); scale = Double(w) / max(1, b.width)
  log("monitor \(Int(b.width))x\(Int(b.height)) points, \(w)x\(h) pixels")
  return displays().contains(display)
}

// ---------- capture ----------
struct Cells { var x, y, w, h: Int }
final class Capture: NSObject, SCStreamOutput, SCStreamDelegate, @unchecked Sendable {
  let W: Int, H: Int, CS = 64, cw: Int, ch: Int, light: Bool
  let q = DispatchQueue(label: "capture", qos: .userInteractive)
  let last: UnsafeMutablePointer<UInt32>
  var dirty: [Bool], soft: [Bool], credit = 1, seq = 0, fastDiv: Int, ready = false, stream: SCStream?, timer: DispatchSourceTimer?, tries = 0
  // light = Wi-Fi: moving parts are sent small, and sharpened when they stop. fast = smaller and rougher while moving:
  // on an iPad 3 the time per picture follows its size in bytes (full page of text: about 100 ms, fast 70 ms)
  let qFast: Double, qSharp = 0.88, fast: Bool
  // per cell: when it last changed, and whether it keeps changing. A part that rests is sharpened even while another one moves
  var moved: [Double], busy: [Bool], turn = false, big = 0.0, few = false // big: when a large part last moved
  // the newest picture is only compared once something can be sent; rows = reported as changed since the last look
  var held: CVPixelBuffer?, heldAt = 0.0, rows: [Bool], fresh = false, partly = false

  init(_ w: Int, _ h: Int, light: Bool, fast: Bool) {
    W = w; H = h; cw = (w + 63) / 64; ch = (h + 63) / 64; self.light = light; self.fast = fast; qFast = fast ? 0.20 : 0.40; fastDiv = fast ? 3 : 2
    last = .allocate(capacity: w * h); last.initialize(repeating: 0, count: w * h)
    dirty = Array(repeating: true, count: cw * ch); soft = Array(repeating: false, count: cw * ch); moved = Array(repeating: 0, count: cw * ch); busy = soft; rows = Array(repeating: true, count: ch)
  }
  func start() {
    emit("D", "\(W),\(H)")
    let t = DispatchSource.makeTimerSource(queue: q); t.schedule(deadline: .now() + 0.05, repeating: 0.03); t.setEventHandler { self.pump() }; t.resume(); timer = t
    q.async { self.open() }
  }
  func open() {
    tries += 1; let mine = tries
    // now and then macOS never answers the request to capture, and the iPad would stay black: ask again
    q.asyncAfter(deadline: .now() + 4) { if !self.ready, self.tries == mine { if mine > 4 { log("capture does not start"); exit(4) }; log("capture is late, trying again"); self.open() } }
    Task {
      do {
        var found: SCDisplay?
        for _ in 0..<30 { found = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true).displays.first { $0.displayID == display }; if found != nil { break }; try await Task.sleep(nanoseconds: 100_000_000) }
        guard let d = found else { throw NSError(domain: "no display", code: 0) }
        let c = SCStreamConfiguration()
        c.width = W; c.height = H; c.pixelFormat = kCVPixelFormatType_32BGRA; c.minimumFrameInterval = CMTime(value: 1, timescale: 60)
        c.queueDepth = 5; c.showsCursor = false; c.colorSpaceName = CGColorSpace.sRGB
        let s = SCStream(filter: SCContentFilter(display: d, excludingWindows: []), configuration: c, delegate: self)
        try s.addStreamOutput(self, type: .screen, sampleHandlerQueue: q)
        try await s.startCapture(); q.async { if self.tries == mine { self.stream = s } else { s.stopCapture { _ in } } }
      } catch {
        if !CGPreflightScreenCaptureAccess() { exit(3) }
        log("capture \((error as NSError).domain) \((error as NSError).code)"); q.async { if self.tries == mine { self.again() } }
      }
    }
  }
  func again() { q.asyncAfter(deadline: .now() + 0.5) { self.stream = nil; self.open() } }
  func stream(_ s: SCStream, didStopWithError e: Error) { log("capture restart \((e as NSError).code)"); again() }

  func stream(_ s: SCStream, didOutputSampleBuffer b: CMSampleBuffer, of t: SCStreamOutputType) {
    guard t == .screen, let px = b.imageBuffer else { return }
    report(b); held = px; heldAt = secs(); fresh = true
    ready = true; pump()
  }
  /// notes the rows of cells that macOS reports as changed; all of them if it does not say
  func report(_ b: CMSampleBuffer) {
    guard let a = (CMSampleBufferGetSampleAttachmentsArray(b, createIfNecessary: false) as? [[SCStreamFrameInfo: Any]])?.first, let l = a[.dirtyRects] as? [NSDictionary] else { rows = Array(repeating: true, count: ch); return }
    partly = true
    for v in l { if let r = CGRect(dictionaryRepresentation: v) {
      let y0 = max(0, Int(r.minY) / CS), y1 = min(ch - 1, Int(r.maxY) / CS); if y0 <= y1 { for y in y0...y1 { rows[y] = true } } } else { rows = Array(repeating: true, count: ch) } }
  }
  // the reported changes are often larger than the real ones: compare, so that only real changes are sent
  func compare(_ px: CVPixelBuffer, all: Bool) {
    let look = (0..<ch).filter { all || rows[$0] }; rows = Array(repeating: false, count: ch)
    guard CVPixelBufferLockBaseAddress(px, .readOnly) == kCVReturnSuccess else { return }
    defer { CVPixelBufferUnlockBaseAddress(px, .readOnly) }
    guard CVPixelBufferGetWidth(px) >= W, CVPixelBufferGetHeight(px) >= H, let base = CVPixelBufferGetBaseAddress(px) else { return }
    let pitch = CVPixelBufferGetBytesPerRow(px), hit = UnsafeMutablePointer<Bool>.allocate(capacity: cw * ch); hit.initialize(repeating: false, count: cw * ch); defer { hit.deallocate() }
    let parts = few ? min(1, look.count) : min(4, look.count) // waking threads costs more than comparing, as long as little changes
    DispatchQueue.concurrentPerform(iterations: parts) { i in
      for k in stride(from: i, to: look.count, by: parts) { let cy = look[k]
        for y in cy * CS..<min(H, (cy + 1) * CS) {
          let s = base + y * pitch, d = UnsafeMutableRawPointer(last + y * W)
          if memcmp(s, d, W * 4) == 0 { continue }
          for cx in 0..<cw { let o = cx * CS * 4, n = min(W - cx * CS, CS) * 4; if memcmp(s + o, d + o, n) != 0 { memcpy(d + o, s + o, n); hit[cy * cw + cx] = true } }
        }
      }
    }
    let now = secs()
    for i in 0..<cw * ch where hit[i] { dirty[i] = true; busy[i] = now - moved[i] < 0.25; moved[i] = now }
    few = (0..<cw * ch).reduce(0) { $0 + (hit[$1] ? 1 : 0) } <= cw
  }
  func grant() { q.async { self.credit += 1; self.pump() } }
  func repaint() { q.async { self.dirty = Array(repeating: true, count: self.cw * self.ch); self.pump() } }
  func pump() {
    guard ready, credit > 0 else { return }
    if fresh, let px = held { fresh = false; compare(px, all: false) }
    let now = secs(), any = dirty.contains(true)
    // pictures can be skipped while this is busy: once it is calm, look at the whole last one
    if !any, partly, let px = held, now - heldAt > 0.1 { partly = false; compare(px, all: true); if dirty.contains(true) { return pump() } }
    // sharpen in small pieces; while something else moves, in turn with it. A large movement goes first
    let calm = now - big > 0.2, wait = calm ? 0.12 : 0.35, rest = soft.indices.map { soft[$0] && !dirty[$0] && now - moved[$0] > wait }
    if rest.contains(true), !any || turn { turn = false; send(rest, allowHalf: false, maxCells: cw * ch / (!calm ? 48 : any ? 24 : fast ? 16 : 8)) }
    else if any { turn = true; send(dirty, allowHalf: true, maxCells: .max) }
  }
  /// merge marked cells into rectangles; stops after maxCells
  func rects(_ a: [Bool], _ maxCells: Int) -> [Cells] {
    var l = [Cells](), u = a, used = 0
    for y in 0..<ch { for x in 0..<cw where u[y * cw + x] {
      if used >= maxCells { return l }
      var w = 1, h = 1
      while x + w < cw, u[y * cw + x + w] { w += 1 }
      while y + h < ch, used + w * (h + 1) <= max(maxCells, w), (0..<w).allSatisfy({ u[(y + h) * cw + x + $0] }) { h += 1 }
      for j in 0..<h { for i in 0..<w { u[(y + j) * cw + x + i] = false } }
      used += w * h; l.append(Cells(x: x, y: y, w: w, h: h))
    } }
    return l
  }
  func send(_ a: [Bool], allowHalf: Bool, maxCells: Int) {
    // a line of text that changes once goes out sharp at once; what keeps changing is sent small
    let n = a.reduce(0) { $0 + ($1 ? 1 : 0) },
      once = n <= cw && a.indices.reduce(0) { $0 + (a[$1] && busy[$1] ? 1 : 0) } <= 3,
      half = allowHalf && n > (light ? 3 : cw * ch / 6) && !once, quality = half ? qFast : qSharp, dv = half ? fastDiv : 1, t0 = secs()
    if half, n > cw { big = t0 }
    var cells = rects(a, maxCells)
    if cells.count > 6 {
      let x0 = cells.map(\.x).min()!, y0 = cells.map(\.y).min()!, x1 = cells.map { $0.x + $0.w }.max()!, y1 = cells.map { $0.y + $0.h }.max()!
      if (x1 - x0) * (y1 - y0) <= n * 2 { cells = [Cells(x: x0, y: y0, w: x1 - x0, h: y1 - y0)] }
    }
    var o = [String](repeating: "", count: cells.count)
    o.withUnsafeMutableBufferPointer { p in
      let out = UncheckedBox(p)
      DispatchQueue.concurrentPerform(iterations: cells.count) { i in
        let c = cells[i], x = c.x * CS, y = c.y * CS, w = min(W, (c.x + c.w) * CS) - x, h = min(H, (c.y + c.h) * CS) - y
        out.v[i] = "[\(x),\(y),\(w),\(h),'\(jpeg(x, y, w, h, dv, quality))']"
      }
    }
    for c in cells { for y in c.y..<c.y + c.h { for x in c.x..<c.x + c.w { let i = y * cw + x; dirty[i] = false; soft[i] = half; if half { moved[i] = t0 } } } } // also those only caught between moving ones: no flicker
    credit -= 1; seq += 1
    if half { let len = o.reduce(0) { $0 + $1.utf8.count }; if fastDiv == 2, len > 70000 { fastDiv = 3 } else if !fast, fastDiv == 3, len < 24000 { fastDiv = 2 } } // keep big frames light for the 2012 CPU
    emit("F", "F(\(seq),[\(o.joined(separator: ","))])//\(Int((secs() - t0) * 1000))/\(dv)")
  }
  func jpeg(_ x0: Int, _ y0: Int, _ w0: Int, _ h0: Int, _ dv: Int, _ quality: Double) -> String {
    let w = (w0 + dv - 1) / dv, h = (h0 + dv - 1) / dv, px = UnsafeMutablePointer<UInt32>.allocate(capacity: w * h)
    defer { px.deallocate() }
    if dv == 1 { for y in 0..<h { memcpy(px + y * w, last + (y0 + y) * W + x0, w * 4) } }
    else { // average of dv x dv pixels
      let k = UInt32(dv * dv), m = (65536 + k / 2) / k
      for y in 0..<h { let d = px + y * w
        for x in 0..<w { var r: UInt32 = 0, g: UInt32 = 0, b: UInt32 = 0
          for j in 0..<dv { let s = last + min(y0 + y * dv + j, H - 1) * W + x0
            for i in 0..<dv { let p = s[min(x * dv + i, w0 - 1)]; r &+= p >> 16 & 255; g &+= p >> 8 & 255; b &+= p & 255 } }
          d[x] = min(255, (r &* m &+ 32768) >> 16) << 16 | min(255, (g &* m &+ 32768) >> 16) << 8 | min(255, (b &* m &+ 32768) >> 16) } }
    }
    let info = CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue), data = NSMutableData()
    guard let p = CGDataProvider(data: Data(bytesNoCopy: px, count: w * h * 4, deallocator: .none) as CFData),
          let im = CGImage(width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: info, provider: p, decode: nil, shouldInterpolate: false, intent: .defaultIntent),
          let d = CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil) else { return "" }
    CGImageDestinationAddImage(d, im, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
    return CGImageDestinationFinalize(d) ? (data as Data).base64EncodedString() : ""
  }
}
struct UncheckedBox<T>: @unchecked Sendable { var v: T; init(_ v: T) { self.v = v } }

// ---------- cursor ----------
var bounds: CGRect { CGDisplayBounds(display) }
// macOS moves the Dock to the display whose last row the pointer is pushed against. The Dock belongs on the Mac, so that row
// is kept free, unless another display lies below and the pointer has to pass.
func dockEdge(_ p: CGPoint, _ b: CGRect) -> CGPoint? {
  guard b.contains(p), p.y > b.maxY - 2 else { return nil }
  var n: UInt32 = 0; CGGetDisplaysWithPoint(CGPoint(x: p.x, y: b.maxY + 1), 0, nil, &n)
  return n == 0 ? CGPoint(x: p.x, y: b.maxY - 3) : nil
}
// has to happen before macOS sees the movement: putting the pointer back afterwards is too late
var dockTap: CFMachPort?
func keepDock() {
  let types: [CGEventType] = [.mouseMoved, .leftMouseDragged, .rightMouseDragged, .otherMouseDragged]
  dockTap = CGEvent.tapCreate(tap: .cghidEventTap, place: .headInsertEventTap, options: .defaultTap, eventsOfInterest: types.reduce(0) { $0 | 1 << CGEventMask($1.rawValue) }, callback: { _, type, e, _ in
    if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput { if let t = dockTap { CGEvent.tapEnable(tap: t, enable: true) } }
    else if let q = dockEdge(e.location, bounds) { e.location = q; CGWarpMouseCursorPosition(q); CGAssociateMouseAndMouseCursorPosition(1) } // the last call: no pause after the jump
    return Unmanaged.passUnretained(e) }, userInfo: nil)
  guard let t = dockTap else { log("the Dock may move to the iPad: accessibility is not allowed"); return }
  CFRunLoopAddSource(CFRunLoopGetCurrent(), CFMachPortCreateRunLoopSource(nil, t, 0), .commonModes); CFRunLoopRun()
}
func shape(_ c: NSCursor) -> String? {
  let s = c.image.size, w = Int(s.width * scale), h = Int(s.height * scale)
  guard w > 0, h > 0, w <= 512, h <= 512, let b = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { return nil }
  NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: b)
  c.image.draw(in: NSRect(x: 0, y: 0, width: w, height: h)); NSGraphicsContext.restoreGraphicsState()
  guard let p = b.representation(using: .png, properties: [:]) else { return nil }
  return "S('\(p.base64EncodedString())',\(w),\(h),\(Int(c.hotSpot.x * scale)),\(Int(c.hotSpot.y * scale)))"
}
func cursorLoop() {
  typealias Seed = @convention(c) () -> Int32
  let seed = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CGSCurrentCursorSeed").map { unsafeBitCast($0, to: Seed.self) } // changes with every new cursor picture
  var lastSeed: Int32 = -1, lastPos = "", lastShape = "", tick = 0, was = false, b = bounds, still = 0
  while true {
    usleep(still > 160 ? 16000 : 6000); tick += 1; still += 1 // a pointer at rest is looked at less often
    autoreleasepool {
      if tick % 40 == 0 { b = bounds }
      let p = pointer(), down = CGEventSource.buttonState(.combinedSessionState, button: .left)
      if down, !was, !touch.recent { follow.arm(b.contains(p)) }; was = down
      // the pointer is where the finger was: hide it until the mouse moves
      let vis = b.contains(p) && !touch.owns(p)
      if vis { let n = seed?() ?? Int32(tick / 25); if n != lastSeed { lastSeed = n; if let c = NSCursor.currentSystem ?? Optional(NSCursor.arrow), let s = shape(c), s != lastShape { lastShape = s; emit("S", s) } } }
      let s = vis ? "C(\(Int((p.x - b.minX) * scale)),\(Int((p.y - b.minY) * scale)))" : "C(-1,-1)"
      if s != lastPos || down { still = 0 }
      if s != lastPos { lastPos = s; emit("C", s) }
    }
  }
}

// ---------- open new windows where the user tapped ----------
// Apps choose where a window opens (usually where the last one was). If the last tap or click was on the iPad,
// a window that appears shortly afterwards is moved there. A click on another monitor cancels it.
final class Follow: @unchecked Sendable {
  private let lock = NSLock(); private var armed = false, at = 0.0; var on = true
  func arm(_ b: Bool) { lock.lock(); armed = b; at = secs(); lock.unlock() }
  private func live() -> Double? { lock.lock(); defer { lock.unlock() }; return armed && secs() - at < 12 ? at : nil }
  func loop() {
    var born = [CGWindowID: Double](), known = Set(windows().map(\.id)); for w in windows(all: true) { born[w.id] = -1e9 }
    while on {
      usleep(live() == nil ? 500_000 : 150_000)
      autoreleasepool {
        let all = windows(all: true), now = secs(), ids = Set(all.map(\.id))
        for w in all where born[w.id] == nil { born[w.id] = now }
        born = born.filter { ids.contains($0.key) }; known.formIntersection(ids)
        for w in all where w.shown && known.insert(w.id).inserted {
          guard let t = live(), born[w.id]! > t - 0.6 else { continue } // made before the tap: an old window that came back
          DispatchQueue.global().async { for d in [60, 350, 900] { usleep(UInt32(d) * 1000); if self.live() == nil { return }; self.bring(w) } }
        }
      }
    }
  }
  private func bring(_ w: Win) {
    guard let e = axWindow(w), axOrdinary(e), let f = axFrame(e), !bounds.contains(CGPoint(x: f.midX, y: f.midY)) else { return }
    let a = workArea(display); axMove(e, CGPoint(x: a.minX + 20, y: a.minY + 20)); usleep(80_000)
    if f.width > a.width || f.height > a.height { axResize(e, CGSize(width: min(f.width, a.width), height: min(f.height, a.height))) }
    let s = axFrame(e)?.size ?? f.size
    axMove(e, CGPoint(x: a.minX + max(0, (a.width - s.width) / 2), y: a.minY + max(0, (a.height - s.height) / 2)))
    log("window -> iPad")
  }
}
let follow = Follow()

// ---------- touch ----------
// macOS has no touch input, so fingers become mouse input, close to what a touch screen does:
//   tap = click, one finger on something that scrolls = scroll, elsewhere = drag, hold then move = drag, hold = right click,
//   two fingers = scroll, two-finger tap = right click
final class Touch: @unchecked Sendable {
  private enum State { case idle, wait, held, drag, scroll, done }
  private let q = DispatchQueue(label: "touch", qos: .userInteractive), mouse = Mouse(), lock = NSLock()
  private var on = [Int: CGPoint](), st = State.idle, start = CGPoint.zero, center = CGPoint.zero, most = 0, gesture = 0, scrolls = false
  private var rx = 0.0, ry = 0.0, vx = 0.0, vy = 0.0, vt = 0.0, coast: DispatchSourceTimer?
  private var mine: CGPoint?, seen = -1e9
  var recent: Bool { lock.lock(); defer { lock.unlock() }; return secs() - seen < 0.7 }
  func owns(_ p: CGPoint) -> Bool { lock.lock(); defer { lock.unlock() }; guard let m = mine else { return false }; if hypot(m.x - p.x, m.y - p.y) < 1.5 || secs() - seen < 0.1 { return true }; mine = nil; return false }
  private func note(_ p: CGPoint) { lock.lock(); mine = p; seen = secs(); lock.unlock() }

  func input(_ s: String) { q.async { for e in s.split(separator: ";") { self.one(e.split(separator: ",")) } } }
  func stop() { q.sync { mouse.up(center); coast?.cancel() } }
  private func middle() -> CGPoint { let n = Double(max(1, on.count)); return CGPoint(x: on.values.map(\.x).reduce(0, +) / n, y: on.values.map(\.y).reduce(0, +) / n) }
  private func one(_ f: [Substring]) {
    guard let k = f.first, f.count > 1, let id = Int(f[1]) else { return }
    if k == "D" || k == "M" {
      guard f.count > 3, let x = Double(f[2]), let y = Double(f[3]) else { return }
      let b = bounds, at = CGPoint(x: b.minX + max(0, min(b.width - 1, x * b.width)), y: b.minY + max(0, min(b.height - 1, y * b.height))), p = dockEdge(at, b) ?? at
      if k == "D" { if on.count < 10 { on[id] = p; down(p) } } else if on[id] != nil { on[id] = p; moved() }
    } else if on.removeValue(forKey: id) != nil { if k == "X" { cancel() } else { lifted() } }
  }
  private func down(_ p: CGPoint) {
    coast?.cancel(); coast = nil; follow.arm(true)
    if on.count == 1 {
      gesture += 1; most = 1; st = .wait; start = p; center = p; rx = 0; ry = 0; vx = 0; vy = 0; let g = gesture; scrolls = false
      // asked aside: an app that is busy must not hold up the finger
      DispatchQueue.global(qos: .userInteractive).async { let r = Touch.scrollable(p); self.q.async { if self.gesture == g { self.scrolls = r } } }
      q.asyncAfter(deadline: .now() + 0.5) { if self.gesture == g, self.st == .wait, self.most == 1 { self.st = .held } }
    } else { most = max(most, on.count); center = middle(); if st == .wait || st == .held { start = center; st = .wait } }
  }
  private func moved() {
    let p = middle(), far = hypot(p.x - start.x, p.y - start.y)
    switch st {
    case .wait where far > 7:
      if most > 1 || scrolls { st = .scroll; note(start); mouse.move(start); center = p; vt = secs() }
      else { st = .drag; mouse.down(start); drag(p) }
    case .held where far > 7: st = .drag; mouse.down(start); drag(p)
    case .drag: drag(p)
    case .scroll:
      let now = secs(), dt = max(0.004, now - vt), dx = p.x - center.x, dy = p.y - center.y; vt = now
      vx = vx * 0.6 + dx / dt * 0.4; vy = vy * 0.6 + dy / dt * 0.4; center = p; push(dx, dy)
    default: break
    }
  }
  private func drag(_ p: CGPoint) { let o = center; center = p; note(p); mouse.move(p, dx: Int(p.x - o.x), dy: Int(p.y - o.y)) }
  private func push(_ dx: Double, _ dy: Double) { rx += dx; ry += dy; let x = Int(rx), y = Int(ry); rx -= Double(x); ry -= Double(y); if x != 0 || y != 0 { mouse.scroll(x, y) } }
  private func lifted() {
    if !on.isEmpty { if st == .scroll { center = middle() }; return }
    switch st {
    case .wait: note(start); mouse.move(start); if most == 1 { mouse.click(start) } else if most == 2 { mouse.right(start) }
    case .held: note(start); mouse.move(start); mouse.right(start)
    case .drag: note(center); mouse.up(center)
    case .scroll: if secs() - vt < 0.08, hypot(vx, vy) > 150 { glide() }
    default: break
    }
    st = .idle
  }
  private func cancel() { if st == .drag { mouse.up(center) }; st = on.isEmpty ? .idle : .done }
  // a flick keeps rolling for a moment
  private func glide() {
    let t = DispatchSource.makeTimerSource(queue: q); t.schedule(deadline: .now() + 0.016, repeating: 0.016)
    vx = max(-4000, min(4000, vx)); vy = max(-4000, min(4000, vy))
    t.setEventHandler { self.vx *= 0.95; self.vy *= 0.95; if hypot(self.vx, self.vy) < 20 { self.coast?.cancel(); self.coast = nil } else { self.push(self.vx * 0.016, self.vy * 0.016) } }
    t.resume(); coast = t
  }
  static func scrollable(_ p: CGPoint) -> Bool {
    let sys = AXUIElementCreateSystemWide(); AXUIElementSetMessagingTimeout(sys, 0.3); var e: AXUIElement?
    guard AXUIElementCopyElementAtPosition(sys, Float(p.x), Float(p.y), &e) == .success, var x = e else { return false }
    for _ in 0..<40 {
      switch axValue(x, kAXRoleAttribute) as? String ?? "" {
      case "AXScrollArea", "AXWebArea": return true
      case "AXSlider", "AXScrollBar", "AXValueIndicator", "AXSplitter", "AXToolbar", "AXMenuBar", "AXWindow", "AXApplication": return false
      default: guard let up = axElement(x, kAXParentAttribute) else { return false }; x = up
      }
    }
    return false
  }
}
let touch = Touch()

// ---------- main ----------
@main enum Main { static func main() {
  setbuf(stdout, nil); signal(SIGPIPE, SIG_IGN)
  let args = Array(CommandLine.arguments.dropFirst())
  guard args.count >= 2, let w = Int(args[0]), let h = Int(args[1]), (200...8000).contains(w), (200...8000).contains(h) else { print("PadHelper <width> <height> [nofollow] [light]"); exit(1) }
  guard CGPreflightScreenCaptureAccess() else { log("screen recording is not allowed"); exit(3) }
  // before NSApplication: once that exists, the modes of a new display stay invisible until the app runs
  guard attach(w & ~1, h & ~1) else { log("no virtual display"); exit(2) }
  NSApplication.shared.setActivationPolicy(.prohibited)
  let busy = ProcessInfo.processInfo.beginActivity(options: [.userInitiatedAllowingIdleSystemSleep, .latencyCritical], reason: "iPad monitor")
  if !AXIsProcessTrusted() { log("touch is off: accessibility is not allowed") }
  let capture = Capture(w & ~1, h & ~1, light: args.contains("light"), fast: args.contains("fast")); capture.start()
  Thread.detachNewThread(cursorLoop); Thread.detachNewThread(keepDock)
  if !args.contains("nofollow") { Thread.detachNewThread { follow.loop() } }
  Thread.detachNewThread {
    while let l = readLine() { if l == "G" { capture.grant() } else if l == "R" { capture.repaint() } else if l == "Q" { break } else if l.hasPrefix("T ") { touch.input(String(l.dropFirst(2))) } }
    touch.stop(); exit(0)
  }
  withExtendedLifetime(busy) { NSApplication.shared.run() }
} }
