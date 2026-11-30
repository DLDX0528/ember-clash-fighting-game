// Ember Clash — the entry point that packages the game for scoring.
//
// What this file does, and nothing else:
//   1. Takes the playable game in ./game/ and the renders in ./screenshots/
//      (both sitting next to this file) and stages them into the output
//      directory the scorer reads.
//   2. Calls the vendored make.fun library to build dossier.json from those
//      staged files, under the caps in DESIGN-SPEC.md section 12 (items 4-5).
//   3. Writes dossier.json next to them.
//
// The game itself lives entirely in game/ — a static page a desktop
// browser loads offline from game/index.html, with no network requests and
// no external resources. This file holds no game code, no rendering and no
// scoring logic; it is only the wiring between the game folder and the
// scorer's manifest.
//
// Usage:
//   MAKEFUN_OUTPUT_DIR=/output node main.ts
// When MAKEFUN_OUTPUT_DIR is unset the output directory defaults to
// /output. Run from anywhere: the game and screenshots are located
// relative to this file, not to the working directory.
//
// Dependencies: the Node standard library only, plus the vendored
// make.fun dossier library in ./vendor/makefun-game.ts (kept byte for byte
// from the competition kit, never edited here).

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier, DossierError } from './vendor/makefun-game.ts';

/** Caps the scorer applies, per DESIGN-SPEC.md section 12 items 4-5. */
const DOSSIER_CAPS = {
  /** The dossier's text (the "## Game" block plus the sources) at most. */
  text_max_bytes: 163_840,
  /** At most 4 screenshots, each at most 256 KiB. */
  screenshots: { max: 4, max_bytes: 262_144 },
  /** game/ holds at most 993 entries (files and directories together). */
  game_max_files: 993,
  /** game/'s files sum to at most 48 MiB. */
  game_max_bytes: 48 * 1024 * 1024,
  /** No path under game/ longer than 1000 bytes. */
  game_path_max_bytes: 1000,
} as const;

/** The directory this file lives in — the entry's root, holding game/ and screenshots/. */
function entryRoot(): string {
  return dirname(fileURLToPath(import.meta.url));
}

/** The output directory: MAKEFUN_OUTPUT_DIR, or /output when it is unset. */
function outputDir(): string {
  return resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
}

/**
 * Stage one folder into the output directory: replace whatever was there
 * before with a fresh recursive copy, so a stale file from an earlier run
 * can never leak into the submission.
 */
function stageFolder(sourceDir: string, destDir: string, label: string): void {
  if (!existsSync(sourceDir)) {
    throw new Error(`${label}: no such directory: ${sourceDir}`);
  }
  rmSync(destDir, { recursive: true, force: true });
  cpSync(sourceDir, destDir, { recursive: true });
}

/** Package the entry and write its dossier. Throws on any refusal. */
function packageEntry(): void {
  const root = entryRoot();
  const out = outputDir();
  mkdirSync(out, { recursive: true });

  // The game is required; the screenshots are staged when present (the
  // dossier builder itself refuses an entry with no screenshots at all).
  stageFolder(join(root, 'game'), join(out, 'game'), 'game/');
  const shotsDir = join(root, 'screenshots');
  if (existsSync(shotsDir)) {
    stageFolder(shotsDir, join(out, 'screenshots'), 'screenshots/');
  }

  const dossier = buildDossier(out, DOSSIER_CAPS);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(
    `Ember Clash packaged: game/ + screenshots/ staged in ${out}, ` +
      `dossier.json written (${dossier.byteLength} bytes).`,
  );
}

try {
  packageEntry();
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    if (err.limit !== null) console.error(`limit: ${err.limit}`);
  } else {
    console.error(`packaging failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  process.exit(1);
}
