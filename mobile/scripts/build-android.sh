#!/bin/bash
# Builds the Android app for 64-bit phones. Usage: scripts/build-android.sh [debug|release]
set -euo pipefail
cd "$(dirname "$0")/.."
source ../env.sh
[ -d android ] || npx expo prebuild -p android --no-install
case "${1:-debug}" in
  debug) task=assembleDebug ;;
  release) task=assembleRelease ;;
  *) echo "Use debug or release" >&2; exit 1 ;;
esac
cd android
# The default 2 GB limit runs out of memory while merging libraries.
./gradlew "$task" -PreactNativeArchitectures=arm64-v8a --parallel --build-cache --console=plain \
  "-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1g"
