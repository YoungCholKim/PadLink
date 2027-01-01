// PadLink.app: starts PadLink (Node.js) and stays until it ends. It has no window.
// macOS gives its permissions (accessibility, screen recording) to this app and not to Node.js, so no other script gets them.
import AppKit

@main enum Main {
  static let node = Process()
  static func main() {
    let root = Bundle.main.bundleURL.deletingLastPathComponent().deletingLastPathComponent(), app = NSApplication.shared; app.setActivationPolicy(.accessory)
    func fail(_ s: String) -> Never { app.activate(ignoringOtherApps: true); let a = NSAlert(); a.messageText = "PadLink를 시작할 수 없습니다"; a.informativeText = s; a.runModal(); exit(0) }
    let kept = (try? String(contentsOf: root.appendingPathComponent("bin/node-path"), encoding: .utf8))?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    guard let n = [kept, "/opt/homebrew/bin/node", "/usr/local/bin/node"].first(where: { FileManager.default.isExecutableFile(atPath: $0) }) else { fail("Node.js를 찾을 수 없습니다. setup.command를 다시 실행하세요.") }
    guard FileManager.default.fileExists(atPath: root.appendingPathComponent("src/main.js").path) else { fail("PadLink.app은 PadLink 폴더의 bin 안에 있어야 합니다.") }
    // macOS shows each question once; later the user decides in System Settings
    _ = AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary)
    if !CGPreflightScreenCaptureAccess() { CGRequestScreenCaptureAccess() }
    node.executableURL = URL(fileURLWithPath: n); node.arguments = ["src/main.js"]; node.currentDirectoryURL = root
    node.standardInput = FileHandle.nullDevice; node.standardOutput = FileHandle.nullDevice; node.standardError = FileHandle.nullDevice
    node.terminationHandler = { exit($0.terminationReason == .exit ? $0.terminationStatus : 1) }
    var stops = [DispatchSourceSignal]()
    for s in [SIGTERM, SIGINT, SIGHUP] { signal(s, SIG_IGN); let d = DispatchSource.makeSignalSource(signal: s, queue: .main); d.setEventHandler { node.terminate() }; d.resume(); stops.append(d) }
    // "Quit & Reopen" in System Settings ends only this app: take Node.js along, or the old one would stay without it
    NotificationCenter.default.addObserver(forName: NSApplication.willTerminateNotification, object: nil, queue: nil) { _ in if node.isRunning { node.terminationHandler = nil; node.terminate(); node.waitUntilExit() } }
    do { try node.run() } catch { fail(error.localizedDescription) }
    withExtendedLifetime(stops) { app.run() }
  }
}
