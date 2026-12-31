# Multimarkt für Android

Eine kleine App um das eigene Multimarkt. Die Oberfläche kommt vom Server, ein Deploy dort braucht also keine neue APK.

Was die App dazu mitbringt:

- Adresse des Servers beim ersten Start eingeben und später ändern (App-Symbol gedrückt halten, „Serveradresse“)
- Kamera und Galerie
- Fotos aus der Galerie an „Neuer Artikel“ teilen
- „Fotos teilen“ auch ohne https
- ZIP, CSV und Belege landen in Downloads
- Links zu eBay, Kleinanzeigen und anderen öffnen die passende App oder den Browser
- eine Meldung, wenn der Server aus ist

Android 10 oder neuer. Mitteilungen aufs Handy gehen in der App nicht: Die WebView kennt kein Web-Push. Dafür Multimarkt zusätzlich in Chrome öffnen und dort einschalten.

## Bauen und prüfen

```bash
cd android
./gradlew testReleaseUnitTest lintRelease assembleRelease
```

Der Workflow `Android` macht dasselbe und fährt die App im Emulator gegen ein echtes Multimarkt. Die APK liegt dort als Artefakt `multimarkt-apk`.

## Für das Handy signieren

Android nimmt ein Update nur mit demselben Schlüssel an wie die installierte App. Das Repository ist öffentlich, deshalb liegt der Schlüssel nicht hier. Vor jeder neuen Ausgabe `versionCode` in `app/build.gradle.kts` erhöhen, dann:

```bash
apksigner sign --ks multimarkt-release.jks --out multimarkt.apk app-release.apk
apksigner verify --print-certs multimarkt.apk
```

Geht der Schlüssel verloren, muss die App vor dem nächsten Update deinstalliert werden. Die Daten liegen auf dem Server, neu einzugeben sind nur Adresse und Zugangstoken.
