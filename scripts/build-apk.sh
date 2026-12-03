#!/bin/bash
# 构建 Web， 同步 Capacitor，再打包 Android。
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/env.sh
variant=Debug
if [[ "${1:-}" == --release ]]; then
  variant=Release
  shift
fi
echo "▶ JAVA_HOME=$JAVA_HOME"
npm run build
npx cap sync android
if [[ "$variant" == Release ]]; then
  if [[ -f .signing/keystore.properties ]]; then
    set -a
    source .signing/keystore.properties
    set +a
  fi
  : "${REPMOSAIC_KEYSTORE:?Missing release keystore path}"
  : "${REPMOSAIC_KEYSTORE_PASSWORD:?Missing release keystore password}"
  : "${REPMOSAIC_KEY_ALIAS:?Missing release key alias}"
  : "${REPMOSAIC_KEY_PASSWORD:?Missing release key password}"
fi
cd android
./gradlew "assemble$variant" --no-daemon "$@"
if [[ "$variant" == Release ]]; then
  APK=app/build/outputs/apk/release/app-release.apk
  bash ../scripts/verify-release-apk.sh "$APK"
else
  APK=app/build/outputs/apk/debug/app-debug.apk
fi
echo "✅ APK: $(pwd)/$APK"
