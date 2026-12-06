// Harbor Strikers, a 5-a-side soccer game, handed in (Node 22, standard library only).
// The game is game/: plain static files (index.html plus its ES module under game/src,
// no library, no network request). Three modes: a 2-minute 5v5 Quick Match against a
// random rival club, a Tournament Cup (Quarter-Final, Semi-Final, Final against 3 of
// 7 rival clubs) and a best-of-5 Penalty Shootout with mouse aim.
// This program copies game/ and screenshots/ to /output and writes /output/dossier.json
// with the kit's vendored make.fun library.
// Serve it locally with `node serve.ts`, then open http://localhost:8080 in Chrome.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('Harbor Strikers: dossier.json written to', out);
} catch (err) {
  console.error('main.ts: no dossier.json written:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
}
