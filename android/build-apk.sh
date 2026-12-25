#!/usr/bin/env bash
# Manual native build: aapt2 + javac + d8 + apksigner. No Gradle, no network, no WebView.
set -euo pipefail
cd "$(dirname "$0")"
export JAVA_HOME="$HOME/workspace/android-toolchain/jdk-21"
export PATH="$JAVA_HOME/bin:$PATH"
SDK="$HOME/workspace/android-toolchain/sdk"
BT="$SDK/build-tools/35.0.0"
AJAR="$SDK/platforms/android-35/android.jar"
OUT=build; rm -rf "$OUT"; mkdir -p "$OUT/classes" "$OUT/dex"
"$BT/aapt2" compile --dir app/src/main/res -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/unsigned.apk" -I "$AJAR" --manifest app/src/main/AndroidManifest.xml \
  --min-sdk-version 23 --target-sdk-version 35 --version-code 23 --version-name 1.22.0 "$OUT/res.zip"
find app/src/main/java -name '*.java' > "$OUT/sources.txt"
"$JAVA_HOME/bin/javac" -source 17 -target 17 -cp "$AJAR" -d "$OUT/classes" @"$OUT/sources.txt"
# Guard: standalone means no WebView anywhere
if grep -rE "android\.webkit|new WebView|extends WebView|Capacitor|Cordova" app/src/main/java app/src/main/AndroidManifest.xml; then
  echo "FAIL: website-rendering reference found"; exit 1; fi
"$BT/d8" --lib "$AJAR" --min-api 23 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
cd "$OUT" && zip -q unsigned.apk -j dex/classes.dex && cd ..
"$BT/zipalign" -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
if [ ! -f debug.keystore ]; then
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore debug.keystore -alias debug -keyalg RSA -keysize 2048 \
    -validity 10000 -storepass android -keypass android -dname "CN=StudyLab Debug" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks debug.keystore --ks-pass pass:android --key-pass pass:android \
  --out app-debug.apk "$OUT/aligned.apk"
"$BT/apksigner" verify app-debug.apk
ls -lh app-debug.apk; sha256sum app-debug.apk
