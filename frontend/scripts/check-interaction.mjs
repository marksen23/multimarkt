#!/usr/bin/env node
// Prüft die Interaktions-Regeln („Tactile Weightlessness“) im Frontend-Code.
// Läuft in der CI nach dem Lint. Ohne Abhängigkeiten, zeilenbasiert.
//
// Regeln:
//   transition   Nur transform/opacity dürfen animiert werden: keine Tailwind-Klassen
//                transition, transition-colors, transition-all, transition-shadow,
//                transition-[…] (außer mit transform/opacity/translate/scale).
//   press        Kein active:scale-*: Druck-Feedback kommt aus .tw-press / .tw-seg.
//   white-ink    Kein text-white auf bg-accent, bg-danger oder bg-ink (auch /70 …):
//                diese Flächen sind im Dunkel-Modus hell. accent-ink, danger-ink oder
//                text-bg benutzen; über Fotos bg-black/60.
//   segment      Eine Segment-Gruppe (role="tablist" / "radiogroup", oder role="group"
//                mit aria-pressed-Optionen) braucht einen <SegmentIndicator> in den
//                folgenden Zeilen.
//
// Ausnahme: ein Kommentar mit „tw-ok:“ und Begründung in derselben oder der
// Zeile davor, z. B. {/* tw-ok: Filter-Pills unterschiedlicher Breite */}.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('../src/', import.meta.url).pathname;
const ALLOWED_TRANSITION = /^transition-(transform|opacity)$|^transition-\[(?:(?:transform|opacity|translate|scale|rotate),?)+\]$/;
const TRANSITION = /(?<![\w.:-])transition(?:-[\w]+|-\[[^\]]*\])?(?![\w:-])/g;
const ACTIVE_SCALE = /\bactive:scale-/;
const WHITE_TEXT = /(?<![\w-])text-white(?![\w-])/;
const LIGHT_IN_DARK_FILL = /(?<![\w-])bg-(?:accent|danger|ink)(?![\w-])/;
const SEGMENT_GROUP = /role="(?:tablist|radiogroup)"/;
const TOGGLE_GROUP = /role="group"/;
const COMMENT_LINE = /^\s*(?:\*|\/\/|\/\*)/;
const LOOKAHEAD = 4;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.tsx$/.test(name) && !/\.test\.tsx$/.test(name)) yield path;
  }
}

const problems = [];
for (const file of files(ROOT)) {
  const lines = readFileSync(file, 'utf8').split('\n');
  const exempt = (i) => /tw-ok:/.test(lines[i]) || (i > 0 && /tw-ok:/.test(lines[i - 1]));
  const report = (i, rule, msg) => {
    if (!exempt(i)) problems.push(`${relative(process.cwd(), file)}:${i + 1}  [${rule}] ${msg}`);
  };
  lines.forEach((line, i) => {
    if (COMMENT_LINE.test(line)) return;
    for (const m of line.matchAll(TRANSITION)) {
      if (!ALLOWED_TRANSITION.test(m[0])) report(i, 'transition', `„${m[0]}“ animiert mehr als transform/opacity`);
    }
    if (ACTIVE_SCALE.test(line)) report(i, 'press', '„active:scale-*“ statt .tw-press');
    if (WHITE_TEXT.test(line) && LIGHT_IN_DARK_FILL.test(line)) {
      report(i, 'white-ink', 'text-white auf einer im Dunkel-Modus hellen Fläche');
    }
    const window = lines.slice(i, i + LOOKAHEAD + 1).join('\n');
    const isSegment = SEGMENT_GROUP.test(line) || (TOGGLE_GROUP.test(line) && /aria-pressed/.test(window));
    if (isSegment && !/<SegmentIndicator\b/.test(window)) report(i, 'segment', 'Segment-Gruppe ohne <SegmentIndicator>');
  });
}

if (problems.length) {
  console.error(`Interaktions-Regeln verletzt (${problems.length}):\n` + problems.map((p) => `  ${p}`).join('\n'));
  console.error('\nRegeln und Ausnahmen: frontend/scripts/check-interaction.mjs');
  process.exit(1);
}
console.log('Interaktions-Regeln: ok');
