// One kick of Penalty Hero 2, for a penalty of the played match (assets/penalty-kick/ is the page that hosts it).
// This copies, out of a checkout of the pinned release, only what a single kick needs: the modules the arena imports,
// the two stylesheets and the films. Nothing of it is kept in this repository; the Pages workflow runs this on the
// site it is about to publish, and a developer runs it on his own tree (the output is git-ignored).
//   node scripts/stage-penalty-kick.mjs <penalty-hero checkout> <site root>
// It fails, rather than publish half a game, when the release is not the pinned one, when a module the arena imports
// is missing, when a film a module asks for is not there, or when the functions the host page calls are gone.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/* where the kick starts: the arena (it loads the 3D picture and the flat one by itself), the rules, the crests of the
   scoreboard, the version */
export const ENTRIES = ['src/game/arena.js', 'src/core/rules.js', 'src/render/flat-stage.js', 'src/ui/crest.js', 'src/version.js'];
export const STYLES = ['src/styles.css', 'src/premium.css'];
/* the films: whole folders, and from the taker's folder only what the game itself loads (the source plates stay behind) */
export const FILM_DIRS = ['assets/penalties29/motions', 'assets/penalties29/keeper', 'assets/penalties29/party', 'assets/penalties29/turf', 'assets/penalties29/video'];
export const FILM_FILES = ['assets/penalties29/taker/goal.webp', 'assets/penalties29/taker/miss.webp', 'assets/stand-crowd.webp'];
/* what the host page calls: a release without one of these is not one this page can drive */
export const API = {
  'src/game/arena.js': ['createArena'],
  'src/core/rules.js': ['resolveKick', 'aiKick', 'aiDive', 'makeRng', 'resultWord', 'overTheBar', 'makeCallBag', 'leftFooted'],
  'src/ui/crest.js': ['clubCrest']
};
/* not needed before the first kick is on the screen: the celebration film and the moving stand */
const LATER = /\/party\/|\.mp4$/;

