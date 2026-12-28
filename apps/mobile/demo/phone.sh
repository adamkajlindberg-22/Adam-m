#!/bin/sh
# The trial version as a file to install on an Android phone, with homes and pictures in it. It needs no server.
# Give it a file that sets globalThis.PORTAL and the pictures it names. ANDROID_HOME says where the Android SDK is.
# KINDS says which processors it is for: phones have arm64-v8a, a simulated phone on a computer x86_64.
set -e
cd "$(dirname "$0")/.."
mkdir -p dist
app=$PWD
cp package.json dist/package.kept.json
trap 'cp "$app/dist/package.kept.json" "$app/package.json"' EXIT
CI=1 EXPO_OFFLINE=1 npx expo prebuild --platform android --clean --no-install
cp "$1" demo/homes.js
mkdir -p android/app/src/main/assets
cp -r "$2" android/app/src/main/assets/media
sed -i 's|^    entryFile = .*|    entryFile = file("../../demo/phone.js")|' android/app/build.gradle
cd "$app/android"
EXPO_OFFLINE=1 EXPO_PUBLIC_DEMO=1 NODE_ENV=production ./gradlew --no-daemon --console=plain :app:assembleRelease "-PreactNativeArchitectures=${KINDS:-arm64-v8a}"
cp app/build/outputs/apk/release/app-release.apk "$app/dist/trial.apk"
