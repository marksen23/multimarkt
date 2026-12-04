# Personal Resale OS

Einzelverkäufer-Werkzeug: ein Zugangstoken, ein Nutzer, eine Wahrheit pro Artikel. NestJS-Backend, React/Vite-Frontend, PostgreSQL und Redis. Im Betrieb liefert das Backend das gebaute Frontend mit aus.

Der Code ist der aktuelle Stand. Die kopierten Entwürfe unter `docs/` sind nicht die Quelle, nach der gebaut wird.

## Start

**Auf dem eigenen Windows-Rechner (mit Handy-Zugriff):** siehe [STARTANLEITUNG.md](STARTANLEITUNG.md), also `setup.ps1` einmalig, danach `start.ps1`.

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

Kleinanzeigen lässt sich nicht über eine API veröffentlichen. Es gibt keine erlaubte Dritt-Schnittstelle. Die App bereitet Titel, Text, Preis und einen Kategorie-Vorschlag vor, dazu die Fotos als ZIP. Du kopierst, stellst selbst ein und bestätigst in der App, dass die Anzeige online ist. Wird der Artikel woanders verkauft, bleibt die andere Anzeige als „noch beenden“ stehen, bis du das bestätigst.

### Fotos ohne Bucket

Ohne `S3_BUCKET` schreibt die App nach `UPLOAD_DIR` auf die lokale Platte. Die Dateien verschwinden beim Neustart oder Deploy. Die Zeilen in der Datenbank bleiben und zeigen dann auf tote Links. Die Foto-Ansicht warnt in diesem Fall.

### Datenbank auf Render

Der kostenlose Render-Postgres-Plan läuft 30 Tage und verlängert sich nicht. Danach ist die Datenbank weg. Das ist kein Dauerlager. Entweder auf den kleinen bezahlten Plan wechseln oder regelmäßig exportieren.

### Sicherung

Unter **Sicherung** (`/sicherung`) liegt die lesbare Abschrift: Artikel, Einkäufe, Verkäufe, die Fotoliste und die Zahlen des Monats. Dieselbe Datei kommt über `GET /api/export/download`. Das ist kein Wiederherstellen der Datenbank.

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
