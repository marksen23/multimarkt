# Deploy mit Coolify

Der gleiche Stand läuft weiter über Render (`render.yaml`). Coolify ist ein zweiter Weg, kein Ersatz. Die Blueprint-Datei bleibt unverändert.

## Dateien

- `Dockerfile` baut Frontend und Backend und startet Nest als Nutzer `appuser` (UID 1001) auf `$PORT` (Standard 3000).
- `.dockerignore` hält `node_modules`, Build-Artefakte und Env-Dateien aus dem Build-Kontext.
- `docker-compose.coolify.yml` startet die App, PostgreSQL 16 (`postgres:16-alpine`) und Redis 7 (`redis:7-alpine`).

Beim Containerstart läuft `npm run migration:run` (TypeORM-CLI auf den `.ts`-Migrationen), danach `node dist/main`. Es gibt kein `synchronize` und kein stilles `migrationsRun` im Nest-Prozess.

## In Coolify anlegen

1. Neue Ressource aus dem Git-Repository, Build Pack **Docker Compose**.
2. Docker Compose Location: `docker-compose.coolify.yml`.
3. Compose-Deployment auf dem normalen Weg lassen, nicht auf **Raw**. Coolify hängt den Proxy selbst an. Eigene Traefik-Labels sind dann nicht nötig.
4. Domain der App mit internem Port, zum Beispiel `https://resale.example.com:3000`. Der Zusatz `:3000` ist der Container-Port, nicht der öffentliche Port. Die Variable `SERVICE_URL_APP_3000` in der Compose-Datei macht dasselbe.
5. Deploy starten. In den Logs der App muss die Migrationszeile von TypeORM erscheinen, danach lauscht Nest.

Die App hat kein `ports:`-Mapping auf `0.0.0.0`. Postgres und Redis ebenfalls nicht. Alle drei Dienste hängen nur am Compose-Netzwerk `internal`. Coolify erreicht die App über dieses Netz.

## Variablen

Coolify erzeugt die Werte zu den `SERVICE_*`-Namen beim Laden der Compose-Datei. Sie stehen nicht im Git.

| Name in Coolify | Verwendung |
| --- | --- |
| `SERVICE_USER_POSTGRES` | Datenbankbenutzer |
| `SERVICE_PASSWORD_64_POSTGRES` | Datenbankpasswort, ohne Sonderzeichen, damit die URL gültig bleibt |
| `SERVICE_PASSWORD_64_APPTOKEN` | `APP_ACCESS_TOKEN` |
| `SERVICE_REALBASE64_64_JWT` | `JWT_SECRET`. Verschlüsselt das in der Einrichtung gespeicherte eBay-Refresh-Token (AES-256-GCM) und liefert das Schlüsselpaar für Mitteilungen aufs Handy. Der Zugang zur App bleibt das Access-Token. |
| `SERVICE_PASSWORD_64_INTERNAL` | `INTERNAL_SERVICE_TOKEN` |
| `SERVICE_PASSWORD_64_WEBHOOK` | `WEBHOOK_SECRET_KLEINANZEIGEN` |

`APP_USER_ID` ist fest `00000000-0000-0000-0000-000000000000` und muss zur Zeile aus der Migration `SeedSingleUser` passen.

`PUBLIC_BASE_URL` übernimmt die von Coolify erzeugte URL. Für Foto-Links, die ein externer Dienst abruft, muss diese URL von außen erreichbar sein.

Leer lassen, solange Beispielwerte reichen: `GEMINI_API_KEY`, `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`, `EBAY_RU_NAME`, `EBAY_REFRESH_TOKEN`, `EBAY_FULFILLMENT_POLICY_ID`, `EBAY_PAYMENT_POLICY_ID`, `EBAY_RETURN_POLICY_ID`, `EBAY_MERCHANT_LOCATION_KEY`, `EBAY_PICKUP_FULFILLMENT_POLICY_ID`, `EBAY_ENVIRONMENT`, `EBAY_TOKEN_SECRET`, `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL_BASE`, `BACKUP_S3_BUCKET`, `BACKUP_S3_REGION`, `BACKUP_S3_ENDPOINT`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, `BACKUP_S3_PREFIX`. Ein echter Wert wird nur im Coolify-UI eingetragen. Der Platzhalter `unused-mock-provider-active` lässt die Quelle ebenfalls aus. Welche Namen der Code liest, steht in `backend/.env.example`.

