#!/usr/bin/env bash
# Läuft im Ordner android, sobald der Emulator bereit ist. 10.0.2.2 ist aus
# Sicht des Emulators der Rechner, auf dem Multimarkt läuft.
set -uo pipefail

./gradlew --console=plain connectedReleaseAndroidTest \
  -Pandroid.testInstrumentationRunnerArguments.server=http://10.0.2.2:3000 \
  -Pandroid.testInstrumentationRunnerArguments.token="$APP_ACCESS_TOKEN"
status=$?

mkdir -p screenshots
for file in $(adb shell 'ls /sdcard/Download/*.png' 2>/dev/null | tr -d '\r'); do
  adb pull "$file" screenshots/ >/dev/null
done
exit "$status"
