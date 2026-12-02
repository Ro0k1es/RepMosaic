#!/bin/bash
# 一键：构建 Web → 同步 Capacitor → 打 debug APK
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/env.sh
echo "▶ JAVA_HOME=$JAVA_HOME"
npm run build
npx cap sync android
cd android
./gradlew assembleDebug --no-daemon "$@"
APK=$(ls -t app/build/outputs/apk/debug/*.apk | head -1)
echo "✅ APK: $(pwd)/$APK"
