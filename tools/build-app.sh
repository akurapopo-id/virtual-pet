#!/bin/bash
# Build "Virtual Pet.app" dari nol:
#   1. ekspor sprite dari engine JS (art/*.js) ke app/Resources/Sprites
#   2. swift build (release)
#   3. rakit bundle .app di build/, tanda tangan ad-hoc, lalu cek sprite-nya
#
#   tools/build-app.sh          → build/Virtual Pet.app
#   tools/build-app.sh --open   → sekaligus jalankan (menutup versi lama dulu)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/build/Virtual Pet.app"

echo "→ Ekspor sprite"
node "$ROOT/tools/export-sprites.js"

echo "→ swift build"
cd "$ROOT/app"
swift build -c release 2>&1 | grep -vE "ld: warning: search path .* not found" || true
BIN="$(swift build -c release --show-bin-path)/VirtualPet"
[ -x "$BIN" ] || { echo "Build gagal: $BIN tidak ada"; exit 1; }

echo "→ Rakit $APP"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN" "$APP/Contents/MacOS/VirtualPet"
cp "$ROOT/app/Info.plist" "$APP/Contents/Info.plist"
cp -R "$ROOT/app/Resources/Sprites" "$APP/Contents/Resources/Sprites"
codesign --force --sign - "$APP" >/dev/null 2>&1

echo "→ Cek sprite"
"$APP/Contents/MacOS/VirtualPet" --selftest

if [ "${1:-}" = "--open" ]; then
  pkill -x VirtualPet 2>/dev/null || true
  sleep 0.5
  open "$APP"
  echo "→ Jalan. Cari ikon pet di menu bar."
fi
