// Used by PadHelper and PadTool: accessibility windows, screens, mouse events.
import AppKit

func axValue(_ e: AXUIElement, _ name: String) -> CFTypeRef? {
  var v: CFTypeRef?
  return AXUIElementCopyAttributeValue(e, name as CFString, &v) == .success ? v : nil
}
func axElement(_ e: AXUIElement, _ name: String) -> AXUIElement? {
  guard let v = axValue(e, name), CFGetTypeID(v) == AXUIElementGetTypeID() else { return nil }
  return (v as! AXUIElement)
}
func axFrame(_ w: AXUIElement) -> CGRect? {
  guard let p = axValue(w, kAXPositionAttribute), let s = axValue(w, kAXSizeAttribute) else { return nil }
  var o = CGPoint.zero, z = CGSize.zero
  guard AXValueGetValue(p as! AXValue, .cgPoint, &o), AXValueGetValue(s as! AXValue, .cgSize, &z) else { return nil }
  return CGRect(origin: o, size: z)
}
func axMove(_ w: AXUIElement, _ p: CGPoint) { var p = p; if let v = AXValueCreate(.cgPoint, &p) { AXUIElementSetAttributeValue(w, kAXPositionAttribute as CFString, v) } }
func axResize(_ w: AXUIElement, _ s: CGSize) { var s = s; if let v = AXValueCreate(.cgSize, &s) { AXUIElementSetAttributeValue(w, kAXSizeAttribute as CFString, v) } }
func axApp(_ pid: pid_t) -> AXUIElement { let a = AXUIElementCreateApplication(pid); AXUIElementSetMessagingTimeout(a, 1); return a }
func axNumber(_ w: AXUIElement) -> CGWindowID { var n: CGWindowID = 0; return _AXUIElementGetWindow(w, &n) == .success ? n : 0 }
/// a window the user works in, not a palette or a tooltip
func axOrdinary(_ w: AXUIElement) -> Bool {
  guard axValue(w, kAXRoleAttribute) as? String == kAXWindowRole else { return false }
  let s = axValue(w, kAXSubroleAttribute) as? String
  return s == kAXStandardWindowSubrole || s == kAXDialogSubrole
}

struct Win { let id: CGWindowID, pid: pid_t, frame: CGRect, shown: Bool }
/// ordinary windows, front to back; `all` adds hidden ones and those on other Spaces
func windows(all: Bool = false) -> [Win] {
  let o: CGWindowListOption = all ? [.optionAll, .excludeDesktopElements] : [.optionOnScreenOnly, .excludeDesktopElements]
  guard let l = CGWindowListCopyWindowInfo(o, kCGNullWindowID) as? [[String: Any]] else { return [] }
  return l.compactMap { d in
    guard d[kCGWindowLayer as String] as? Int == 0, let n = d[kCGWindowNumber as String] as? CGWindowID, let p = d[kCGWindowOwnerPID as String] as? pid_t,
          let b = d[kCGWindowBounds as String] as? NSDictionary, let r = CGRect(dictionaryRepresentation: b as CFDictionary),
          r.width >= 120, r.height >= 80, (d[kCGWindowAlpha as String] as? Double ?? 1) > 0 else { return nil }
    return Win(id: n, pid: p, frame: r, shown: d[kCGWindowIsOnscreen as String] as? Bool ?? false)
  }
}
func axWindow(_ w: Win) -> AXUIElement? { (axValue(axApp(w.pid), kAXWindowsAttribute) as? [AXUIElement])?.first { axNumber($0) == w.id } }

func onMain<T>(_ f: () -> T) -> T { Thread.isMainThread ? f() : DispatchQueue.main.sync(execute: f) }
func screenID(_ s: NSScreen) -> CGDirectDisplayID { s.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? CGDirectDisplayID ?? 0 }
/// the part of a screen without menu bar and Dock, measured from the top left like windows are
func workArea(_ id: CGDirectDisplayID) -> CGRect {
  onMain {
    let top = CGDisplayBounds(CGMainDisplayID()).height
    guard let s = NSScreen.screens.first(where: { screenID($0) == id }) else { return CGDisplayBounds(id) }
    let v = s.visibleFrame
    return CGRect(x: v.minX, y: top - v.maxY, width: v.width, height: v.height)
  }
}
func displays() -> [CGDirectDisplayID] {
  var n: UInt32 = 0; var l = [CGDirectDisplayID](repeating: 0, count: 16)
  CGGetActiveDisplayList(16, &l, &n); return Array(l.prefix(Int(n)))
}

// ---- mouse ----
let source = CGEventSource(stateID: .hidSystemState)
func pointer() -> CGPoint { CGEvent(source: nil)?.location ?? .zero }
/// counts clicks, so that two quick ones at one spot make a double click
final class Mouse {
  private(set) var held = false
  private var n = 1, at = 0.0, spot = CGPoint(x: -1e6, y: -1e6)
  private func post(_ t: CGEventType, _ p: CGPoint, _ b: CGMouseButton, _ clicks: Int) {
    guard let e = CGEvent(mouseEventSource: source, mouseType: t, mouseCursorPosition: p, mouseButton: b) else { return }
    e.setIntegerValueField(.mouseEventClickState, value: Int64(clicks)); e.flags = []; e.post(tap: .cghidEventTap)
  }
  func down(_ p: CGPoint) {
    if held { return }
    let now = ProcessInfo.processInfo.systemUptime
    n = now - at < NSEvent.doubleClickInterval && hypot(p.x - spot.x, p.y - spot.y) < 8 ? n + 1 : 1
    at = now; spot = p; held = true; post(.leftMouseDown, p, .left, n)
  }
  func up(_ p: CGPoint) { if held { held = false; post(.leftMouseUp, p, .left, n) } }
  func click(_ p: CGPoint) { down(p); usleep(12000); up(p) }
  func move(_ p: CGPoint, dx: Int = 0, dy: Int = 0) {
    guard let e = CGEvent(mouseEventSource: source, mouseType: held ? .leftMouseDragged : .mouseMoved, mouseCursorPosition: p, mouseButton: .left) else { return }
    e.setIntegerValueField(.mouseEventDeltaX, value: Int64(dx)); e.setIntegerValueField(.mouseEventDeltaY, value: Int64(dy))
    if held { e.setIntegerValueField(.mouseEventClickState, value: Int64(n)) }
    e.flags = []; e.post(tap: .cghidEventTap)
  }
  func right(_ p: CGPoint) { post(.rightMouseDown, p, .right, 1); usleep(12000); post(.rightMouseUp, p, .right, 1) }
  func middle(_ p: CGPoint) { post(.otherMouseDown, p, .center, 1); usleep(12000); post(.otherMouseUp, p, .center, 1) }
  /// pixels; positive = the content moves down / right, as if pushed by a finger
  func scroll(_ dx: Int, _ dy: Int) {
    guard let e = CGEvent(scrollWheelEvent2Source: source, units: .pixel, wheelCount: 2, wheel1: Int32(dy), wheel2: Int32(dx), wheel3: 0) else { return }
    e.setIntegerValueField(.scrollWheelEventIsContinuous, value: 1); e.flags = []; e.post(tap: .cghidEventTap)
  }
}
