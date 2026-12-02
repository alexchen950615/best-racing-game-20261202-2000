// Apex Drift GP — the hand-in program for make.fun's best-racing-game-20261202-2000.
// Node 22, standard library only. It copies game/ and screenshots/ from beside this
// file to /output and writes /output/dossier.json with the kit's vendored library,
// exactly as the kit's starter does. Outside the grader, MAKEFUN_OUTPUT_DIR stands
// in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Serve the game locally first with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the others refuse an
// entry the scorer would refuse (more than 4 screenshots or one over 256 KiB; more
// than 993 files in game/ or 48 MiB of game files in all, or a path under game/ over
// 1000 bytes: game/ counts beside /output's own 1000-entry cap, its screenshots/ and
// dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(
    join(out, 'dossier.json'),
    buildDossier(out, caps),
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with the cap
  // it is over, and exit 1. The grader keeps a run's output from you, so a local run
  // (above) is where you read this before you submit.
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: this block is the same in every make.fun game kit's main.ts ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each, where
 * buildDossier itself stops at the first: a cap (`dossier cap:`) with the path over
 * it and what was measured, a count or bytes, or another rule a file breaks
 * (`dossier:`). `root` is the directory the kit hands in, game or app. It reads only
 * directory listings and each screenshot's first 8 bytes.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined => (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be listed`);
      return [];
    }
  };
  const walk = (path: string, shown: string, entries: { files: number; bytes: number }): void => {
    for (const entry of listing(path, shown)) {
      const child = join(path, entry.name);
      const shownChild = `${shown}/${entry.name}`;
      entries.files += 1;
      if (entry.isDirectory()) {
        walk(child, shownChild, entries);
      } else if (entry.isFile()) {
        try {
          entries.bytes += lstatSync(child).size;
        } catch {
          found.push(`dossier: ${shownChild} cannot be read`);
        }
        if (Buffer.byteLength(shownChild, 'utf8') > (cap('path_max_bytes') ?? 1000)) {
          found.push(`dossier cap: ${shownChild} path is ${Buffer.byteLength(shownChild, 'utf8')} bytes, over ${n(cap('path_max_bytes') ?? 1000)}`);
        }
      } else {
        found.push(`dossier: ${shownChild} is not a plain file or directory`);
      }
    }
  };
  const gameEntries = { files: 0, bytes: 0 };
  walk(join(dir, root), root, gameEntries);
  const maxFiles = cap('max_files');
  if (maxFiles !== undefined && gameEntries.files > maxFiles) {
    found.push(`dossier cap: ${root}/ has ${n(gameEntries.files)} files and directories, over ${n(maxFiles)}`);
  }
  const maxBytes = cap('max_bytes');
  if (maxBytes !== undefined && gameEntries.bytes > maxBytes) {
    found.push(`dossier cap: ${root}/ is ${n(gameEntries.bytes)} bytes, over ${n(maxBytes)}`);
  }
  const shots = listing(join(dir, 'screenshots'), 'screenshots');
  const shotFiles = shots.filter((e) => e.isFile() && !e.name.startsWith('.'));
  if (shotFiles.length > (caps.screenshots?.max ?? 4)) {
    found.push(`dossier cap: screenshots/ has ${shotFiles.length} images, over ${caps.screenshots?.max ?? 4}`);
  }
  for (const shot of shotFiles) {
    const child = join(dir, 'screenshots', shot.name);
    try {
      const size = lstatSync(child).size;
      if (size > (caps.screenshots?.max_bytes ?? 262144)) {
        found.push(`dossier cap: screenshots/${shot.name} is ${n(size)} bytes, over ${n(caps.screenshots?.max_bytes ?? 262144)}`);
      }
    } catch {
      found.push(`dossier: screenshots/${shot.name} cannot be read`);
    }
  }
  return found;
}

function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: DossierError): string {
  const lines = dossierRefusals(dir, root, caps);
  if (lines.length === 0) lines.push(`dossier: ${err.message}`);
  return lines.join('\n');
}
