#!/bin/bash
set -euo pipefail

apk="${1:?Set the APK path}"
expected_version="${2:-}"
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
build_tools="${ANDROID_HOME:?Set the Android SDK path}/build-tools/35.0.0"

expected_cert=$(cat "$script_dir/../android/release-certificate.sha256")
certs=$("$build_tools/apksigner" verify --print-certs "$apk")
actual_cert=$(awk '/^Signer #[0-9]+ certificate SHA-256 digest: / { print $NF }' <<< "$certs")
if [[ "$actual_cert" != "$expected_cert" ]]; then
  echo "Unexpected release certificate: $actual_cert" >&2
  exit 1
fi

badging=$("$build_tools/aapt" dump badging "$apk")
if [[ "$badging" == *application-debuggable* ]]; then
  echo "A release APK must not be debuggable" >&2
  exit 1
fi
if [[ -n "$expected_version" && "$badging" != *"versionName='$expected_version'"* ]]; then
  echo "APK versionName does not match $expected_version" >&2
  exit 1
fi
echo "Verified APK release certificate: $actual_cert"
