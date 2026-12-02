#!/bin/bash
# 本机构建环境（不污染系统：JDK / Android SDK / Gradle 缓存全部在项目内 .toolchain/）
TC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/.toolchain"
if [ ! -d "$TC" ]; then
  TC="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)/.toolchain"
fi
export JAVA_HOME="${JAVA_HOME:-$TC/jdk21/Contents/Home}"
export ANDROID_HOME="$TC/android-sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export GRADLE_USER_HOME="$TC/gradle-home"
export ANDROID_USER_HOME="$TC/android-home"
export ANDROID_AVD_HOME="$TC/android-home/avd"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
mkdir -p "$ANDROID_USER_HOME" "$ANDROID_AVD_HOME"

# 本机需要代理才能访问 Google Maven / services.gradle.org；
# 用 JAVA_TOOL_OPTIONS 注入，这样 Gradle 守护进程也能拿到（CI 上不设这个变量）
if [ -z "${CI:-}" ] && ! echo "${JAVA_TOOL_OPTIONS:-}" | grep -q proxyHost; then
  PROXY_PORT="${LOCAL_PROXY_PORT:-7890}"
  if nc -z 127.0.0.1 "$PROXY_PORT" 2>/dev/null; then
    export JAVA_TOOL_OPTIONS="${JAVA_TOOL_OPTIONS:-} -Dhttp.proxyHost=127.0.0.1 -Dhttp.proxyPort=$PROXY_PORT -Dhttps.proxyHost=127.0.0.1 -Dhttps.proxyPort=$PROXY_PORT -Dhttp.nonProxyHosts=localhost|127.0.0.1|::1 -Dhttps.nonProxyHosts=localhost|127.0.0.1|::1"
    export JAVA_TOOL_OPTIONS="$(echo $JAVA_TOOL_OPTIONS)"
  fi
fi
