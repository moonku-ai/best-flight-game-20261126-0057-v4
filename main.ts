// Aurora Mail: Polar Night Run — entrypoint (Node 22, standard library only).
//
// The game lives in game/: plain static files a desktop browser loads offline
// (game/index.html plus its ES modules, the vendored three.js build, and the
// earshot sound effects), with no network request at play time. This program
// hands the entry in: it copies game/ and screenshots/ from beside this file
// to the output directory and writes /output/dossier.json, the summary the
// judge reads, using the vendored make.fun library.
//
// The game itself is a polar-night mail sortie in seven chained stages:
// takeoff, an aurora gate run, three supply drops, a buoy slalom, a rescue
// pickup on an ice floe, a blizzard crossing, and a landing at the northern
// ice base. Its deterministic sim (game/src/sim.js) runs the same sortie in
// Node for tests and in the browser for play; the autopilot scores 4725.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The folder this file sits in, and the folder the grader reads.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function copyTree(from, to) {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyTree(join(repoRoot, 'game'), join(outputDir, 'game'));

const shotsDir = join(repoRoot, 'screenshots');
if (existsSync(shotsDir)) {
  const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.'));
  if (shots.length === 0) throw new Error('screenshots/ is empty: the entry needs 3 or 4 shots');
  copyTree(shotsDir, join(outputDir, 'screenshots'));
}

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the
// bytes; the rest refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of
// game files in all, or a path under game/ over 1000 bytes; game/ counts
// beside /output's own 1000-entry cap, its screenshots/ and dossier.json).
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`Aurora Mail handed in: ${outputDir}/dossier.json (${dossier.length} bytes)`);
