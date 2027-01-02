# Design, Etappe D: Desktop und Technik

Status: **PR offen**

Punkte 37 bis 39 aus „Multimarkt: Design-Prüfung und Plan“. Damit ist der Plan umgesetzt.

- [x] 37: Ab 1024 px sind Bestand und Verkäufe Tabellen, die Artikelseite hat zwei Spalten. Am Handy bleibt alles, wie es war.
- [x] 38: Die Schrift Inter kommt vom eigenen Server (`@fontsource-variable/inter`), kein Aufruf bei Google mehr.
- [x] 39: Jede Seite ist eine eigene Datei. Fehlt sie nach einem Deploy, lädt die App einmal neu (`lib/stale-page.ts`).

# Design, Etappe C: Bedienung am Handy

Status: **Gemergt (#88)**

Punkte 33 bis 36 aus „Multimarkt: Design-Prüfung und Plan“.

- [x] 33: Jedes Bedienelement ist am Handy auf mindestens 44 × 44 px antippbar. `e2e/tests/tap-targets.spec.ts` misst es auf 15 Seiten.
- [x] 34: Höchstens ein grüner Hauptknopf je Ansicht. Aktionen in Zeilen und Karten nutzen `variant="soft"`. Die Regel steht in `ui/Button.tsx`, derselbe Test prüft sie.
- [x] 35: Verkäufe zeigt zuerst Gewinn und Ausgaben oder Anzahl, der Rest ist aufklappbar. Beträge brechen nicht um. Ein erreichter Plattform-Zähler steht auch zugeklappt da.
- [x] 36: Ein einzeiliger Hinweis statt zwei Bannern, technische Details in der Einrichtung sind zugeklappt.

# Design, Etappe B: Seite „Bereit“ kürzen

Status: **Gemergt** (#87)

Punkte 31 und 32 aus „Multimarkt: Design-Prüfung und Plan“, dazu Reste aus Etappe A.

- [x] 31: Reihenfolge Preis, Texte je Portal, Portal-Empfehlung, Versand und Vorlage. Eine Portal-Karte ist offen, die anderen sind zu.
- [x] 31: Solange Versand oder Abholung offen ist, steht das über den Texten. Nach einer Änderung bietet die Seite „Texte neu erzeugen“ an.
- [x] 32: Version und Aufnahme eines Fotos stehen in der großen Ansicht statt unter jedem Foto.
- [x] Rest: „Erneut versuchen“ auf Verkäufe, Bundles, Sicherung, Wiedervorlage, Vorlagen und Verhandlung.
- [x] Rest: Die eBay-Adresse in der Einrichtung läuft bei 320 px nicht mehr über.

# Design, Etappe A: klare Fehler

Status: **Gemergt** (#86)

Punkte 24 bis 30 aus „Multimarkt: Design-Prüfung und Plan“.

- [x] 24: Der Kamera-Knopf fängt keine Tipps auf den Hauptknopf mehr ab.
- [x] 25: Fehlertexte auf Deutsch, mit „Erneut versuchen“. Ein Serverfehler heißt nicht mehr „Artikel nicht gefunden“.
- [x] 26: Filter und Suche im Bestand stehen nach „Zurück“ noch da. Neue Seiten beginnen oben, „Zurück“ landet an der alten Stelle.
- [x] 27: Dialoge halten den Fokus und geben ihn beim Schließen an den Auslöser zurück.
- [x] 28: Mitteilungen und Etiketten stehen im Menü am Desktop.
- [x] 29: Die Anmeldung nennt Coolify statt Render.
- [x] 30: Kontrast mindestens 4,5:1, eigener Titel je Seite, Bestand-Kopf passt auf 320 px.
- [ ] Am echten Handy prüfen (iPhone-Safari, Android-App).

Offen geblieben: Meldungen der Eingabeprüfung im Server (class-validator) sind noch englisch. Sie erscheinen nur, wenn die App selbst falsche Daten schickt.

---

# Lesezugang für Claude

Status: **Gemergt** (#84)

- [x] Eigenes Token, das nur `/api/mcp` öffnet. Ohne Token ist der Zugang aus.
- [x] Fünf lesende Werkzeuge, ohne Käufernamen und eigene Notizen.
- [ ] Auf dem Rechner von Markus verbinden.

---

# Käuferfragen von eBay aufs Handy

Status: **Gemergt** (#83)

- [x] Ungelesene Käufernachrichten alle fünf Minuten abfragen, jede einmal melden.
- [x] Hinweis in der Einrichtung, wenn der Verbindung ein neues Recht fehlt.
- [ ] Mit echtem eBay-Konto prüfen (braucht „Neu verbinden“ und eine echte Frage).

---

# Sendungsnummer an eBay melden

Status: **Gemergt** (#82)

- [x] Knopf am verschickten Artikel, nur bei bestätigter eBay-Bestellung.
- [x] Kein doppeltes Melden, auch nach abgebrochenem Versuch.
- [ ] Mit echtem eBay-Konto prüfen (braucht einen echten Verkauf und „Neu verbinden“).

---

# Bundle bearbeiten

Status: **Gemergt** (#81)

- [x] Einzelnen Artikel aus einem Bundle nehmen, solange es nicht angeboten wird.
- [x] Titel und Beschreibung ändern, Artikel auch zu einem bereiten Bundle hinzufügen.
- [x] „Listing anlegen“ ist gesperrt, solange das Bundle leer ist.

---

# Bundle auflösen

Status: **Gemergt** (#80)

- [x] Knopf am Bundle: die Artikel gehen zurück auf „Bereit“, das Bundle wandert zu den abgeschlossenen.
- [x] Schutz: nicht möglich, solange eine Anzeige des Bundles läuft.

---

# Was sich lohnt

Status: **Gemergt** (#79)

- [x] Gewinn, Gewinn je Stück und Verkaufsdauer je Warenart auf der Seite Verkäufe.
- [x] Hinweis bei unbekanntem Gewinn und bei wenigen Verkäufen.

---

# Eigene Notiz, verworfene Artikel zurückholen

Status: **Gemergt** (#78)

- [x] Notiz am Artikel, in der Suche, bei der Sendung und in der lesbaren Sicherung.
- [x] Zurückholen aus dem Archiv, nie direkt nach „Bereit“.

---

# Fotos löschen und ordnen

Status: **Gemergt** (#77)

- [x] Foto in der großen Ansicht löschen, verschieben, zum Titelbild machen.
- [x] Schutz: letztes Foto, laufende Analyse, laufende eBay-Anzeige.
- [x] Eine Verbesserung im Hintergrund holt ein gelöschtes Foto nicht zurück und überschreibt die Reihenfolge nicht.

---

# Etiketten mit QR-Code

Status: **Gemergt** (#76)

- [x] Etiketten für Lagerorte und Artikel, 24 je A4-Blatt, angefangene Bögen nutzbar.
- [x] Scan öffnet den Artikel oder genau diesen Lagerort im Bestand.
- [x] Warnung, wenn die Codes auf `localhost` zeigen würden.

---

# Ähnlichen Artikel anlegen

Status: **Gemergt** (#73)

- [x] Neuer Artikel mit Titel, Merkmalen, Versandangaben und Lagerort eines vorhandenen.
- [x] Übernommene Merkmale sind Vorschläge. Was die neuen Fotos zeigen, geht vor.

---

# Nachrichten an Käufer, Einkaufspreise nachtragen

Status: **Gemergt** (#72)

- [x] Texte zum Kopieren am Artikel, passend zu Reservierung, Verkauf und Versand.
- [x] Liste aller unverkauften Artikel ohne Einkaufspreis, zum Eintragen der Reihe nach.
- [x] „Einkauf gespeichert“ erscheint jetzt am Artikel.

---

# Gebundenes Geld

Status: **Gemergt** (#71)

- [x] Summe der Einkaufspreise unverkaufter Artikel auf der Kontoseite, neben dem Lagerwert.
- [x] Artikel ohne Einkaufspreis getrennt gezählt.
- [x] Die fünf Artikel, die am längsten liegen, mit Link.
- [x] Dabei gefunden: Erlös auf Konto und Heute kannte den Preis von Hand eingetragener Verkäufe nicht. Behoben.

---

# Reservierung

Status: **Gemergt** (#70)

- [x] Artikel mit Name und Frist zurücklegen, verlängern und freigeben. Der Name steht beim Verkauf als Käufer bereit.
- [x] Bis zur Frist ruht die Preissenkung, auch die gemeinsame im Bestand.
- [x] Am letzten Tag und danach steht der Artikel auf Heute.

---

# Jahresabschluss

Status: **Gemergt** (#69)

- [x] Der Plattform-Zähler folgt dem Jahr des gewählten Zeitraums. Vorher war das alte Jahr ab 1. Januar nicht mehr zu sehen.
- [x] Ein verkauftes Bundle zählt im Plattform-Zähler als ein Verkauf, nicht je Artikel.
- [x] Unterlagen eines Zeitraums als ZIP: Verkäufe, Ausgaben und alle Belege.

---

# Mehrere Artikel auf einmal ändern

Status: **Gemergt** (#68)

- [x] Auswahl im Bestand, auch alle sichtbaren auf einmal. Was ein Filter ausblendet, wird nicht mitgeändert.
- [x] Lagerort gemeinsam setzen oder entfernen.
- [x] Preis um einen Prozentsatz senken, mit Vorschau und nie unter den Mindestpreis.
- [ ] Senkung an einem echten eBay-Angebot prüfen. Wartet auf den Test mit dem echten eBay-Konto.

---

# Ausgaben

Status: Ausgaben **gemergt** (#66), Belege **gemergt** (#67)

- [x] Ausgaben ohne Artikelbezug auf der Seite Verkäufe: Betrag, Datum, Art und Notiz, dazu Ändern und Löschen.
- [x] Summe und „Gewinn nach Ausgaben“ für den gewählten Zeitraum, Ausgaben auch in der lesbaren Sicherung.
- [x] Belege als Foto oder PDF an Ausgabe und Einkauf. Sie liegen in der Datenbank: nur mit Anmeldung lesbar und immer in der Nacht-Sicherung.
- [ ] Beleg mit dem echten Handy fotografieren (Markus, nach dem Deploy).

---

# Suchaufträge im Ankauf

Status: **Gemergt** (#65)

- [x] Suchauftrag mit Höchstpreis und freiwilligem Mindestpreis, bis zu 20. Der Server sucht alle 30 Minuten auf eBay und meldet neue Treffer aufs Handy.
- [x] Der erste Lauf füllt nur die Liste. Fehler von eBay stehen am Auftrag, der nächste Lauf versucht es wieder.
- [ ] Mit echten eBay-Schlüsseln prüfen (Markus, nach dem Deploy).

---

# Fotos vom Handy teilen

Status: **Gemergt** (#64)

- [x] Knopf „Fotos teilen“ auf den Portal-Karten öffnet das Teilen-Menü mit allen Fotos in der Reihenfolge und Version des ZIP. Ohne Teilen-Menü (kein https, manche PC-Browser) fehlt der Knopf, das ZIP bleibt.
- [x] Dauert das Laden für den Browser zu lange, genügt ein zweiter Tipp; die Fotos liegen dann bereit.
- [ ] Auf einem echten Handy testen, auch ob die Portal-Apps die Bilder direkt annehmen (Markus). Braucht https.

---

# Zugangsprüfung

Status: **Gemergt** (#63)

- [x] Alle App-Routen verlangen ein gültiges Token. Ein Signatur-Header allein gilt nur noch auf `/webhooks/*` und wird dort geprüft.
- [x] `sale-events` verlangt jetzt ebenfalls ein Token. Ein Test prüft alle App-Routen; ohne Token bleibt nur die Rückkehr von eBay, sie ist über einen signierten Wert abgesichert.

---

# Mitteilungen aufs Handy

Status: **Gemergt** (#62)

- [x] Seite „Mitteilungen“ unter Mehr: Gerät ein- und ausschalten, Testmitteilung, Hinweis bei fehlendem https und auf dem iPhone ohne Home-Bildschirm.
- [x] Alle fünf Minuten: neuer erkannter eBay-Verkauf, fehlgeschlagene oder überfällige Sicherung, abgelaufene oder ungültige eBay-Verbindung. Jedes Ereignis einmal.
- [x] Schlüsselpaar aus `JWT_SECRET` abgeleitet, keine neue Variable. Versand nur an bekannte Push-Dienste, abgemeldete Geräte fallen heraus.
- [ ] Auf einem echten Handy einschalten und testen (Markus). Braucht https.

---

# Versand nach dem Verkauf

Status: **Gemergt** (#61)

- [x] Heute zeigt „Zu verschicken“ mit Lagerort, Käufer, Portal und Verkaufsdatum. Ein Tipp setzt „verschickt“, bei Abholung „übergeben“.
- [x] Am verkauften Artikel: Sendungsnummer (freiwillig), Rückgängig, Wechsel zwischen Versand und Übergabe.
- [x] Ein verkauftes Bundle ist eine Sendung. Volle Erstattungen fallen aus der Liste, eine Retoure ins Lager setzt den Versand zurück.
- [x] Bereits verkaufte Artikel bekommen bei der Migration „nicht erfasst“ und füllen die Liste nicht.
- [ ] Sendungsnummer an eBay melden. Wartet auf den Test mit dem echten eBay-Konto.

---

# Lagerort am Artikel

Status: **Gemergt** (#60)

- [x] Neue Spalte `items.storage_location`, freier Text bis 120 Zeichen, auch in der JSON-Sicherung. Der Ort erscheint in keiner Anzeige und geht nicht an die KI.
- [x] Eingabe beim Erfassen und am Artikel in jeder Phase. In der Serienerfassung bleibt der letzte Ort stehen.
- [x] Bestand zeigt den Ort in der Zeile, die Suche findet ihn.

---

# Fotos in den Bucket umziehen

Status: **Gemergt** (#59)

- [x] `npm run photos:migrate`: Probelauf als Standard, `-- --apply` kopiert Originale und verbesserte Fotos in `S3_BUCKET` und stellt die Adressen in `item_photos` um. Lokale Dateien bleiben liegen.
- [x] Vor der ersten Änderung an der Datenbank muss ein Foto über `S3_PUBLIC_URL_BASE` abrufbar sein. Ein abgebrochener Lauf lässt sich fortsetzen.
- [x] Geprüft gegen Postgres 16 und einen nachgebauten S3-Server: Probelauf, gesperrter Bucket, Umzug, zweiter Lauf, fehlende Datei. Nicht geprüft: echtes Cloudflare R2.
- [ ] R2 einrichten und den Befehl im Container ausführen (Markus).

---

# Browser-Tests: Serienerfassung, Vorlagen, Retoure

Status: **Gemergt** (#58)

- [x] `e2e/tests/batch-and-templates.spec.ts`: zwei Artikel in Serie erfassen, beide Hintergrund-Analysen (Stub) werden „bereit“, der Link führt in die Prüfung. Vorlage anlegen, auf einen bereiten Artikel anwenden, nach Neuladen noch da; ein eigener Wert bleibt beim erneuten Anwenden stehen, „Alles ersetzen“ überschreibt ihn.
- [x] `e2e/tests/refund.spec.ts`: echte Gebühr nachtragen, Teilerstattung mit Gebührenrückzahlung, dann volle Retoure zurück ins Lager; Status wieder „Bereit“, Verkäufe zeigt die Retoure.
- [x] Fehler dabei gefunden: `formatEur` (Verkaufsabschluss, Erstattungen, Bundles, Sicherung) schrieb `5.00 €` statt `5,00 €`. Nutzt jetzt `formatEuro`, mit Unit-Test.
- [ ] eBay einstellen und abgleichen gegen eine nachgebaute Schnittstelle. Wartet auf echte Antworten aus dem Test mit dem eBay-Konto.

---

# Betrieb absichern

Status: **Gemergt** (#57)

- [x] Abhängigkeiten per `npm audit fix` ohne Major-Sprünge aktualisiert (nur Lockfiles). Keine kritischen oder hohen Meldungen mehr.
- [x] `docs/DEPLOY-COOLIFY.md`: Scope `sell.fulfillment.readonly`, öffentlicher Foto-Speicher für eBay, Sicherung außerhalb des Servers.
- [ ] Aktuellen Stand in Coolify deployen, Betriebsstatus prüfen (Markus).
- [ ] Öffentlicher Foto-Speicher (`S3_*`) und externe Sicherung (`BACKUP_S3_*`) in Coolify (Markus).
- [ ] Ein echter Artikel von der Erfassung bis zum Verkauf über eBay, dabei Touch auf dem iPhone prüfen (Markus).

Bewusst offen: nur noch mittlere Meldungen (`glob`, `minimatch`, `uuid`, `cron-parser`, `semver`). Sie kommen über andere Pakete wie `typeorm`, `testcontainers`, `bullmq` und `vite-plugin-pwa` herein und lassen sich mit `npm audit fix` ohne inkompatible Versionswechsel nicht beheben.

---

# Nachtrag: gemergte Feature-PRs

- [x] #49 eBay-Bestellungen abgleichen, „Verkauf erkannt“
- [x] #50 Echte Gebühren, Versandkosten, Retouren
- [x] #51 eBay-Angebote mit dem Live-Stand abgleichen
- [x] #52 Serienerfassung und Vorlagen
- [x] #54 Playwright-Ende-zu-Ende-Test, Aufteilung großer Dateien, `docs/archiv/`
- [x] #56 Kanal-Karten behalten den gespeicherten Preis beim Neuerzeugen

Nicht verifiziert: Einstellen und Abgleich gegen ein echtes eBay-Konto.

---

# Interaktion — Nachzügler und Wächter

Status: **Gemergt** (#55)

- [x] `useSegmentIndicator` erkennt auch `aria-pressed` (Umschalter mit `role="group"`).
- [x] Gleitender Indikator für drei Umschalter, die #48 nicht erfasst hat: Erfassungsart (Einzeln / Serie, neu aus #52), Abholung / Versand, Original / Verbessert pro Foto (dafür `VersionToggle` aus `PhotoGallery` herausgelöst, weil die Hook pro Gruppe läuft).
- [x] „Zurück“ in der Erfassung mit `.tw-press`.
- [x] `npm run check:interaction` (`scripts/check-interaction.mjs`), in der CI nach dem Lint: verbietet Transitions auf anderes als transform/opacity, `active:scale-*`, `text-white` auf `bg-accent|danger|ink`, Segment-Gruppen ohne `<SegmentIndicator>`. Ausnahme per Kommentar `tw-ok: <Grund>` in derselben oder der Zeile davor.
- [x] Die fünf Filter-Pill-Gruppen (Ankauf, Bestand ×2, Bundles, Verkäufe) als begründete Ausnahme markiert.

---

# Kontrast: Text auf gefüllten Flächen

Status: **Gemergt** (#53)

- [x] Token `--color-danger-ink` (hell `#ffffff` 6,47:1 auf `#b91c1c`; dunkel `#450a0a` 8,51:1 auf `#fca5a5` — vorher Weiß 1,9:1). Button `danger`, ConfidenceCenter, PhotoCapture-„Entfernen?“.
- [x] PhotoGallery „Als Titelbild“: `text-white` auf `bg-accent` → `text-accent-ink` (dunkel vorher ≈ 1,9:1).
- [x] PhotoGallery Original/Verbessert: `bg-ink text-white` → `bg-ink text-bg` (dunkel vorher Weiß auf `#f4f4f5`, ≈ 1,1:1).
- [x] Foto-Overlays (`bg-ink/70 text-white`) → `bg-black/60`: im Dunkel-Modus war `ink` hell, das Overlay also hell unter weißer Schrift.

Review: auf `main@a6788d5` rebased; `npm run build` grün, `npm test` 45/45, `oxlint` 12 (identisch mit `main`). Neuer Code aus #49–#52 enthält keine weitere weiße Schrift auf Token-Flächen und keine Transitions.

---

# Interaktion — „Tactile Weightlessness“

Status: **Gemergt** (#48)

## Ziel
Jede Bedienung reagiert beim Drücken (nicht beim Loslassen), federt ohne Nachwippen zurück, animiert nur `transform`/`opacity`, ohne Layout-Shift. Marke, Typo, Props unverändert.

## Umgesetzt
- [x] `index.css`: Interaktions-Tokens (`--dur-*`, `--ease-press/release`, `--ease-spring-tactile/surface` als `linear()` aus simulierten Federn, `--press-scale` …), Farben `hairline`/`overlay-hover` (hell + beide Dunkel-Blöcke), Schicht `.tw-press`, `.tw-surface`, `.tw-indicator`, `.tw-seg`, `.tw-progress`, Touch-Hygiene global per `:where()`.
- [x] `Button`: Druck 0.96 in 60 ms, Hover-Lift −1 px nur bei feinem Zeiger, Hover-Farbe als Opacity-Ebene, Hairline statt Schatten, 1px-Border in allen Varianten; `loading` ohne Breitenänderung und ohne Grau-Sprung.
- [x] `MoreMenu`: bleibt gemountet, wächst aus der Trigger-Ecke; geschlossen `inert`; Escape gibt Fokus an den Auslöser zurück.
- [x] `Sheet`: Ein-/Ausblenden statt hartem Mount/Unmount (Exit 140 ms).
- [x] `Toast`: Aufsteigen beim Erscheinen, Ausblenden beim Schließen.
- [x] `AppShell`: Aktiv-Hintergrund der Seitenleiste gleitet beim Routenwechsel; Druck-Feedback für Nav, CTA, FAB.
- [x] `useSegmentIndicator` + `SegmentIndicator`: gleitender Aktiv-Hintergrund für 6 gleich breite Segment-Gruppen (Zustand ×2, Plattform, Farbschema, Preissenkung, Portal).
- [x] 3 Fortschrittsbalken von `width` auf `translateX` umgestellt.
- [x] Alle `transition-colors`/`transition`/`transition-all` entfernt (Farbwechsel sofort).

## Bewusst nicht umgesetzt
- Filter-Pills mit unterschiedlicher Breite (Bestand, Bundles, Ankauf, Verkäufe): kein gleitender Indikator — die Größe müsste mitanimiert werden (`width` bzw. verzerrendes `scaleX`). Sofortiger Farbwechsel + Touch-Hygiene.
- Rohe `<button>` in Seiten ohne `Button`-Primitive haben Touch-Hygiene, aber kein Druck-Feedback.
- Dunkel-Modus: Weiß auf `--color-danger` (#fca5a5) ≈ 1,9:1 — vorbestehend, braucht eigenes Token.

## Review
- `npm run build` grün, `npm test` 39/39, `oxlint` 11 Warnungen (unverändert gegenüber `main`).
- Laufzeit in Chromium gemessen (temporäre Harness-Seite + AppShell mit gemockter API): Druck-Skalierung 0.96, Hover −1 px; Busy-Button 103×44 vor/nach, Farbe unverändert; Menü nach 40 ms Opacity 0.75, Fokus auf erstem Eintrag; Sheet nach Schließen ausgehängt, `body.overflow` zurückgesetzt; Segment- und Nav-Indikator gleiten und enden exakt auf dem Ziel (`offsetLeft/Top`).

---

# Corporate Design & Workflow — Plan

Status: **Umgesetzt** (freigegeben: P1–P6, neue Navigation, Grün + Logo bleiben) (Branch `claude/admiring-ride-3je6me`)

## Ausgangslage (gemessen, nicht geschätzt)

- Token-System in `frontend/src/index.css` vorhanden (bg/surface/line/ink/accent/danger/warning), Akzent Grün `#059669`, Logo = 2×2-Raster.
- **Inkonsistenz:** 119 rohe Tailwind-Farbklassen (zinc/sky/amber/violet/indigo/orange/red …) in 13 Dateien umgehen die Tokens — v. a. `StatusBadge`, `DashboardPage`, `AccountPage`, `ItemDetailPage`.
- **Typo-Wildwuchs:** 69× `text-[11px]`, 28× `text-[10px]`, je 1× `[9px]`/`[13px]` — keine Typo-Skala.
- **Icons gemischt:** Emojis (📷 🖼 ✨ 📦 ⚠) neben SVG-Icons im selben Screen.
- **Bug:** `:root[data-theme="dark"]` definiert `--color-warning`/`--color-warning-soft` nicht → bei erzwungenem Dunkel-Modus hell-gelbe Warnflächen.
- **Workflow-Brüche:** `ItemDetailPage` (READY) zeigt drei konkurrierende Wege (DispositionPanel, „Angebotspaket erstellen“, „manuell“-Formular). Status-Farben folgen keiner Logik (READY und SOLD gleich grün, LISTED indigo, BUNDLED violett).
- Demo-Routen `/demo/*` sind produktiv erreichbar.
- PWA-Icon nur als SVG; für iOS-Homescreen und manche Android-Launcher fehlen 192×192/512×512-PNGs (Hinweis steht bereits in `vite.config.ts`).
- ~~Frontend-Build war rot~~ (8 Typfehler + typografische Anführungszeichen in `ItemDetailPage`) — **behoben** vor Planbeginn.

## Leitprinzip

**„Ein Artikel — ein nächster Schritt.“** Jeder Screen hat genau eine primäre Aktion (unten, daumenerreichbar). Alles andere ist sekundär (Ghost-Button oder „⋯“-Menü).

## 1. Marke

- Name bleibt **Personal Resale OS**, Kurzform **Resale OS** (wie im PWA-Manifest).
- Logo: bestehendes 2×2-Raster bleibt; Regeln: Mindestgröße 16 px, Schutzzone = ¼ Kantenlänge, nur Akzentfarbe oder Weiß auf Akzent.
- Tonalität der Texte: Du-Form, Verben statt Substantive („Prüfen“, nicht „Prüfung nötig“), keine Fachbegriffe wie „Canonical Listing“ in der UI.

## 2. Farbsystem (Tokens)

Neutrals + Akzent bleiben. Neu: **Phasen-Farben**, die genau den Workflow abbilden — Farbe = Phase, nicht Zufall:

| Phase (UI-Name) | Backend-Status | Token | Bedeutung |
|---|---|---|---|
| Erfassen | NEW, ANALYZING | `--color-phase-capture` (Blau) | System arbeitet |
| Prüfen | REVIEW_REQUIRED | `--color-phase-review` (Amber) | Du bist dran |
| Inserieren | READY | `--color-phase-ready` (Akzent-Grün) | Bereit zum Verkauf |
| Online | LISTED, BUNDLED | `--color-phase-live` (Indigo) | Wartet auf Käufer |
| Verkauft | SOLD | `--color-phase-done` (Grün, kräftig) | Geld verdient |
| Konflikt | SALE_CONFLICT | `--color-danger` | Sofort handeln |
| Archiv | CANCELLED, ARCHIVED | `--color-ink-faint` | Erledigt |

Je Phase `-fg` und `-soft`, Light + Dark. Kontrast ≥ 4.5:1 für Text prüfen. Dark-Mode-Warning-Bug wird dabei behoben.

## 3. Typografie (Inter bleibt)

Fünf Stufen als `@theme`-Tokens, ersetzen alle `text-[Npx]`:

| Token | Größe/Gewicht | Einsatz |
|---|---|---|
| `text-display` | 24/800, tight | Seitentitel |
| `text-title` | 17/700 | Karten-/Abschnittstitel |
| `text-body` | 14/400–500 | Fließtext, Inputs |
| `text-label` | 12/600 | Feldlabels, Meta |
| `text-micro` | 11/700 uppercase, +0.06em | Badges, Abschnitts-Kicker |

Preise immer `tabular-nums`, 800.

## 4. Form, Raum, Tiefe

- Radius: 10 px Controls · 16 px Karten · voll für Pills/FAB.
- Abstände: 4er-Raster; Seitenrand mobil 16 px; Karten-Innenabstand 16 px.
- Tiefe: nur 2 Stufen — `shadow-card` (ruhend) und `shadow-float` (Sticky-Bar, Sheet, FAB).
- Bewegung: 150 ms ease-out für Zustände, 250 ms für Sheets; `prefers-reduced-motion` respektieren.
- Touch-Ziele ≥ 44 px.

## 5. Ikonografie

Ein `Icon`-Komponentensatz (24er-Raster, 1.8 Stroke, aktiv 2.2) — ersetzt alle Emojis. Benötigt: camera, image, sparkle, package, alert, check, refresh, copy, external, more, plus, home, inbox, search, user, trash, tag.

## 6. Komponenten-Bibliothek (`frontend/src/ui/`)

- `Button` — primary / secondary / ghost / danger · sm / md / lg · loading-State
- `Card` — Standardfläche mit optionalem Phasen-Rand
- `PhaseBadge` — ersetzt `StatusBadge`, nutzt Phasen-Tokens
- `PhaseStepper` — 5 Phasen (Erfassen → Prüfen → Inserieren → Online → Verkauft)
- `ActionBar` — sticky unten, genau eine Primäraktion (+ optional eine sekundäre)
- `Sheet` — Bottom-Sheet für Bestätigungen (ersetzt z. B. das neue Listing-Panel, Verwerfen, Als-verkauft)
- `Field` — Label + Input + Hilfe/Fehler + Zeichenzähler
- `EmptyState`, `Skeleton` (vereinheitlicht)
- `Icon`

## 7. Workflow & Informationsarchitektur

### Navigation (mobil, 5 Slots)

| Heute | Bestand | **＋ Erfassen** | Ankauf | Mehr |
|---|---|---|---|---|
| Aufgaben-Inbox: nur Artikel mit nächstem Schritt, sortiert nach Dringlichkeit (Konflikt › Prüfen › Inserieren › Online > 14 Tage) | Alle Artikel, gefiltert nach Phase (Chips), Suche, Kennzahlen | öffnet direkt Kamera | unverändert | Bundles, Konto, Darstellung, Abmelden |

Desktop: gleiche Struktur in der Sidebar. Badge-Zahl hängt an „Heute“.

### Artikel-Lebenslauf (ein Screen, phasengesteuert)

```
Erfassen ──► Prüfen ──► Inserieren ──► Online ──► Verkauft
 Foto          KI-Vorschläge  Preis + Texte   „Verkauft?“   Erlös
 (auto-        bestätigen     je Portal        bestätigen
  Analyse)                    kopieren
```

- **Erfassen:** FAB → Kamera → Foto(s) → Analyse startet automatisch; Fortschritt im Artikel.
- **Prüfen:** nur unsichere Felder zeigen, jedes mit „Passt“ / Bearbeiten; ActionBar: „Alles bestätigen“.
- **Inserieren:** Angebotspaket wird **Teil der Artikelseite** (kein separater Konzeptbruch); oben Preis, darunter Portal-Karten mit „Alles kopieren“ + „Portal öffnen“; ActionBar: „Inseriert ✓“ → Sheet mit Preis. Das alte „manuell“-Formular wandert in „⋯ › Manuell bearbeiten“.
- **Online:** Karte mit Portal-Status, „Text erneut kopieren“; ActionBar: „Verkauft“ → Sheet mit tatsächlichem Verkaufspreis.
- **Verkauft:** Erlös-Zusammenfassung; ActionBar: „Nächsten Artikel erfassen“ (schließt die Schleife).
- Sekundäraktionen (Verwerfen, Bündeln, Neu analysieren) immer im „⋯“-Menü oben rechts.

### Aufräumen

- `/demo/*`-Routen aus dem Produktiv-Build entfernen (nur bei `import.meta.env.DEV`).
- `DispositionPanel` nur noch als Hinweis in „Inserieren“, nicht als eigener Block.

## Umsetzungsphasen (je ein Commit, je `tsc` + `vite build` grün)

- [x] **P1 Tokens:** Phasen-Farben, Typo-Skala, Radius/Schatten in `index.css`; Dark-Warning-Bug fixen; PNG-App-Icons 192/512 aus dem Logo erzeugen
- [x] **P2 Primitives:** `ui/` mit Icon, Button, Card, PhaseBadge, PhaseStepper, ActionBar, Sheet, Field
- [x] **P3 Migration:** 13 Dateien von Rohfarben/`text-[Npx]`/Emojis auf Tokens + Primitives (rein visuell, kein Verhaltenswechsel)
- [x] **P4 Navigation:** Heute / Bestand / Erfassen / Ankauf / Mehr
- [x] **P5 Artikel-Flow:** ItemDetail + Angebotspaket zu einem phasengesteuerten Screen; ActionBar + Sheets
- [x] **P6 Verifikation:** Playwright-Screenshots 390 px + 1280 px, hell/dunkel, jede Phase; Kontrast-Check; Ergebnis unten dokumentieren

## Risiken

- P5 ist der größte Eingriff (ItemDetailPage ~1000 Zeilen, AngebotspaketPage ~670) — Regressionen im Statusfluss möglich; daher P3 strikt verhaltensneutral und P5 separat.
- Kein Test-Setup für das Frontend gefunden → Verifikation über Typecheck, Build und Screenshots, nicht über Unit-Tests.

## Review

**Ergebnis (gemessen):**
- `npm run build` (Frontend, wie in `render.yaml`) grün; `nest build` (Backend) grün; `oxlint` 0 Fehler.
- 0 rohe Tailwind-Farbklassen, 0 `text-[Npx]`, 0 Emoji-Icons im Frontend (vorher 119 / 99 / viele).
- axe-core WCAG 2 A/AA auf 12 Seiten × hell/dunkel: 0 Verstöße. Gegenprobe: ein eingeschleustes Element mit dem alten Grau `#a3a3a1` wird als 2.35:1 erkannt.
- Playwright-Screenshots 390 px / 1280 px, hell/dunkel, alle Artikelphasen gegen gemockte API: keine Laufzeitfehler.

**Abweichungen vom Plan / Zusatzfunde:**
- Akzent `#059669` → `#047857` und `ink-faint` → `#71716e`, weil die alten Werte AA verfehlten (3.77:1 bzw. 2.53:1).
- „Inseriert“ fasst für Kleinanzeigen prepare-listing → Projektion → publish → confirm-published zusammen (vorher 4 manuelle Klicks).
- „Verkauft“ meldet über die Online-Projektion mit echtem Verkaufspreis (vorher ging der Preis bei item-level mark-sold verloren).
- Vorbestehende Fehler behoben: Prüf-CTA und ConfidenceCenter-CTA lagen mobil hinter der Navigation (`position: fixed`); Portal-Zeile in ListingsManager lief horizontal über.

**Nicht verifiziert:** Verhalten gegen das echte Backend (insb. die Kleinanzeigen-Kette und `publish` mit Capability-Check) — nur gegen Mocks getestet. Kein Gerätetest auf echtem Android-Telefon.

