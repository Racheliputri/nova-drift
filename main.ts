// main.ts — Nova Drift's hand-in program (Node 22, standard library only).
// It copies this directory's game/ and screenshots/ into /output (or the
// directory MAKEFUN_OUTPUT_DIR names) and writes /output/dossier.json with
// the vendored make.fun dossier library. Run it outside the grader as:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes;
// the others refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier.json written to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('main.ts: no dossier.json written. buildDossier refuses this entry:');
  for (const line of findProblems(out)) console.error(`  ${line}`);
  console.error(`(buildDossier stopped at: ${err.message})`);
  process.exitCode = 1;
}

// My own pre-flight walk: every cap problem in game/ and screenshots/,
// one line each, so a local run shows all of them instead of only the first.
function findProblems(dir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  let entries = 0;
  let bytes = 0;

  function walk(path: string, rel: string) {
    let items;
    try {
      items = readdirSync(path, { withFileTypes: true });
    } catch {
      problems.push(`${rel || 'game/'} cannot be read`);
      return;
    }
    for (const item of items) {
      const childRel = rel ? `${rel}/${item.name}` : item.name;
      if (Buffer.byteLength(childRel) > GAME_PATH_MAX_BYTES) {
        problems.push(`game/${childRel} path is over ${GAME_PATH_MAX_BYTES} bytes`);
      }
      entries++;
      const childPath = join(path, item.name);
      if (item.isDirectory()) {
        walk(childPath, childRel);
      } else if (item.isFile()) {
        bytes += lstatSync(childPath).size;
      } else {
        problems.push(`game/${childRel} is not a plain file or directory`);
      }
    }
  }

  if (!existsSync(gameDir)) {
    problems.push('game/ is missing');
  } else {
    walk(gameDir, '');
    if (entries > 993) problems.push(`game/ holds ${entries} entries (max 993)`);
    if (bytes > 50331648) problems.push(`game/ files total ${bytes} bytes (max 50331648)`);
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) {
      problems.push('game/index.html is missing');
    } else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) {
      problems.push(`game/index.html is over ${INDEX_HTML_MAX_BYTES} bytes`);
    }
  }

  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) problems.push('screenshots/ holds no image');
    if (shots.length > Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES)) {
      problems.push(`screenshots/ holds ${shots.length} images (max 4)`);
    }
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`screenshots/${name}: bad name (letters, digits, . _ - only)`);
      }
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES)) {
        problems.push(`screenshots/${name} is ${size} bytes (max 262144)`);
      }
    }
  }
  return problems;
}
