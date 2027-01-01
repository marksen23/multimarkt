# Personal Resale OS

Einzelverkäufer-Werkzeug: ein Zugangstoken, ein Nutzer, eine Wahrheit pro Artikel. NestJS-Backend, React/Vite-Frontend, PostgreSQL und Redis. Im Betrieb liefert das Backend das gebaute Frontend mit aus.

Der Code ist der aktuelle Stand. Historische Entwürfe liegen unter `docs/archiv/` und sind nicht die Quelle, nach der gebaut wird.

## Start

**Auf dem eigenen Windows-Rechner (mit Handy-Zugriff):** siehe [STARTANLEITUNG.md](STARTANLEITUNG.md), also `setup.ps1` einmalig, danach `start.ps1`.

**Auf dem Android-Handy:** Die App dazu liegt in [android/](android/README.md).

Für die Entwicklung: Node.js 20. Zwei Ordner: `backend/` und `frontend/`.

```bash
cd backend
cp .env.example .env
npm install
npm run migration:run
npm run start:dev
```

```bash
cd frontend
npm install
npm run dev
```

Der Vite-Dev-Server leitet `/api` an `http://localhost:3000` weiter. Öffne die Adresse, die Vite ausgibt, und trage den Zugangstoken ein. Alle Variablen stehen kommentiert in `backend/.env.example`.

### Zugangstoken

Es gibt keinen Login. `APP_ACCESS_TOKEN` ist ein statisches Bearer-Token. Die Oberfläche fragt ihn einmal ab und schickt ihn als `Authorization: Bearer …`. Er muss zur einzigen Nutzerzeile passen: `APP_USER_ID` ist fest `00000000-0000-0000-0000-000000000000`. Lokal steht der Token in `backend/.env`. Auf Render liegt er im Dashboard des Webservices.

### Lesezugang für Claude

Unter `/api/mcp` liegt ein MCP-Server. Ein Assistent kann damit Artikel suchen und ansehen, Verkäufe und offene Aufgaben lesen und den Betriebsstatus abfragen. Ändern kann er nichts. Käufernamen, Reservierungen und eigene Notizen gibt der Zugang nicht heraus.

Er ist aus, bis `READ_ACCESS_TOKEN` gesetzt ist (mindestens 32 Zeichen, nicht das App-Passwort). Das Token öffnet nur diesen Endpunkt, und das App-Passwort öffnet ihn nicht. In Claude Code verbinden:

```bash
claude mcp add --transport http multimarkt https://<deine-adresse>/api/mcp --header "Authorization: Bearer <READ_ACCESS_TOKEN>"
```

Programme ohne MCP können dieselben Daten mit einer einzelnen Anfrage holen:

```bash
curl https://<deine-adresse>/api/mcp \
  -H "Authorization: Bearer <READ_ACCESS_TOKEN>" \
  -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"verkaeufe","arguments":{"zeitraum":"last_month"}}}'
```

### Datenbank

PostgreSQL. Entweder `DATABASE_URL` (so liefert Render sie) oder `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` und `DB_NAME`. `DB_SSL=true` nur, wenn der Server TLS verlangt.

Das Schema kommt nur über Migrationen, nicht über Auto-Sync und nicht beim Prozessstart:

```bash
cd backend && npm run migration:run
```

### Redis

`REDIS_URL`, lokal `redis://localhost:6379`. BullMQ hängt daran. Ohne Redis startet der Prozess nicht.

### Welche Variablen Mocks abschalten

Ohne echten Schlüssel, oder mit dem Platzhalter `unused-mock-provider-active`, bleibt die jeweilige Quelle aus. Sie erfindet dann keine Attribute, keine Preise und keine Anzeigen. Die Oberfläche sagt das und bietet Links zu Kleinanzeigen, eBay, Vinted und Facebook. Diese Links rufen die Seiten nicht ab.

