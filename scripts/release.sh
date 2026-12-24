#!/bin/bash
# Builds the files people install into dist/: DockHelper for the Mac (.dmg) and Phone Dock for Android (.apk).
# Before a new release, raise the version in mac/Cargo.toml, mac/src-tauri/tauri.conf.json and
# mobile/app.json, and raise android.versionCode in mobile/app.json.
set -euo pipefail
cd "$(dirname "$0")/.."
source env.sh

if [ ! -f "$HOME/.phonedock/android-release.jks" ]; then
  echo "The Android signing key is missing from ~/.phonedock. Restore it from your backup." >&2
  echo "An app signed with a new key cannot update one that is already installed." >&2
  exit 1
fi

mac_version="$(node -p "require('./mac/src-tauri/tauri.conf.json').version")"
phone_version="$(node -p "require('./mobile/app.json').expo.version")"
if [ "$mac_version" != "$phone_version" ]; then
  echo "The Mac app is $mac_version but the phone app is $phone_version. Use the same version." >&2
  exit 1
fi

mobile/scripts/build-android.sh release

rustup target add aarch64-apple-darwin x86_64-apple-darwin
# CI=true stops the disk image step from opening Finder windows.
(cd mac && CI=true npx tauri build --target universal-apple-darwin --bundles app,dmg)

rm -rf dist
mkdir dist
cp mobile/android/app/build/outputs/apk/release/app-release.apk "dist/PhoneDock-$phone_version.apk"
cp mac/target/universal-apple-darwin/release/bundle/dmg/*_"$mac_version"_universal.dmg "dist/DockHelper-$mac_version.dmg"
(cd dist && shasum -a 256 PhoneDock-* DockHelper-* > SHA256SUMS.txt)
ls -lh dist
