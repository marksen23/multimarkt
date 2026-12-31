#!/usr/bin/env bash
# VORÜBERGEHEND: sucht den seltenen Absturz, indem jeder Test mehrfach in einem neuen Prozess läuft.
set -uo pipefail
./gradlew -q --console=plain assembleRelease assembleReleaseAndroidTest
adb install -r app/build/outputs/apk/release/app-release.apk
adb install -r app/build/outputs/apk/androidTest/release/app-release-androidTest.apk
bad=0
for round in $(seq 1 20); do
  adb logcat -c
  out=$(timeout 120 adb shell am instrument -w -e class de.multimarkt.app.AppTest#meldungWennDerServerAusIst,de.multimarkt.app.AppTest#fremdeSeitenOeffnenAusserhalb \
    -e server http://10.0.2.2:3000 -e token "$APP_ACCESS_TOKEN" de.multimarkt.app.test/androidx.test.runner.AndroidJUnitRunner)
  if grep -q '^OK' <<<"$out"; then echo "Runde $round ok"; continue; fi
  bad=$((bad + 1))
  echo "===== Runde $round: $out"
  adb logcat -d -b crash | tail -n 60
  adb logcat -d -b events,system,main | grep -E "am_(crash|anr|kill|proc_died)|ANR in|Killing|FATAL|Force stopping" | tail -n 30
  [[ "$bad" -ge 3 ]] && break
done
echo "Fehlschläge: $bad"
exit 1
