#!/bin/sh
# The app in a browser. Give it a file that sets globalThis.PORTAL, the pictures it names, and where to put the result. Add "frame" to show it in a phone.
set -e
cd "$(dirname "$0")/.."
EXPO_OFFLINE=1 EXPO_PUBLIC_DEMO=1 npx expo export --platform web --output-dir dist/web
node demo/pack.mjs "$1" "$2" "$3" "$4"
