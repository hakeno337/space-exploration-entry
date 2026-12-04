// EMBER REACH — hand-in program (Node 22, standard library only).
// The game is plain static files under game/ plus screenshots/ of it running.
// This program copies both into /output (or MAKEFUN_OUTPUT_DIR outside the
// grader) and writes /output/dossier.json with the vendored make.fun library,
// exactly the summary the judge reads. Run it locally first:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps mirror the gate's own limits, so a local run refuses what the
// scorer would refuse instead of handing in a dead entry.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  console.log('dossier.json written');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const line of listRefusals(outDir)) console.error(`  ${line}`);
  process.exitCode = 1;
}

// ---- local pre-flight: every refusal buildDossier could make, in my own words ----

// Walk one directory tree and count entries, bytes and over-long paths.
function walkTree(root, rel) {
  const found = { entries: 0, bytes: 0, files: [], longPaths: [] };
  const stack = [rel];
  while (stack.length > 0) {
    const dir = stack.pop();
    let entries;
    try {
      entries = readdirSync(join(root, dir), { withFileTypes: true });
    } catch {
      found.files.push(`${dir} (unreadable)`);
      continue;
    }
    for (const entry of entries) {
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      found.entries += 1;
      if (Buffer.byteLength(path) > caps.game_path_max_bytes) found.longPaths.push(path);
      const st = lstatSync(join(root, path));
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) {
        found.bytes += st.size;
        found.files.push(path);
      } else found.files.push(`${path} (not a plain file)`);
    }
  }
  return found;
}

function listRefusals(out) {
  const problems = [];
  const game = walkTree(join(out, 'game'), '');
  if (game.entries > caps.game_max_files) problems.push(`game/ holds ${game.entries} entries (max ${caps.game_max_files})`);
  if (game.bytes > caps.game_max_bytes) problems.push(`game/ totals ${game.bytes} bytes (max ${caps.game_max_bytes})`);
  for (const p of game.longPaths.slice(0, 5)) problems.push(`game/${p} is over ${caps.game_path_max_bytes} bytes long as a path`);
  if (!game.files.includes('index.html')) problems.push('game/index.html is missing');
  else if (lstatSync(join(out, 'game', 'index.html')).size > 1048576) problems.push('game/index.html is over 1 MiB');

  const shotsDir = join(out, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
    return problems;
  }
  const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
  if (shots.length === 0) problems.push('screenshots/ holds no image');
  if (shots.length > caps.screenshots.max) problems.push(`screenshots/ holds ${shots.length} images (max ${caps.screenshots.max})`);
  for (const name of shots) {
    const full = join(shotsDir, name);
    const size = lstatSync(full).size;
    if (size > caps.screenshots.max_bytes) problems.push(`screenshots/${name} is ${size} bytes (max ${caps.screenshots.max_bytes})`);
    const head = readFileSync(full).subarray(0, 8);
    const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
  }
  return problems;
}
