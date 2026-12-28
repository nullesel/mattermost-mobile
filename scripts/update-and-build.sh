#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> 1. Fetching upstream/main..."
git fetch upstream main || echo "Warnung: git fetch upstream main fehlgeschlagen (offline?)."

if git rev-parse --verify upstream/main >/dev/null 2>&1; then
    if git merge-base HEAD upstream/main >/dev/null 2>&1; then
        echo "==> 2. Merging upstream/main..."
        git merge upstream/main --no-edit
    else
        echo "==> Hinweis: Shallow Clone erkannt (kein gemeinsamer Basis-Commit mit upstream/main)."
        echo "    Für automatisches Mergen einmalig ausführen: git fetch --unshallow upstream"
    fi
fi

echo "==> 3. Running TypeScript check..."
npx tsc --noEmit

VERSION="$(node -p "require('./package.json').version")"
DATE="$(date +%Y-%m-%d)"
OUT_APK="android/app/build/outputs/apk/release/mattermost-mobile-${VERSION}-${DATE}-arm64-v8a.apk"

echo "==> 4. Building signed arm64-v8a release APK..."
(cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a)

cp android/app/build/outputs/apk/release/app-release.apk "$OUT_APK"
echo "==> Fertig: $OUT_APK ($(du -h "$OUT_APK" | cut -f1))"

if command -v adb >/dev/null 2>&1 && adb get-state >/dev/null 2>&1; then
    echo "==> 5. Verbundenes Gerät gefunden – installiere APK..."
    adb install -r "$OUT_APK"
    echo "==> Installation abgeschlossen."
else
    echo "==> Kein Android-Gerät per USB verbunden. Manuell installieren mit:"
    echo "    adb install -r \"$ROOT_DIR/$OUT_APK\""
fi
