#!/bin/bash
# Builds the Android app for 64-bit phones. Usage: scripts/build-android.sh [debug|release]
# Release builds use the key in ~/.phonedock when it exists, and the public test key when it does not.
set -euo pipefail
cd "$(dirname "$0")/.."
source ../env.sh
case "${1:-debug}" in
  debug) task=assembleDebug ;;
  release) task=assembleRelease ;;
  *) echo "Use debug or release" >&2; exit 1 ;;
esac
npx expo prebuild -p android --no-install

signing=()
key="$HOME/.phonedock/android-release.jks"
if [ "$task" = assembleRelease ] && [ -f "$key" ]; then
  password="$(cat "$HOME/.phonedock/android-release.password")"
  prefix=ORG_GRADLE_PROJECT_android.injected.signing
  signing=(
    "$prefix.store.file=$key"
    "$prefix.store.password=$password"
    "$prefix.key.alias=phonedock"
    "$prefix.key.password=$password"
  )
fi

cd android
# The default 2 GB limit runs out of memory while merging libraries.
env ${signing[@]+"${signing[@]}"} ./gradlew "$task" -PreactNativeArchitectures=arm64-v8a --parallel \
  --build-cache --console=plain "-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1g"
