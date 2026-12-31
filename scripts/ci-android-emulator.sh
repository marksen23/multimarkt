#!/usr/bin/env bash
# Läuft im Ordner android, sobald der Emulator bereit ist. 10.0.2.2 ist aus
# Sicht des Emulators der Rechner, auf dem Multimarkt läuft.
set -uo pipefail

# Kurz nach dem Start hängen auf dem Emulator oft Launcher oder System-UI. Deren
# Meldung „reagiert nicht“ läge sonst über der App und finge alle Tipps ab.
# Stürzt die App selbst ab, schlägt der Lauf weiterhin fehl.
adb shell settings put global hide_error_dialogs 1
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null

./gradlew --console=plain connectedReleaseAndroidTest \
  -Pandroid.testInstrumentationRunnerArguments.server=http://10.0.2.2:3000 \
  -Pandroid.testInstrumentationRunnerArguments.token="$APP_ACCESS_TOKEN"
status=$?

# Ein Absturz steht nur im Log des Geräts, nicht in der Ausgabe von Gradle.
if [[ "$status" -ne 0 ]]; then
  echo "----- Abstürze -----"
  adb logcat -d -b crash | tail -n 80
  echo "----- Beendete Prozesse -----"
  adb logcat -d -b events,system | grep -E "am_(crash|anr|kill|proc_died)|ANR in|Killing" | grep -E "multimarkt|webview" | tail -n 30
fi
echo "----- Hängende Prozesse -----"
adb logcat -d -b events,system | grep -E "am_anr|ANR in" | tail -n 20

mkdir -p screenshots
for file in $(adb shell 'ls /sdcard/Download/*.png' 2>/dev/null | tr -d '\r'); do
  adb pull "$file" screenshots/ >/dev/null
done
exit "$status"