const IMPORT = /(?:import|export)\s*(?:[^'"()]*?\sfrom\s*)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
const ASSET = /new URL\(\s*(['"])([^'"]+)\1\s*,\s*import\.meta\.url\s*\)/g;

/** Every module reachable from the entries, and every file a module names with new URL('…', import.meta.url). */
export function closure(source, entries = ENTRIES) {
  const modules = new Set(), assets = new Set();
  const walk = rel => {
    rel = rel.split(path.sep).join('/');
    if (modules.has(rel)) return;
    const abs = path.join(source, rel);
    if (!abs.startsWith(source + path.sep)) throw Error('A module leaves the release: ' + rel);
    if (!fs.existsSync(abs)) throw Error('Missing module: ' + rel);
    modules.add(rel);
    const text = fs.readFileSync(abs, 'utf8');
    for (const m of text.matchAll(IMPORT)) {
      const spec = m[1] || m[2];
      if (!spec.startsWith('.')) throw Error(`A bare import in ${rel}: ${spec}`);
      walk(path.relative(source, path.resolve(path.dirname(abs), spec.split('?')[0])));
    }
    for (const m of text.matchAll(ASSET)) assets.add(path.relative(source, path.resolve(path.dirname(abs), m[2])).split(path.sep).join('/'));
  };
  entries.forEach(walk);
  return {modules: [...modules].sort(), assets: [...assets].sort()};
}

function filesUnder(dir) {
  const out = [];
  const walk = d => {for (const e of fs.readdirSync(d, {withFileTypes: true})) {const p = path.join(d, e.name);if (e.isDirectory()) walk(p);else if (e.isFile()) out.push(p)}};
  walk(dir);
  return out;
}

export function stagePenaltyKick(source, siteRoot, {log = console.log} = {}) {
  source = path.resolve(source);
  siteRoot = path.resolve(siteRoot);
  const pin = JSON.parse(fs.readFileSync(path.join(root, 'data/config/penalty-hero-embed.json'), 'utf8'));
  if (!/^[0-9a-f]{40}$/.test(pin.commit) || !/^assets\/[\w-]+\/$/.test(pin.entry)) throw Error('penalty-hero-embed.json is not a pinned release');
  const home = path.join(siteRoot, pin.entry);
  if (!fs.existsSync(path.join(home, 'index.html'))) throw Error('The host page is not in the site: ' + path.join(pin.entry, 'index.html'));
  if (source === home || source.startsWith(home + path.sep) || home.startsWith(source + path.sep)) throw Error('The release and the site have to be two folders');

  const version = fs.readFileSync(path.join(source, 'src/version.js'), 'utf8');
  if (!version.includes(`VERSION='${pin.version}'`)) throw Error('Penalty Hero is not the pinned version ' + pin.version);
  if (fs.existsSync(path.join(source, '.git'))) {
    let head = '';
    try {head = execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], {encoding: 'utf8'}).trim()} catch (e) {}
    if (head && head !== pin.commit) throw Error(`The checkout is at ${head.slice(0, 7)}, the pinned release is ${pin.commit.slice(0, 7)}`);
  }

  const {modules, assets} = closure(source);
  for (const [file, names] of Object.entries(API)) {
    const text = fs.readFileSync(path.join(source, file), 'utf8');
    for (const name of names) if (!new RegExp(`export\\s+(?:async\\s+)?(?:function|const|let|class)\\s+${name}\\b`).test(text)) throw Error(`${file} no longer exports ${name}`);
  }
  const films = [...FILM_FILES];
  for (const dir of FILM_DIRS) {
    const abs = path.join(source, dir);
    if (!fs.existsSync(abs)) throw Error('Missing film folder: ' + dir);
    for (const f of filesUnder(abs)) films.push(path.relative(source, f).split(path.sep).join('/'));
  }
  const all = [...new Set([...modules, ...STYLES, ...films])].sort();
  for (const f of all) if (!fs.existsSync(path.join(source, f))) throw Error('Missing file: ' + f);
  /* every film a module names is one of the files that go out */
  for (const a of assets) if (!all.includes(a)) throw Error('A module asks for a file that is not staged: ' + a);
  /* and the films that are named by data and not by code: the pages of the taker's motion, the clips of the two keeper films */
  const motions = JSON.parse(fs.readFileSync(path.join(source, 'assets/penalties29/motions/clips.json'), 'utf8'));
  for (const clip of Object.values(motions)) for (const page of clip.pages || []) {
    const f = 'assets/penalties29/motions/' + String(page.url).split('/').pop();
    if (!all.includes(f)) throw Error('The taker\'s motion names a page that is not staged: ' + f);
  }
  for (const base of ['keeper', 'party']) {
    const d = JSON.parse(fs.readFileSync(path.join(source, `assets/penalties29/${base}/${base}.json`), 'utf8'));
    for (const clip of Object.keys(d.clips || {})) {
      const f = `assets/penalties29/${base}/${clip}.webp`;
      if (!all.includes(f)) throw Error('A film names a clip that is not staged: ' + f);
    }
  }

  /* one folder a release, named by its commit: a phone never mixes the modules of two releases out of its cache */
  const dir = 'ph-' + pin.commit.slice(0, 7), out = path.join(home, dir);
  for (const e of fs.readdirSync(home, {withFileTypes: true})) if (e.isDirectory() && /^ph-[0-9a-f]{7}$/.test(e.name)) fs.rmSync(path.join(home, e.name), {recursive: true, force: true});
  let bytes = 0;
  for (const f of all) {
    const to = path.join(out, f);
    fs.mkdirSync(path.dirname(to), {recursive: true});
    fs.copyFileSync(path.join(source, f), to);
    bytes += fs.statSync(to).size;
  }
  const warm = all.filter(f => !LATER.test(f));
  const info = {dir, repository: pin.repository, commit: pin.commit, version: pin.version, files: all.length, bytes, warm};
  fs.writeFileSync(path.join(home, 'ph.json'), JSON.stringify(info) + '\n');
  log(`Penalty Hero ${pin.version} (${pin.commit.slice(0, 7)}): ${all.length} files, ${(bytes / 1048576).toFixed(1)} MB staged at ${out}`);
  return info;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 4) throw Error('Usage: node scripts/stage-penalty-kick.mjs <penalty-hero checkout> <site root>');
  stagePenaltyKick(process.argv[2], process.argv[3]);
}