Ohne diese Schlüssel erfindet die App keine Fotomerksmale, keine Preise und keine Anzeigen. Oben in der Oberfläche steht dann, was fehlt. Stattdessen gibt es Links auf die Suche bei Kleinanzeigen, eBay, Vinted und Facebook. Die App ruft diese Seiten nicht ab.

So schaltest du eine Quelle scharf:

1. In Coolify die App öffnen, dann **Environment Variables** (nicht die Compose-Datei im Git).
2. Den Namen exakt so eintragen, den Wert nur dort speichern, Redeploy starten.
3. Die Leiste in der App verschwindet für die gesetzte Quelle, sobald der neue Prozess läuft.

| Variable | Wofür | Woher |
| --- | --- | --- |
| `GEMINI_API_KEY` | Bildanalyse, Titel, Beschreibung, Web-Preisrecherche, Ankaufsuche, Bildoptimierung | [Google AI Studio](https://aistudio.google.com/apikey), „API key“ anlegen |
| `GEMINI_VISION_MODEL` | optional. Welches Modell die Fotos liest. Leer bleibt `gemini-flash-latest`. | nur setzen, wenn ein anderes Modell gewünscht ist, zum Beispiel `gemini-2.5-flash` |
| `EBAY_CLIENT_ID` | aktive Angebote auf eBay.de (Browse API) und der Start der Kontoverbindung. Zusammen mit dem Secret. | [eBay Developer](https://developer.ebay.com/my/keys): Keyset **Production**, Feld App ID (Client ID). Sandbox-Schlüssel liefern nicht den echten Markt. Abgeschlossene Verkäufe gibt diese API nicht her. |
| `EBAY_CLIENT_SECRET` | dasselbe Keyset, Feld Cert ID (Client Secret) | dieselbe Seite |
| `EBAY_RU_NAME` | RuName für „Mit eBay verbinden“. Die angenommene Weiterleitungsadresse muss `{PUBLIC_BASE_URL}/api/system/ebay/callback` sein. Scopes `sell.inventory`, `sell.account`, `commerce.identity.readonly`, `sell.fulfillment.readonly` (Bestellabgleich), `sell.fulfillment` (Versandmeldung), `commerce.message` (Käuferfragen). | eBay-Entwicklerkonsole, User Tokens, RuName |
| `EBAY_REFRESH_TOKEN` | nur noch Ersatz, wenn auf der Seite Einrichtung kein Konto verbunden ist | sonst nicht mehr eintragen |
| `EBAY_FULFILLMENT_POLICY_ID` | nur noch Ersatz für die Versandrichtlinie | Seite Einrichtung |
| `EBAY_PAYMENT_POLICY_ID` | nur noch Ersatz für die Zahlungsrichtlinie | Seite Einrichtung |
| `EBAY_RETURN_POLICY_ID` | nur noch Ersatz für die Rückgaberichtlinie | Seite Einrichtung |
| `EBAY_MERCHANT_LOCATION_KEY` | nur noch Ersatz für den Lagerstandort | Seite Einrichtung, oder dort anlegen |
| `EBAY_PICKUP_FULFILLMENT_POLICY_ID` | nur noch Ersatz für die Abholung | Seite Einrichtung |
| `EBAY_ENVIRONMENT` | leer oder `production`. `sandbox` nur mit Sandbox-Token | — |
| `READ_ACCESS_TOKEN` | optional. Schaltet den Lesezugang für Claude unter `/api/mcp` ein. Leer heißt aus. | selbst erzeugen, mindestens 32 Zeichen, zum Beispiel mit `openssl rand -hex 32` |
| `EBAY_TOKEN_SECRET` | optional. Überschreibt `JWT_SECRET` als Schlüssel für das gespeicherte Refresh-Token. | nur setzen, wenn ein eigener Schlüssel gewünscht ist |

Ohne verbundenes Konto und ohne die drei Richtlinien plus Standort legt die App keine eBay-Anzeige an und erfindet keine Anzeigennummer. Die Seite Einrichtung zeigt den nächsten Schritt. Ein gesetzter Coolify-Wert gilt nur, solange in der App nichts gespeichert ist. Kleinanzeigen hat keine Schnittstelle: Titel, Text, Preis, Kategorie und ein Foto-ZIP werden zum Kopieren vorbereitet.

`PUBLIC_BASE_URL` setzt Coolify über `SERVICE_URL_APP_3000`. Die Bildanalyse liest lokale Fotos aus dem Volume `uploads` und muss diese URL dafür nicht von außen abrufen. Eine fremde http(s)-Bildadresse wird weiter über diese Basis geholt.

Für eBay gilt das nicht: eBay holt die Fotos selbst und nur von einer öffentlichen https-Adresse. Fotos aus dem Volume `uploads` lehnt die App beim Einstellen ab. Vor der ersten eBay-Anzeige deshalb `S3_BUCKET` und die übrigen `S3_*`-Variablen setzen, mit `S3_PUBLIC_URL_BASE` als öffentlicher https-Basis. Schon gespeicherte Fotos ziehen danach mit einem Befehl um.

Mitteilungen aufs Handy brauchen keine Variable, aber eine https-Adresse für die App und ausgehende Verbindungen zu `*.push.apple.com`, `fcm.googleapis.com`, `*.push.services.mozilla.com` oder `*.notify.windows.com`, je nach Browser.

### Vorhandene Fotos in den Bucket umziehen

Zuerst auf der Seite Einrichtung **Jetzt sichern**, solange `S3_BUCKET` noch leer ist: Nur dann liegen die Fotodateien mit im Archiv. Dann die `S3_*`-Variablen setzen, neu deployen und in Coolify das Terminal des App-Containers öffnen:

```bash
npm run photos:migrate              # Probelauf, ändert nichts
npm run photos:migrate -- --apply   # kopiert und stellt die Adressen um
```

Der Befehl lädt das erste Foto hoch und ruft es über `S3_PUBLIC_URL_BASE` ab. Klappt das nicht, bricht er ab, bevor er die Datenbank ändert. Nach einem Abbruch macht ein neuer Lauf beim Rest weiter. Die Dateien im Volume `uploads` bleiben liegen. Fehlt eine Datei auf der Platte, nennt der Befehl sie und lässt ihre Adresse unverändert.

Das Ankaufportal (momox und vergleichbare Portale) hat keine angebundene Schnittstelle. Der Richtwert bleibt ein Beispiel und hebt die Schmerzgrenze nicht an.

## Daten

Benannte Volumes: `db-data` (Postgres), `redis-data` (AOF), `uploads` (liegt auf `UPLOAD_DIR`, im Container `/app/backend/uploads`), `backups` (liegt auf `BACKUP_DIR`, im Container `/data/backups`). Ohne `S3_BUCKET` bleiben Fotos im Volume `uploads`. Die Nacht-Sicherung schreibt Dump und Foto-Archiv nach `/data/backups`. Redis läuft mit `maxmemory-policy noeviction`, weil BullMQ das braucht, und ohne eigenes Passwort, weil der Port nicht am Host hängt.

Das Volume `backups` liegt in Docker. Ein Redeploy löscht es nicht. Es liegt aber nicht als Ordner auf der Platte, den du einfach kopierst. Dafür die Zeile in `docker-compose.coolify.yml` tauschen:

```yaml
volumes:
  - /pfad/auf/dem/server/resaleos-backups:/data/backups
```

Den Ordner vorher anlegen und dem Benutzer im Container geben. Der Prozess läuft als UID 1001:

```bash
sudo mkdir -p /pfad/auf/dem/server/resaleos-backups
sudo chown 1001:1001 /pfad/auf/dem/server/resaleos-backups
```

Ohne diesen Ordner, oder wenn er root gehört, schlägt die Sicherung fehl. Auf der Seite Einrichtung steht dann der Fehler. Die App läuft weiter.

Zeitplan und Aufbewahrung, alles optional, weil die Defaults schon passen:

| Variable | Default |
| --- | --- |
| `BACKUP_ENABLED` | an. `false` schaltet nur die Nacht aus, nicht den Knopf. |
| `BACKUP_CRON` | `0 3 * * *` |
| `BACKUP_TIMEZONE` | `Europe/Berlin` |
| `BACKUP_DIR` | `/data/backups` (in der Compose-Datei gesetzt) |
| `BACKUP_RETAIN_DAILY` | `7` |
| `BACKUP_RETAIN_WEEKLY` | `4` |

`BACKUP_S3_*` ist ein zweites Ziel, zum Beispiel Cloudflare R2. Ohne `BACKUP_S3_BUCKET` gibt es nur den Ordner. Das ist nicht derselbe Bucket wie `S3_BUCKET` für die Fotos. Liegen die Fotos schon in `S3_BUCKET`, enthält die Sicherung die Liste der Schlüssel und nicht die Dateien noch einmal.

Der Ordner liegt auf derselben Maschine wie die Datenbank. Läuft Coolify auf dem eigenen PC, schützt erst das zweite Ziel vor einem Plattenausfall. Zur Uhrzeit aus `BACKUP_CRON` muss der PC an sein.

Wiederherstellen, im App-Container, nur in eine leere Datenbank. Die App vorher anhalten, sonst schreibt sie währenddessen.

```bash
# leere Datenbank auf dem Postgres des Stacks anlegen, dann:
DATABASE_URL=postgres://USER:PASSWORD@postgres:5432/resale_os_leer \
UPLOAD_DIR=/app/backend/uploads \
npm run backup:restore -- /data/backups/resaleos-YYYYMMDDTHHMMSSZ.tar.gz
```

Danach die alte Datenbank beiseitelegen und die wiederhergestellte auf den Namen schalten, den `DATABASE_URL` der App benutzt, oder die URL auf die neue Datenbank zeigen. Fotos aus einem lokalen Archiv landen in `UPLOAD_DIR` und überschreiben Dateien mit demselben Namen. Fotos aus S3 bleiben im Foto-Bucket. Der wiederhergestellte Stand verweist auf dieselben Schlüssel. `pg_dump` und `pg_restore` im Image sind Version 16, passend zu `postgres:16`.

## Prüfungen

- `GET /healthz` ist die Liveness-Prüfung (Docker-`HEALTHCHECK` und Render nutzen denselben Pfad). Antwort 200, sobald der Prozess lauscht.
- `GET /ready` prüft Postgres (`SELECT 1`) und Redis (`PING`). Beide in Ordnung: 200 und `{ "status": "ready", ... }`. Sonst 503.
- Der BullMQ-Consumer für `sale-conflict-evaluation` läuft im selben Prozess wie die HTTP-API.

## Lokal gegen diese Compose-Datei

Nur Platzhalter, keine echten Schlüssel. Die Namen müssen dieselben sein, die Coolify sonst füllt:

```bash
export SERVICE_USER_POSTGRES=resale
export SERVICE_PASSWORD_64_POSTGRES=local-only-change-me
export SERVICE_PASSWORD_64_APPTOKEN=local-only-access-token
export SERVICE_REALBASE64_64_JWT=local-only-jwt-secret
export SERVICE_PASSWORD_64_INTERNAL=local-only-internal-token
export SERVICE_PASSWORD_64_WEBHOOK=local-only-webhook-secret
docker compose -f docker-compose.coolify.yml up --build
```

Die App ist dabei absichtlich nicht auf dem Host veröffentlicht. Aus dem App-Container heraus: `http://127.0.0.1:3000/healthz`, `/ready` und `/`.