| Variable | Echte Quelle, sobald |
| --- | --- |
| `GEMINI_API_KEY` | ein echter Schlüssel, nicht der Platzhalter. Gilt für Bildanalyse, Titel, Beschreibung, Preisrecherche über Google-Suche, Ankaufsuche und Bildoptimierung. Anlegen unter [Google AI Studio](https://aistudio.google.com/apikey). |
| `GEMINI_VISION_MODEL` | optional. Leer lässt `gemini-flash-latest` die Fotos lesen. |
| `EBAY_CLIENT_ID` und `EBAY_CLIENT_SECRET` | beide gesetzt und die Client-ID kein Platzhalter. Dann kommen aktive Angebote aus der eBay Browse API. Abgeschlossene Verkäufe liefert diese API nicht. Production App ID (Client ID) und Cert ID (Client Secret) unter [eBay Developer](https://developer.ebay.com/my/keys). Sandbox-Schlüssel sehen den echten Markt nicht. |
| `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET` und `EBAY_RU_NAME` | alle drei gesetzt sind. Danach verbindet die Seite Einrichtung das Verkäuferkonto und speichert Richtlinien und Standort. `EBAY_REFRESH_TOKEN` und die Policy-IDs sind nur noch Ersatz. `JWT_SECRET` verschlüsselt das gespeicherte Token. |
| `S3_BUCKET` zusammen mit `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` und `S3_PUBLIC_URL_BASE` | Fotos liegen in einem S3-kompatiblen Bucket, zum Beispiel Cloudflare R2. |

Der Ankaufsanker (momox und vergleichbare Portale) bleibt ein Beispiel. Seine Zahl ist kein Marktpreis und hebt die Schmerzgrenze nicht an.

Lokale Fotos liest die Bildanalyse aus `UPLOAD_DIR`. `PUBLIC_BASE_URL` braucht sie nur noch für Bild-URLs, die nicht unter `/uploads/` liegen.

In Coolify stehen die Schlüssel als Environment Variables an der App, nicht in Git. Danach neu deployen. Die Schritte stehen in [docs/DEPLOY-COOLIFY.md](docs/DEPLOY-COOLIFY.md).

### Kleinanzeigen

Kleinanzeigen lässt sich nicht über eine API veröffentlichen. Es gibt keine erlaubte Dritt-Schnittstelle. Die App bereitet Titel, Text, Preis und einen Kategorie-Vorschlag vor, dazu die Fotos als ZIP. Auf dem Handy öffnet „Fotos teilen“ das Teilen-Menü mit allen Bildern (braucht https). Du kopierst, stellst selbst ein und bestätigst in der App, dass die Anzeige online ist. Wird der Artikel woanders verkauft, bleibt die andere Anzeige als „noch beenden“ stehen, bis du das bestätigst.

### Fotos ohne Bucket

Ohne `S3_BUCKET` schreibt die App nach `UPLOAD_DIR` auf die lokale Platte. Die Dateien verschwinden beim Neustart oder Deploy. Die Zeilen in der Datenbank bleiben und zeigen dann auf tote Links. Die Foto-Ansicht warnt in diesem Fall.

Wer später auf einen Bucket wechselt, zieht vorhandene Fotos mit `npm run photos:migrate` um. Ohne `-- --apply` ist das nur ein Probelauf. Die Schritte stehen in [docs/DEPLOY-COOLIFY.md](docs/DEPLOY-COOLIFY.md).

### Datenbank auf Render

Der kostenlose Render-Postgres-Plan läuft 30 Tage und verlängert sich nicht. Danach ist die Datenbank weg. Das ist kein Dauerlager. Entweder auf den kleinen bezahlten Plan wechseln oder regelmäßig exportieren.

### Sicherung

Unter **Sicherung** (`/sicherung`) liegt die lesbare Abschrift: Artikel, Einkäufe, Verkäufe, Ausgaben, die Fotoliste und die Zahlen des Monats. Dieselbe Datei kommt über `GET /api/export/download`. Das ist kein Wiederherstellen der Datenbank.

Die Nacht-Sicherung ist etwas anderes. Sie schreibt einen Postgres-Dump (pg_dump, Format custom, Client 16) und die Fotos. Ohne `S3_BUCKET` kommen die Fotodateien mit in das Archiv. Mit `S3_BUCKET` steht im Archiv nur die Liste der Schlüssel, die Bytes bleiben im Foto-Bucket. Auf der Seite **Einrichtung** siehst du Zeit, Größe, Ziel und Status, und du kannst **Jetzt sichern** tippen. Ein Fehler bleibt in der Zeile stehen. Die App stürzt davon nicht ab.

Standard ist jede Nacht um 03:00 Uhr Europe/Berlin, an, solange `BACKUP_ENABLED` nicht `false`, `0`, `off` oder `no` ist. Ziel ist der Ordner `BACKUP_DIR` (im Container `/data/backups`). Ein S3-Ziel ist optional und unabhängig vom Foto-Bucket. Es bleiben die letzten 7 Tage und die neueste Kopie aus 4 Wochen.

| Variable | Bedeutung |
| --- | --- |
| `BACKUP_ENABLED` | leer oder `true`: Zeitplan an. `false`, `0`, `off`, `no`: nur noch der Knopf. |
| `BACKUP_CRON` | fünf Felder, Default `0 3 * * *` |
| `BACKUP_TIMEZONE` | Default `Europe/Berlin` |
| `BACKUP_DIR` | Ordner. Leer: keine lokale Kopie. Fehlt die Variable: `/data/backups` |
| `BACKUP_RETAIN_DAILY` | Default `7` |
| `BACKUP_RETAIN_WEEKLY` | Default `4` |
| `BACKUP_S3_BUCKET` | optional, zusätzliches Ziel (R2 und andere S3-APIs) |
| `BACKUP_S3_REGION` | Default `auto` |
| `BACKUP_S3_ENDPOINT` | zum Beispiel die R2-Adresse. Leer bei AWS. |
| `BACKUP_S3_ACCESS_KEY_ID` | nur nötig, wenn der Bucket gesetzt ist |
| `BACKUP_S3_SECRET_ACCESS_KEY` | nur nötig, wenn der Bucket gesetzt ist |
| `BACKUP_S3_PREFIX` | Default `resaleos-backups/` |

Wiederherstellen geht nur in eine **leere** Datenbank. Die App dafür anhalten, damit nichts parallel schreibt. `pg_restore` muss Version 16 sein. Im Coolify-Image ist es dabei. Auf dem eigenen Rechner ohne Docker musst du den Postgres-16-Client selbst haben.

```bash
cd backend
DATABASE_URL=postgres://USER:PASSWORD@localhost:5432/resale_leer \
UPLOAD_DIR=/pfad/zu/leerem/upload-ordner \
npm run backup:restore -- /pfad/zur/resaleos-YYYYMMDDTHHMMSSZ.tar.gz
```

`npm run backup:create` schreibt sofort eine Sicherung nach `BACKUP_DIR`, ohne auf 03:00 zu warten. Die Schritte für Coolify, inklusive des Ordners auf der Server-Platte, stehen in [docs/DEPLOY-COOLIFY.md](docs/DEPLOY-COOLIFY.md).

### Betriebsstatus

Oben auf **Einrichtung** steht, ob die App gesund ist. Dieselbe Auskunft liefert `GET /api/system/status`, mit demselben Zugang wie die anderen System-Routen. Die Antwort enthält die Zahlen und eine Liste `warnings`. Jeder Eintrag hat `info`, `warn` oder `error`. Ein einzelner kaputter Check wirft den Endpunkt nicht um. In der Navigation und über dem Seiteninhalt liegt ein Hinweis, sobald mindestens eine Warnung oder ein Fehler in der Liste steht. `info` zählt dort nicht mit.

Geplante Jobs sind die nächtliche Sicherung, die stündliche Preissenkung, der Verkaufsabgleich (Standard alle fünf Minuten), der eBay-Bestellabgleich (Standard alle 15 Minuten) und der eBay-Angebotsabgleich (Standard alle 30 Minuten). Für jeden steht da, wann er zuletzt erfolgreich war, wann er zuletzt fehlgeschlagen ist, der Fehlertext und der nächste geplante Lauf. Die Sicherung liest die Tabelle `backup_runs`. Die anderen Läufe schreibt die Migration `AddJobRuns` nach `job_runs`. Foto-Verbesserung und einzelne Verkaufsauswertungen haben keinen Zeitplan und fehlen hier.

Eine Warnung oder ein Fehler kommt, wenn der letzte Lauf fehlgeschlagen ist, wenn der letzte Erfolg älter ist als erlaubt, oder wenn der Zeitplan in Redis fehlt, obwohl er an sein soll. Erlaubt ist das Intervall mal `(1 + STATUS_JOB_GRACE_RATIO)`. Der Zuschlag ist standardmäßig `0,25`, also 25 Prozent. Bei der Sicherung gilt höchstens `STATUS_BACKUP_MAX_AGE_HOURS` (Standard 26), solange der Cron-Abstand höchstens einen Tag ist. Ist der Abstand länger, gilt der Abstand plus die Stunden, die der Standard über 24 Stunden liegt. Bei 26 sind das zwei Stunden. Ein wöchentlicher Cron bleibt damit still, eine verpasste Nacht nicht.

eBay zeigt, ob ein Konto verbunden ist, wie lange das Refresh-Token noch gilt, und wie lange ein Zugangstoken im Speicher noch gilt. Das Zugangstoken holt die App bei Bedarf und es gilt dann üblicherweise zwei Stunden. Eine Warnung kommt, wenn das Refresh-Token innerhalb von `STATUS_EBAY_REFRESH_WARN_DAYS` (Standard 14) abläuft, schon abgelaufen ist, oder eBay den Zugang abgelehnt hat. Der Text sagt, dass du in der Einrichtung neu verbinden musst. Ein Token nur aus `EBAY_REFRESH_TOKEN` hat kein gespeichertes Ablaufdatum.

Speicher: freier Platz von `BACKUP_DIR` (fehlt die Variable, gilt `/data/backups`) und vom Foto-Ordner `UPLOAD_DIR`. Unter `STATUS_DISK_WARN_BYTES` (Standard 5 GiB, `5368709120`) eine Warnung, unter `STATUS_DISK_ERROR_BYTES` (Standard 1 GiB, `1073741824`) ein Fehler. Liegen Fotos oder die Sicherung nur in einem Bucket, prüft die App den Platz dort nicht. Fehlt der Ordner, gibt es eine Warnung. Dieselbe Karte sagt auch, ob Datenbank und Redis antworten. `APP_VERSION`, `GIT_COMMIT`, `SOURCE_COMMIT` oder `COOLIFY_COMMIT` erscheinen nur, wenn die Umgebung sie setzt.

Keine dieser Variablen ist Pflicht. Ein leerer oder ungültiger Wert lässt den Standard stehen. Liegt die Fehler-Schwelle nicht unter der Warn-Schwelle, nimmt die App die Hälfte der Warn-Schwelle.

| Variable | Standard | Bedeutung |
| --- | --- | --- |
| `STATUS_DISK_WARN_BYTES` | `5368709120` | Warnung, sobald weniger frei ist |
| `STATUS_DISK_ERROR_BYTES` | `1073741824` | Fehler, sobald weniger frei ist |
| `STATUS_BACKUP_MAX_AGE_HOURS` | `26` | Ab diesem Alter ist eine tägliche Sicherung überfällig |
| `STATUS_EBAY_REFRESH_WARN_DAYS` | `14` | Refresh-Token läuft bald ab |
| `STATUS_JOB_GRACE_RATIO` | `0.25` | Zuschlag auf das Intervall eines wiederkehrenden Jobs |

### Ausgaben

Unter **Verkäufe** trägst du Ausgaben ein, die zu keinem einzelnen Artikel gehören, zum Beispiel Kartons oder Fahrten. Für den gewählten Zeitraum steht dort die Summe und der Gewinn nach Ausgaben. Einkauf, Gebühren und Versand eines Artikels stehen schon beim Verkauf und gehören nicht noch einmal hierher. Fehlt bei allen Verkäufen des Zeitraums der Einkaufspreis, bleibt auch der Gewinn nach Ausgaben leer. Die Ausgaben stehen in der lesbaren Sicherung und in den Unterlagen, nicht in der Verkaufs-CSV. Das ersetzt keine Steuerberatung.

An eine Ausgabe und an den Einkauf eines Artikels passen je bis zu 10 Belege als PDF oder Foto, höchstens 15 MB je Datei. Belege enthalten oft Namen und Adressen. Sie liegen deshalb in der Datenbank (Tabelle `receipts`) und nicht im Foto-Speicher, sind nur mit Anmeldung lesbar und stecken im Datenbank-Dump der Nacht-Sicherung. Fotos verkleinert der Server auf höchstens 2000 Pixel und entfernt Metadaten wie den Aufnahmeort. Wer eine Ausgabe löscht, löscht auch ihre Belege.

### Reservierung

Einen Artikel, der bereit oder online ist, legst du auf seiner Seite unter **Reservierung** für jemanden zurück, mit Name und Frist bis höchstens 90 Tage. Bis einschließlich dieses Tages senkt die App den Preis nicht, auch nicht über **Preis senken** im Bestand. Am letzten Tag und danach steht der Artikel auf **Heute**, bis du verlängerst, freigibst oder verkaufst. Nach der Frist läuft die Preissenkung weiter. Anzeigen ändert die Reservierung nicht: Bei eBay kann der Artikel trotzdem gekauft werden.

### Jahresabschluss

Der Plattform-Zähler unter **Verkäufe** gilt für das Kalenderjahr des gewählten Zeitraums. Nach dem Jahreswechsel zeigt **Letztes Jahr** den Stand des alten Jahres, **Alle** zeigt das laufende. Ein verkauftes Bundle zählt als ein Verkauf.

Ein Bundle, das sich nicht verkauft, lässt sich auf seiner Seite **auflösen**. Die Artikel stehen danach wieder auf „Bereit“ und lassen sich einzeln verkaufen. Solange eine Anzeige des Bundles läuft, geht das nicht. Solange ein Bundle noch nicht angeboten wird, kannst du dort auch einzelne Artikel herausnehmen, weitere hinzufügen und Titel und Beschreibung ändern.

**Unterlagen als ZIP** enthält für den gewählten Zeitraum `verkaeufe.csv`, `ausgaben.csv` und die Belege. Belege von Ausgaben zählen nach dem Tag der Ausgabe. Belege von Einkäufen sind dabei, wenn der Artikel im Zeitraum gekauft oder verkauft wurde; ohne Kaufdatum gilt der Tag, an dem der Artikel erfasst wurde. In `ausgaben.csv` steht bei jeder Ausgabe, welche Dateien dazugehören. Das ersetzt keine Steuerberatung.

### Was sich lohnt

Die Seite **Verkäufe & Gewinn** zeigt für den gewählten Zeitraum je Warenart Anzahl, Gewinn, Gewinn je Stück und Tage bis zum Verkauf. Der höchste Gewinn steht oben. Verkäufe ohne bekannten Einkaufspreis zählen bei der Anzahl, aber nicht beim Gewinn. Volle Retouren zählen mit, weil auch sie Geld kosten können. Ausgaben ohne Artikelbezug sind nicht abgezogen.

### Eigene Notiz

Am Artikel unter **Notiz** hältst du fest, was nur du wissen musst. Die Notiz steht in keiner Anzeige. Die Suche im Bestand findet sie, und nach dem Verkauf steht sie auf **Heute** bei der Sendung.

### Verworfene Artikel zurückholen

Verworfene Artikel stehen im Bestand unter **Archiv**. **Artikel zurückholen** bringt sie zurück zum Prüfen. Alte Anzeigen werden dabei nicht wieder geöffnet.

### Fotos ordnen und löschen

Tippe am Artikel auf ein Foto. In der großen Ansicht machst du es zum Titelbild, verschiebst es oder löschst es. Die Reihenfolge gilt für Galerie, ZIP, Teilen und neue eBay-Anzeigen. Ein Foto muss bleiben. Während einer Analyse und solange der Artikel auf eBay online ist, lässt sich kein Foto löschen.

### Etiketten mit QR-Code

Unter **Mehr**, **Etiketten** druckst du QR-Codes für Lagerorte und Artikel. Einzelne Artikel wählst du im Bestand über **Auswählen**, **Etiketten** oder am Artikel im Menü **⋯**. Ein Scan mit der Handykamera öffnet im Browser den Artikel oder alles, was an diesem Lagerort liegt. Das Handy muss Multimarkt dafür erreichen und angemeldet sein.

Die Codes enthalten die Adresse, unter der du Multimarkt beim Drucken geöffnet hast. Drucke deshalb nicht über `localhost`. Ändert sich die Adresse, brauchst du neue Etiketten. Der Bogen ist A4 mit 24 Etiketten zu 70 × 37 mm. Stell beim Drucken die Skalierung auf 100 %. In der Android-App geht Drucken nicht.

### Ähnlichen Artikel anlegen

Hast du das gleiche Stück noch einmal, wähle am Artikel im Menü **⋯** den Punkt **Ähnlichen Artikel anlegen**, auch bei verkauften Artikeln. Titel, Merkmale, Versandangaben und Lagerort kommen vom Vorbild. Fotos, Zustand, Mängel, Einkauf und Preis erfasst du neu. Übernommene Merkmale stehen in der Prüfung als unsicher. Was die neuen Fotos zeigen, geht vor, und bei einer anderen Kategorie fallen sie weg.

### Nachrichten an Käufer

Am Artikel stehen unter **Nachrichten an Käufer** Texte zum Kopieren, passend zum Stand: noch zu haben, reserviert, danke für den Kauf, abholbereit oder verschickt mit Sendungsnummer. Den Text kannst du vor dem Kopieren ändern, gesendet wird nichts. Der Preis steht nur drin, wenn er auf allen Portalen gleich ist, und Versand oder Abholung nur, wenn du sie erfasst hast.

### Gebundenes Geld

Unter **Mehr**, **Konto & Einstellungen** steht, wie viel Einkaufsgeld in unverkaufter Ware steckt, dazu die fünf Artikel, die am längsten liegen. Die Liegezeit zählt ab dem Einkaufsdatum, sonst ab dem Tag, an dem du den Artikel angelegt hast. Artikel ohne Einkaufspreis fehlen in der Summe und werden getrennt gezählt. Über **Einkaufspreise nachtragen** füllst du sie in einer Liste nacheinander aus. Verkaufte, archivierte und stornierte Artikel zählen nicht.

### Mehrere Artikel auf einmal ändern

Im **Bestand** wählst du über **Auswählen** bis zu 200 Artikel aus und setzt gemeinsam den Lagerort oder senkst den Preis um einen Prozentsatz. Vor dem Senken zeigt eine Vorschau den neuen Preis je Artikel. Es gelten dieselben Regeln wie bei der automatischen Senkung: nie unter den Mindestpreis, ohne Mindestpreis gar nicht, und nur für Artikel, die online sind. Verbundene eBay-Angebote ändert die App selbst, für andere Portale legt sie eine Aufgabe auf **Heute** an. Pause und Stopp der automatischen Senkung halten diese Aktion nicht auf. Die nächste automatische Senkung zählt ab dann neu.

### Suchaufträge im Ankauf

Unter **Ankauf** legst du bis zu 20 Suchaufträge mit Höchstpreis an. Der Server fragt eBay alle 30 Minuten je Auftrag einmal, also höchstens 960-mal am Tag. eBay erlaubt für die Browse API standardmäßig 5.000 Abfragen am Tag, die Preisrecherche nutzt denselben Topf. Gesucht wird nach Sofort-Kaufen-Angeboten in Deutschland, ohne Auktionen und ohne „defekt“. Nennt eBay einen festen Versandpreis, zählt er zum Höchstpreis. Was der erste Lauf findet, steht nur in der Liste. Spätere neue Treffer kommen zusätzlich als Mitteilung. Nötig sind `EBAY_CLIENT_ID` und `EBAY_CLIENT_SECRET`.

### Mitteilungen aufs Handy

Unter **Mehr**, **Mitteilungen** meldest du ein Gerät an. Es klingelt bei einem Verkauf, den der eBay-Abgleich erkannt hat, bei einer neuen Käuferfrage auf eBay, bei einer fehlgeschlagenen oder überfälligen Sicherung, bei einer abgelaufenen oder ungültigen eBay-Verbindung und bei neuen Treffern der Suchaufträge. Die App prüft das alle fünf Minuten und meldet jedes Ereignis einmal. Eine Störung klingelt erst wieder, wenn sie zwischendurch behoben war. Verkäufe von vor dem Einschalten bleiben still.

Die App muss über https geöffnet sein. Auf dem iPhone und iPad geht es ab iOS 16.4 und nur, wenn die App auf dem Home-Bildschirm liegt und von dort gestartet wird. Ist der Server aus, kann er nichts melden.

Der Text geht verschlüsselt über den Push-Dienst des Browsers (Apple, Google, Mozilla oder Microsoft). Käufernamen und Fehlerdetails stehen nicht darin, bei Käuferfragen steht der Anfang der Nachricht darin. Das Schlüsselpaar leitet die App aus `JWT_SECRET` ab, eine eigene Variable gibt es nicht. Wechselt `JWT_SECRET`, muss jedes Gerät neu einschalten.

### eBay-Bestellabgleich

Ist eBay verbunden, liest die App alle 15 Minuten die letzten Bestellungen (Sell Fulfillment, `getOrders`, Filter `lastmodifieddate`) und schlägt passende Artikel als **Verkauf erkannt** vor. Bestätigen schreibt denselben Verkauf wie der Knopf **Verkauft**: Preis, Datum, Käufer und Versand sind vorausgefüllt. Eine zweite Meldung für denselben Artikel wird zum Konflikt. Läuft die Anzeige noch auf einem anderen Portal, wird sie zum Beenden vorgemerkt. Ignorieren lässt den Artikel stehen. Auf **Einrichtung** steht **Jetzt abgleichen**. Die Vorschläge stehen auf **Heute**, unter **Verkäufe** und am Artikel.

Dafür braucht die Verbindung den Scope `sell.fulfillment.readonly`. Neue Verbindungen fragen ihn mit an. Eine ältere Verbindung ohne diesen Scope bleibt benutzbar fürs Einstellen. Einrichtung und Betriebsstatus bitten dann einmal um **Neu verbinden**. Der Abgleich fragt eBay in dem Fall nicht im Takt weiter. Der Knopf versucht es einmal.

Keine dieser Variablen ist Pflicht. `false`, `0`, `off` oder `no` schaltet nur den Zeitplan aus. Der Knopf bleibt.

| Variable | Standard | Bedeutung |
| --- | --- | --- |
| `EBAY_ORDER_SYNC_ENABLED` | an | Zeitplan aus, wenn `false`, `0`, `off` oder `no` |
| `EBAY_ORDER_SYNC_INTERVAL_MS` | `900000` | Abstand, 1 Minute bis 24 Stunden |
| `EBAY_ORDER_SYNC_LOOKBACK_HOURS` | `48` | Fenster über `lastmodifieddate`, 1 bis 720 Stunden |
| `EBAY_ORDER_SYNC_OVERLAP_MINUTES` | `60` | Zuschlag auf das Fenster, damit nichts zwischen zwei Läufen fehlt |

### Käuferfragen von eBay

Bekommt ein Gerät Mitteilungen, fragt die App alle fünf Minuten eBay nach ungelesenen Nachrichten von Käufern (Commerce Message, `getConversations`) und meldet jede einmal. Ein Tipp öffnet den passenden Artikel, geantwortet wird bei eBay. Die App liest nur, speichert den Text nicht und ändert den Lesestand nicht. Ein Zugang aus dem Internet zu deinem Rechner ist dafür nicht nötig. Nötig ist der Scope `commerce.message`, also einmal **Neu verbinden**. Lehnt eBay die Anmeldung wegen dieses Scopes ab, schaltet `EBAY_MESSAGES_ENABLED=false` die Funktion und die Anfrage danach aus.

### Sendungsnummer an eBay melden

Ist ein eBay-Verkauf über den Bestellabgleich bestätigt und der Artikel mit Sendungsnummer als verschickt markiert, steht am Artikel **An eBay melden**. Du wählst den Versanddienst, die App trägt die Nummer bei eBay ein (`createShippingFulfillment`), und die Bestellung gilt dort als verschickt. Gemeldet wird nur auf Knopfdruck und nur einmal. Kennt eBay die Sendung schon, übernimmt die App diesen Eintrag. Eine gemeldete Nummer änderst du bei eBay selbst. Verbindungen von vor dieser Funktion brauchen einmal **Neu verbinden**.

### eBay-Angebotsabgleich

Ist eBay verbunden, liest die App alle 30 Minuten den Zustand der eigenen Angebote auf ebay.de (Sell Inventory, `getOffer` und bei einer gelöschten Angebots-ID `getOffers` über die SKU). Dafür reicht der Scope `sell.inventory`, den die Verbindung zum Einstellen schon hat. Ein neues Scope ist nicht nötig.

Ein Angebot, das bei eBay beendet, zurückgezogen, nicht mehr vorrätig oder gelöscht ist, wird in der App als beendet markiert. Der Artikel bleibt liegen. Es entsteht kein Verkauf: Verkäufe schreibt der Bestellabgleich. Die automatische Preissenkung lässt diese Angebote aus. Weicht der Preis auf eBay ab, übernimmt die App ihn als Verkaufspreis und senkt danach von diesem Preis aus. Am Artikel, in der Bestandsliste und auf der Angebotskarte stehen der letzte Abgleich und, falls etwas abwich, „beendet“, „nicht mehr vorrätig“, „zurückgezogen“ oder „Preis von eBay übernommen“.

Auf **Einrichtung** steht **Angebote jetzt abgleichen**, neben **Jetzt abgleichen**. Ohne eBay-Verbindung tut der Lauf nichts und gilt als Erfolg. Ein einzelnes gelöschtes Angebot (404) beendet nur diese Karte und bricht den Lauf nicht ab.

Keine dieser Variablen ist Pflicht. `false`, `0`, `off` oder `no` schaltet nur den Zeitplan aus. Der Knopf bleibt.

| Variable | Standard | Bedeutung |
| --- | --- | --- |
| `EBAY_OFFER_SYNC_ENABLED` | an | Zeitplan aus, wenn `false`, `0`, `off` oder `no` |
| `EBAY_OFFER_SYNC_INTERVAL_MS` | `1800000` | Abstand, 1 Minute bis 24 Stunden |

### Serienerfassung und Vorlagen

Unter **Erfassen** schaltest du **Serienerfassung** ein. **Speichern & nächster Artikel** legt den Artikel an, speichert die Fotos und startet die Gemini-Analyse im Hintergrund (BullMQ-Queue `product-analysis`). Die Maske ist sofort wieder leer. Fehlgeschlagene Analysen bleiben am Artikel und lassen sich mit **Erneut analysieren** wiederholen.

Auf **Heute** steht die Liste **Zu prüfen**: laufende und fehlgeschlagene Analysen, Zustandsprüfung, Preis und Inserat. Beim Prüfen aus dieser Liste führt **Weiter zum nächsten** zum folgenden Artikel.

**Vorlagen** liegen unter Einrichtung und Mehr. Eine Vorlage speichert Lieferart, Maße, Versandkosten, Paketgröße, Abholhinweis, Rückgabe-Text und Zahlungsart, optional je Kategorie. **Vorlage anwenden** füllt nur leere Felder. **Alles ersetzen** überschreibt auch schon geänderte Werte.

Keine dieser Variablen ist Pflicht.

| Variable | Standard | Bedeutung |
| --- | --- | --- |
| `PRODUCT_ANALYSIS_ATTEMPTS` | `3` | Versuche der Hintergrund-Analyse, 1 bis 8 |

## Betrieb

Kurzer Überblick für den laufenden Betrieb. Ausführliche Coolify-Schritte stehen in [docs/DEPLOY-COOLIFY.md](docs/DEPLOY-COOLIFY.md).

### Lokaler Start

Windows: einmal `setup.ps1`, danach `start.ps1` ([STARTANLEITUNG.md](STARTANLEITUNG.md)).

Entwicklung mit Node.js 20, Postgres und Redis:

```bash
cd backend && cp .env.example .env && npm install && npm run migration:run && npm run start:dev
cd frontend && npm install && npm run dev
```

Vite leitet `/api` an Port 3000 weiter. Zugang ist der Wert von `APP_ACCESS_TOKEN`.

Ende-zu-Ende im Browser, ohne echte Gemini- oder eBay-Schlüssel:

```bash
npm run test:e2e
```

Der Befehl baut Frontend und Backend, wendet Migrationen an, startet die App gegen Postgres und Redis und fährt Playwright. Die Analyse kommt vom Stub `E2E_GEMINI_STUB=true`.

### Coolify-Deploy

In Coolify eine Compose-Ressource aus diesem Repo anlegen, Datei `docker-compose.coolify.yml`. Beim Start laufen die Migrationen, danach Nest. Schlüssel nur als Environment Variables in Coolify, nicht in Git. Details: [docs/DEPLOY-COOLIFY.md](docs/DEPLOY-COOLIFY.md).

### Datenbank-Migrationen

Das Schema kommt nur über TypeORM-Migrationen:

```bash
cd backend && npm run migration:run
```

Kein Auto-Sync und kein stilles Migrieren im Nest-Prozess. Im Container startet `docker/entrypoint.sh` denselben Befehl vor `node dist/main`.

### Nacht-Sicherung und Restore

Standard: jede Nacht 03:00 Europe/Berlin nach `BACKUP_DIR` (im Container `/data/backups`). Auf der Seite Einrichtung siehst du den letzten Lauf und kannst **Jetzt sichern**. Restore nur in eine **leere** Datenbank, App vorher anhalten, `pg_restore` Version 16:

```bash
cd backend
DATABASE_URL=postgres://USER:PASSWORD@localhost:5432/resale_leer \
UPLOAD_DIR=/pfad/zu/leerem/upload-ordner \
npm run backup:restore -- /pfad/zur/resaleos-YYYYMMDDTHHMMSSZ.tar.gz
```

`GET /api/export/download` ist die lesbare Abschrift, kein Datenbank-Restore.

### Betriebsstatus

`GET /api/system/status` (gleicher Zugang wie die anderen System-Routen) und die Karte oben auf **Einrichtung**. Die Antwort enthält Kennzahlen und `warnings` mit `info`, `warn` oder `error`.

### eBay-OAuth-Scopes

Neue Verbindungen fragen an:

- `sell.inventory`
- `sell.account`
- `commerce.identity.readonly`
- `sell.fulfillment.readonly`
- `sell.fulfillment`
- `commerce.message`

`sell.fulfillment.readonly` braucht der Bestellabgleich. Eine ältere Verbindung ohne diesen Scope bleibt fürs Einstellen nutzbar; Einrichtung und Betriebsstatus bitten dann um **Neu verbinden**. `sell.fulfillment` braucht nur die Versandmeldung. Fehlt es, sagt die App das beim Melden, alles andere läuft weiter.

### CI-Prüfungen

GitHub Actions fährt sieben getrennte Jobs:

1. **Backend** — Lint, Typprüfung, Unit-Tests, Produktions-Compile
2. **Frontend** — Lint, Vitest, Typecheck und Vite-Build
3. **Migrationen** — Postgres 16, `migration:run` zweimal
4. **Start** — Postgres und Redis, `/healthz` und `/ready`
5. **Docker-Image** — Coolify-Image bauen und starten
6. **Sicherung** — Backup und Restore mit `pg_dump` 16
7. **Ende-zu-Ende** — Playwright gegen die laufende App, Gemini nur als Stub. Bei Fehler liegen Trace und Report als Artifact.
