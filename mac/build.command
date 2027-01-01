#!/bin/bash
# Builds bin/PadLink.app with Apple's Swift compiler (Xcode or the Command Line Tools).
set -e
cd "$(dirname "$0")"
app=bin/PadLink.app; tmp=bin/build; src=src/helper
rm -rf "$tmp"; mkdir -p "$tmp/PadLink.app/Contents/MacOS"
out="$tmp/PadLink.app/Contents"
target="$(uname -m)-apple-macos13.0"
opts=(-O -swift-version 5 -suppress-warnings -target "$target" -parse-as-library)
bridge=(-import-objc-header $src/Private.h $src/Shared.swift)
xcrun swiftc "${opts[@]}" "${bridge[@]}" $src/PadHelper.swift -o "$out/MacOS/PadHelper" & p1=$!
xcrun swiftc "${opts[@]}" "${bridge[@]}" $src/PadTool.swift -o "$out/MacOS/PadTool" & p2=$!
xcrun swiftc "${opts[@]}" $src/PadLink.swift -o "$out/MacOS/PadLink" & p3=$!
wait $p1; wait $p2; wait $p3
cp $src/Info.plist "$out/Info.plist"
# macOS ties permissions to the signature. With a developer certificate they survive a rebuild; without one they must be given again.
id="${PADLINK_SIGN:-$(security find-identity -v -p codesigning 2>/dev/null | sed -n 's/.*) \([0-9A-F]\{40\}\) "Apple Development.*/\1/p' | head -1)}"
sign() { codesign --force --timestamp=none --sign "$1" --identifier app.padlink.tool "$out/MacOS/PadTool" && codesign --force --timestamp=none --sign "$1" --identifier app.padlink.helper "$out/MacOS/PadHelper" && codesign --force --timestamp=none --sign "$1" "$tmp/PadLink.app"; }
if [ -n "$id" ] && sign "$id" 2>/dev/null; then how='developer certificate'; else sign - 2>/dev/null; how='no certificate (permissions are asked again after each build)'; fi
rm -rf "$app"; mv "$tmp/PadLink.app" "$app"; rm -rf "$tmp"
echo "build ok - $how"
