// Where the trial version for a phone begins: the homes first, then the app. `phone.sh` puts homes.js here.
require("./homes");
globalThis.APP_AT = "file:///android_asset/";
require("expo-router/entry");
