# Lessons

## 2026-10-11 — „Typecheck sauber“ war falsch

**Was passiert ist:** `npx tsc --noEmit` im Frontend meldete keine Fehler. Die Root-`tsconfig.json` hat aber `"files": []` mit Projekt-Referenzen, d. h. dieser Aufruf prüft **nichts**. Zusätzlich war `frontend/node_modules` gar nicht installiert. Der Branch baute in Wahrheit nicht (typografische Anführungszeichen in JSX, veraltete Typen) — ein Render-Deploy wäre gescheitert.

**Regeln:**
- Verifikation im Frontend nur mit `npm run build` (= `tsc -b && vite build`), nie mit `tsc --noEmit` im Root.
- Vor jeder Verifikation prüfen, dass `node_modules` existiert (`npm ci --include=dev`).
- Bei Deploy-Anleitungen den exakten Build-Befehl aus `render.yaml` lokal ausführen, bevor „deploybar“ behauptet wird.

## 2026-10-11 — Doppeltes PWA-Manifest

**Was passiert ist:** Ein handgeschriebenes `public/manifest.json` wurde angelegt, obwohl `vite-plugin-pwa` bereits Manifest + Service Worker erzeugt.

**Regel:** Vor dem Hinzufügen von Infrastruktur (Manifest, SW, Config) `vite.config.ts` und `package.json` auf vorhandene Plugins prüfen.

## 2026-12-14 — ResizeObserver brach die Indikator-Animation ab

**Was passiert ist:** `useSegmentIndicator` legte den `ResizeObserver` im selben Effekt an wie die Platzierung (Deps `[selected]`). Der Observer feuert direkt nach `observe()` einmal — mit „ohne Animation platzieren“. Ergebnis: Der Indikator sprang bei jeder Auswahl, statt zu gleiten. Gefunden erst durch Messen der Transform-Werte 60 ms nach dem Klick, nicht durch Build oder Screenshot.

**Regeln:**
- Observer (Resize/Intersection) in einen eigenen Effekt pro Element, und den ersten Callback ignorieren, wenn er nur den Ausgangszustand meldet.
- Animationen per Zwischenwert prüfen (Wert nach ~60 ms ≠ Start und ≠ Ziel), nicht nur Endzustand.
- Playwright: API-Mocks per Regex auf den Origin + `/api/` routen; das Glob `**/api/**` fängt auch Vite-Module unter `src/api/` ab.
