// A penalty of the played match, taken in Penalty Hero 2: everything of it that lives in this repository.
//   1. the script that stages one kick of the pinned release beside the host page (scripts/stage-penalty-kick.mjs),
//      on a made-up checkout: what goes out, and each way it refuses to publish half a game;
//   2. the host page's own script (assets/penalty-kick/kick.js): a request is rebuilt field by field, and one kick is
//      asked of an arena in the order Penalty Hero's own duel asks it — on a stand-in arena, and when a release is
//      staged in this tree on the release's real rules;
//   3. the manager's side (src/beginner/pk.js) in the built page, with a stand-in for the frame: the kick, the answer,
//      a frame that lies, one that gives up and one that never answers.
// Penalty Hero itself is not in this repository and is not tested here.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {JSDOM, VirtualConsole} = require('jsdom');
const root = path.resolve(__dirname, '..');
const pin = JSON.parse(fs.readFileSync(path.join(root, 'data/config/penalty-hero-embed.json'), 'utf8'));
const errors = [];
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- 1: staging ---------- */
function fakeRelease(dir, change = {}) {
  const files = {
    'src/version.js': `export const VERSION='${pin.version}';`,
    'src/game/arena.js': `import {bowOf} from '../core/gesture.js';\nimport {clamp} from '../core/rules.js';\nimport {weatherLine} from '../core/weather.js';\nexport function createArena(host){const a=async()=>{await import('../render/flat-stage.js');await import('../../assets/penalties29/demo3d/penalty.js')};return {a}}`,
    'src/core/gesture.js': 'export const bowOf=()=>0;',
    'src/core/weather.js': 'export const weatherLine=()=>"";',
    'src/core/rules.js': 'export const clamp=v=>v;export function resolveKick(){}export function aiKick(){}export function aiDive(){}export function makeRng(){}export function resultWord(){}export const overTheBar=()=>false;export function makeCallBag(){}export const leftFooted=()=>false;',
    'src/render/flat-stage.js': 'export function createFlatStage(){}',
    'src/ui/app.js': '// the game around the arena: never staged',
    'src/styles.css': '.arena{}', 'src/premium.css': '.hud{}',
    'assets/penalties29/demo3d/penalty.js': `import * as T from './vendor/three.js';import {buildWorld} from './world.js';export function createPenaltyView(){}`,
    'assets/penalties29/demo3d/world.js': `const a=new URL('../turf/grass02.jpg',import.meta.url),b=new URL('../../stand-crowd.webp',import.meta.url);export function buildWorld(){}`,
    'assets/penalties29/demo3d/vendor/three.js': 'export const REVISION="x";',
    'assets/penalties29/motions/clips.json': JSON.stringify({highL: {frames: 2, pages: [{url: 'motions/highL-native-0.webp', frames: 2}]}}),
    'assets/penalties29/motions/highL-native-0.webp': 'atlas',
    'assets/penalties29/keeper/keeper.json': JSON.stringify({clips: {idle: {}, dive: {}}}), 'assets/penalties29/keeper/idle.webp': 'k', 'assets/penalties29/keeper/dive.webp': 'k',
    'assets/penalties29/party/party.json': JSON.stringify({clips: {party: {}}}), 'assets/penalties29/party/party.webp': 'p',
    'assets/penalties29/turf/grass02.jpg': 'grass', 'assets/penalties29/video/kahal-duo-loop.mp4': 'video', 'assets/penalties29/video/kahal-poster.jpg': 'poster',
    'assets/penalties29/taker/goal.webp': 'g', 'assets/penalties29/taker/miss.webp': 'm', 'assets/penalties29/taker/goal.png': 'the source plate, 7 MB in the real thing',
    'assets/stand-crowd.webp': 'crowd', 'data/catalog.json': '{}', ...change
  };
  for (const [name, data] of Object.entries(files)) {
    if (data === null) continue;
    const p = path.join(dir, name);fs.mkdirSync(path.dirname(p), {recursive: true});fs.writeFileSync(p, data);
  }
  return dir;
}
async function staging() {
  const {stagePenaltyKick, closure, API} = await import(pathToFileURL(path.join(root, 'scripts/stage-penalty-kick.mjs')));
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'penalty-kick-'));
  try {
    const site = path.join(temp, 'site'), home = path.join(site, pin.entry), quiet = {log() {}};
    fs.mkdirSync(home, {recursive: true});fs.writeFileSync(path.join(home, 'index.html'), '<div id="app"></div>');
    fs.mkdirSync(path.join(home, 'ph-0123abc/src'), {recursive: true});fs.writeFileSync(path.join(home, 'ph-0123abc/src/old.js'), '// an older release');
    const src = fakeRelease(path.join(temp, 'release'));
    const c = closure(src);
    assert.deepEqual(c.modules, ['assets/penalties29/demo3d/penalty.js', 'assets/penalties29/demo3d/vendor/three.js', 'assets/penalties29/demo3d/world.js', 'src/core/gesture.js', 'src/core/rules.js', 'src/core/weather.js', 'src/game/arena.js', 'src/render/flat-stage.js', 'src/version.js'], 'the modules a kick imports, the ones loaded on demand too');
    assert.deepEqual(c.assets, ['assets/penalties29/turf/grass02.jpg', 'assets/stand-crowd.webp'], 'and the files they name');
    const info = stagePenaltyKick(src, site, quiet), dir = 'ph-' + pin.commit.slice(0, 7), out = path.join(home, dir);
    assert.equal(info.dir, dir);assert.equal(info.version, pin.version);assert.equal(info.commit, pin.commit);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(home, 'ph.json'), 'utf8')), info, 'what the page reads is what was staged');
    for (const f of ['src/game/arena.js', 'src/core/rules.js', 'src/styles.css', 'src/premium.css', 'assets/penalties29/demo3d/vendor/three.js', 'assets/penalties29/motions/clips.json', 'assets/penalties29/keeper/dive.webp', 'assets/penalties29/party/party.webp', 'assets/penalties29/video/kahal-duo-loop.mp4', 'assets/penalties29/taker/goal.webp', 'assets/stand-crowd.webp'])
      assert.ok(fs.existsSync(path.join(out, f)), 'staged: ' + f);
    for (const f of ['src/ui/app.js', 'data/catalog.json', 'assets/penalties29/taker/goal.png'])assert.equal(fs.existsSync(path.join(out, f)), false, 'not staged: ' + f);
    assert.equal(fs.existsSync(path.join(home, 'ph-0123abc')), false, 'an older release is taken away');
    assert.ok(fs.existsSync(path.join(home, 'index.html')), 'the host page is left alone');
    assert.ok(info.warm.includes('src/game/arena.js') && info.warm.includes('assets/penalties29/motions/highL-native-0.webp') && info.warm.includes('assets/penalties29/keeper/idle.webp'), 'the first kick is warmed');
    assert.ok(!info.warm.some(f => /party|\.mp4$/.test(f)), 'the celebration film and the moving stand are not');
    assert.equal(info.files, fs.readdirSync(out, {recursive: true}).filter(f => fs.statSync(path.join(out, f)).isFile()).length, 'the count is the files that are there');
    /* each way it refuses */
    const refuses = (change, re, what) => {const d = fakeRelease(fs.mkdtempSync(path.join(temp, 'bad-')), change);assert.throws(() => stagePenaltyKick(d, site, quiet), re, what)};
    refuses({'src/version.js': "export const VERSION='0.0.1';"}, /pinned version/, 'another version');
    refuses({'src/core/rules.js': 'export const clamp=v=>v;export function resolveKick(){}'}, /no longer exports aiKick/, 'a function the page calls is gone');
    refuses({'src/core/weather.js': null}, /Missing module: src\/core\/weather\.js/, 'a module the arena imports is missing');
    refuses({'src/core/gesture.js': "import x from 'three';export const bowOf=()=>0;"}, /bare import/, 'a module from outside the release');
    refuses({'assets/penalties29/keeper/dive.webp': null}, /clip that is not staged.*dive\.webp/, 'a film names a clip that is not there');
    refuses({'assets/penalties29/motions/highL-native-0.webp': null}, /page that is not staged/, 'the taker\'s motion names a page that is not there');
    refuses({'assets/penalties29/demo3d/world.js': "const a=new URL('../../elsewhere.webp',import.meta.url);export function buildWorld(){}"}, /not staged: assets\/elsewhere\.webp/, 'a module asks for a file that is not staged');
    assert.throws(() => stagePenaltyKick(src, path.join(temp, 'nowhere'), quiet), /host page is not in the site/);
    for (const names of Object.values(API)) assert.ok(names.length);
  } finally {fs.rmSync(temp, {recursive: true, force: true})}
  /* the pin, the workflow and the tree agree */
  const flow = fs.readFileSync(path.join(root, '.github/workflows/pages.yml'), 'utf8');
  assert.ok(flow.includes('ref: ' + pin.commit), 'the workflow checks out the pinned commit');
  assert.match(flow, /node scripts\/stage-penalty-kick\.mjs _penalty-hero-2 _site/, 'and stages it on the site it publishes');
  assert.ok(flow.indexOf('stage-penalty-kick.mjs') > flow.indexOf('cp -R assets _site/assets'), 'after the host page is there');
  const ignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  for (const line of ['/_penalty-hero-2/', 'assets/penalty-kick/ph-*/', 'assets/penalty-kick/ph.json']) assert.ok(ignore.split('\n').includes(line), 'git ignores ' + line);
  const page = fs.readFileSync(path.join(root, pin.entry, 'index.html'), 'utf8');
  assert.match(page, /<div id="app" data-screen="game"/);assert.match(page, /import\('\.\/kick\.js'/);assert.doesNotMatch(page, /https?:\/\//, 'the page loads nothing from anywhere else');
  /* the page for trying it on a real phone: the same frame, laid on its side by the same rule as the match's */
  const turned = fs.readFileSync(path.join(root, pin.entry, 'turned.html'), 'utf8'), fit = fs.readFileSync(path.join(root, 'src/beginner/pk.js'), 'utf8');
  assert.doesNotMatch(turned, /https?:\/\//);assert.match(turned, /index\.html\?ph=\$\{dir\}&demo=/);
  for (const rule of ['innerHeight > innerWidth * 1.05', 'translateX(${w}px) rotate(90deg)']) assert.ok(turned.includes(rule), 'the test page turns its frame as the match does: ' + rule);
  assert.ok(fit.includes('rot=h>w*1.05') && fit.includes('translateX(${w}px) rotate(90deg)'), 'and the match\'s side still turns it that way');
}

/* ---------- 2: the host page's script ---------- */
function fakeArena(log, {kick = {aim: {x: 2, y: 1.5}, meter: .73, curl: 0, feint: false, auto: false}, dive = {d: {x: -2.6, y: 1.2}, auto: false}, hang = false} = {}) {
  const note = name => (...a) => {log.push(name)};
  return {pressure: note('pressure'), info: note('info'), role(o) {log.push('role:' + (o.iKick ? 'kick' : 'keep') + ':' + o.keeperTag)}, hint(t) {if (t) log.push('hint')}, roleOff: note('roleOff'),
    flash(text, good) {log.push('flash:' + (good ? 'good' : 'bad'))}, cheer: note('cheer'),
    askKick(o) {log.push('askKick:' + o.shotSkill + ':' + o.keeperSkill + ':' + o.timeMs);return hang ? new Promise((res, rej) => o.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), {name: 'AbortError'})))) : Promise.resolve(kick)},
    askDive(o) {log.push('askDive:' + o.timeMs);return Promise.resolve(dive)},
    async play(result, o) {log.push('play:' + o.decisive);o.onContact();o.onResult();o.onResult()}, async replay() {log.push('replay')}, async celebrate(o) {log.push('celebrate:' + o.goal + ':' + o.win)}};
}
const fakeRules = how => ({leftFooted: () => false, makeRng: () => () => .5, aiDive: () => ({x: 0, y: 1}), aiKick: () => ({aim: {x: 1, y: 1}, meter: .7, curl: 0, feint: false}),
  resolveKick: () => ({out: how === 'goal' ? 'goal' : 'miss', how, catch: how === 'save', power: 73, keeper: {dir: 'L'}}), resultWord: (h, iKick) => ({good: iKick ? h === 'goal' : h !== 'goal', text: 'x'}), overTheBar: () => false});
const request = (more = {}) => ({id: 'k1', mode: 'kick', minute: 63, pressure: false, taker: {name: 'דור פרץ', no: 10, shot: 82, pid: '77'}, keeper: {name: 'עומר כץ', no: 1, keep: 78},
  kits: {kit: '#f5d130', trim: '#1c3f94', oppKit: '#d81e2c', gkKit: '#39c3d6'}, clubs: {taker: {name: 'מכבי', c1: '#f5d130', c2: '#1c3f94', goals: 1}, keeper: {name: 'הפועל', c1: '#d81e2c', c2: '#ffffff', goals: 2}}, ...more});
async function hostScript() {
  const K = await import(pathToFileURL(path.join(root, pin.entry, 'kick.js')));
  /* a request is rebuilt, never used as it came */
  assert.equal(K.cleanKick(null), null);assert.equal(K.cleanKick({mode: 'watch'}), null);assert.equal(K.cleanKick('kick'), null);
  const c = K.cleanKick(request({id: 'k<1>"', minute: 999, pressure: 1, timeKick: 1, timeDive: 9e9, safe: {l: 47, r: -3, t: 'x', b: 400},
    taker: {name: '<img src=x onerror=alert(1)>דור', no: 1e9, shot: 500, pid: '7"7', face: 'javascript:alert(1)'}, keeper: {name: '', no: 'x', keep: -4},
    kits: {kit: 'red', trim: '#12345', oppKit: 'url(x)', gkKit: '#ABCDEF'}, clubs: {taker: {name: 'a'.repeat(80), c1: 'expression(1)', goals: 4.7}, keeper: null}}));
  assert.equal(c.id, 'k1');assert.equal(c.minute, 130);assert.equal(c.pressure, 1);assert.equal(c.timeKick, 3000);assert.equal(c.timeDive, 20000);assert.deepEqual(c.safe, {t: 0, r: 0, b: 90, l: 47});
  assert.equal(c.taker.name, 'img src=x onerror=alert(1)דור');assert.equal(c.taker.no, 99);assert.equal(c.taker.shot, 96);assert.equal(c.taker.pid, '77');assert.equal(c.taker.face, '', 'a face is a picture or nothing');
  assert.equal(c.keeper.name, 'השוער');assert.equal(c.keeper.no, 1);assert.equal(c.keeper.keep, 35);
  assert.deepEqual(c.kits, {kit: '#c6f24e', trim: '#10151d', oppKit: '#e9edf2', gkKit: '#abcdef'}, 'a colour is six hex digits or the default');
  assert.equal(c.clubs.taker.name.length, 22);assert.equal(c.clubs.taker.c1, '#26384a');assert.equal(c.clubs.taker.goals, 4);assert.equal(c.clubs.keeper.name, '—');
  assert.equal(c.replay, true);assert.equal(K.cleanKick(request({replay: false, party: false})).party, false);
  const face = 'data:image/webp;base64,UklGRs5JAABXRUJQ';assert.equal(K.cleanKick(request({taker: {name: 'א', face}})).taker.face, face);
  assert.equal(K.cleanKick(request({taker: {name: 'א', face: face + '" onload="x'}})).taker.face, '');
  assert.equal(K.shirtOf('דור פרץ'), 'דור פרץ');assert.equal(K.shirtOf('עבדאללה ג\'אבר חלאילה'), 'ג\'אבר חלאילה', 'a long name goes on the shirt without the first name');
  assert.equal(K.inkFor('#ffffff'), '#0b1020');assert.equal(K.inkFor('#101010'), '#ffffff');
  /* what is drawn around the arena */
  const k = K.cleanKick(request({taker: {name: 'a&b <i>', no: 9, shot: 70}})), hud = K.hudHTML(k), who = K.whoHTML(k);
  assert.ok(hud.indexOf('מכבי') < hud.indexOf('הפועל'), 'his own club first');assert.match(hud, /class="hud-row on" data-side="taker"/, 'the side that kicks is lit');assert.match(hud, /אתם · בועטים/);assert.match(hud, /היריבה · בשער/);
  assert.match(hud, /<b class="score">1<\/b>[\s\S]*<b class="score">2<\/b>/, 'the match\'s score');assert.match(hud, /63'/);
  assert.ok(who.includes('a&amp;b i'), 'a name is text');assert.doesNotMatch(who, /<i>/);assert.match(who, /class="role kick">אתה בועט/);
  const keepK = K.cleanKick(request({mode: 'keep'})), hud2 = K.hudHTML(keepK);
  assert.ok(hud2.indexOf('הפועל') < hud2.indexOf('מכבי'), 'when he keeps goal his club is the keeper\'s');assert.match(hud2, /אתם · בשער/);assert.match(K.whoHTML(keepK), /class="role keep">אתה בשער/);

  /* one kick: the order Penalty Hero's own duel asks it in, and what the manager is told */
  const run = async (req, how, opt = {}) => {const log = [], said = [], marks = [], tips = [];const arena = fakeArena(log, opt.arena);
    const scenes = [];const r = await K.runKick(K.cleanKick(req), {arena, rules: fakeRules(how), say: m => said.push(m), scene: async o => {scenes.push(o);return opt.noScene ? false : true}, mark: g => marks.push(g), tip: t => tips.push(t), signal: opt.signal, bag: () => 'גול', pause: async () => {}});
    return {r, log, said, marks, tips, scenes}};
  let x = await run(request(), 'goal');
  assert.deepEqual(x.r, {out: 'goal', how: 'goal', auto: false});
  assert.deepEqual(x.log, ['pressure', 'info', 'role:kick:בשער: עומר כץ', 'hint', 'askKick:82:78:10000', 'roleOff', 'play:true', 'flash:good', 'cheer', 'replay', 'celebrate:true:true'], 'the role, the question, the picture with its word, the replay, the celebration: a deciding kick of Penalty Hero');
  assert.ok(!(await run(request({party: false}), 'goal')).log.some(l => l.startsWith('celebrate')), 'the manager can leave the squad\'s celebration out (the match has its own)');
  assert.deepEqual(x.said.map(m => m.t + (m.k ? ':' + m.k : '')), ['shown', 'cue:whistle', 'cue:contact', 'result'], 'the manager hears each moment once');
  assert.deepEqual(x.said[3], {t: 'result', id: 'k1', out: 'goal', how: 'goal', auto: false, mine: true, good: true, caught: false, over: false});
  assert.deepEqual(x.marks, [true]);assert.equal(x.tips.length, 2, 'what to do is said, and taken away');assert.equal(x.tips[1], '');
  assert.deepEqual(x.scenes[0], {kit: '#f5d130', trim: '#1c3f94', oppKit: '#d81e2c', gkKit: '#39c3d6', name: 'דור פרץ', number: 10, gkNumber: 1, pid: '77', left: false, mood: 'night'}, 'the men of the match, in the match\'s colours');
  x = await run(request({mode: 'keep', party: true}), 'save');
  assert.deepEqual(x.r, {out: 'miss', how: 'save', auto: false});assert.ok(x.log.includes('role:keep:אתה בשער') && x.log.includes('askDive:5000') && !x.log.some(l => l.startsWith('askKick')));
  assert.equal(x.log[x.log.length - 1], 'celebrate:false:true', 'a save is his side\'s to celebrate');assert.equal(x.said[3].good, true);assert.equal(x.said[3].mine, false);assert.deepEqual(x.marks, [false]);
  x = await run(request({replay: false}), 'post');assert.deepEqual(x.r, {out: 'miss', how: 'post', auto: false});assert.ok(!x.log.includes('replay'));
  x = await run(request(), 'off', {arena: {kick: {aim: {x: 0, y: 1}, meter: .5, curl: 0, feint: false, auto: true}}});assert.equal(x.r.auto, true, 'a kick the clock took for him is said to be one');
  await assert.rejects(run(request(), 'goal', {noScene: true}), /did not load/);
  const ac = new AbortController(), hung = run(request(), 'goal', {arena: {hang: true}, signal: ac.signal});await wait(5);ac.abort();await assert.rejects(hung, e => e.name === 'AbortError', 'the manager can stop a kick that is waiting for a finger');

  /* the release itself, where one is staged in this tree: the same kick on its real rules */
  const home = path.join(root, pin.entry), staged = fs.existsSync(path.join(home, 'ph.json')) ? JSON.parse(fs.readFileSync(path.join(home, 'ph.json'), 'utf8')) : null;
  if (staged && fs.existsSync(path.join(home, staged.dir, 'src/core/rules.js'))) {
    const R = await import(pathToFileURL(path.join(home, staged.dir, 'src/core/rules.js')));let goals = 0, n = 0;const hows = new Set();
    for (let i = 0; i < 240; i++) {const log = [], said = [], mode = i % 2 ? 'keep' : 'kick', aim = {x: [-3, -2.4, 0, 2.4, 3.2][i % 5], y: [.4, 1.2, 2.1][i % 3]};
      const arena = fakeArena(log, {kick: {aim, meter: [.73, .6, .95][i % 3], curl: 0, feint: false, auto: false}, dive: {d: {x: [-2.6, 0, 2.6][i % 3], y: 1.2}, auto: false}});
      const r = await K.runKick(K.cleanKick(request({mode, replay: false})), {arena, rules: R, say: m => said.push(m), scene: async () => true, bag: R.makeCallBag(), pause: async () => {}});
      assert.ok(['goal', 'save', 'post', 'off'].includes(r.how));assert.equal(r.out === 'goal', r.how === 'goal');n++;if (r.out === 'goal') goals++;hows.add(r.how)}
    assert.ok(goals > n * .3 && goals < n * .9, `kicks of all kinds end both ways (${goals} of ${n})`);assert.ok(hows.has('save') && hows.has('goal'));
    console.log(`  the staged release ${staged.version}: ${goals} goals of ${n} kicks on its own rules`);
  } else console.log('  no release is staged in this tree: the real rules were not run (the deploy stages them)');
}

/* ---------- 3: the manager's side, in the built page ---------- */
async function manager() {
  const vc = new VirtualConsole();vc.on('jsdomError', e => {if (e.type === 'unhandled exception') errors.push(e.message)});
  const w = new JSDOM(fs.readFileSync(path.join(root, 'beginner.html'), 'utf8'), {url: 'https://play.test/beginner.html', runScripts: 'dangerously', pretendToBeVisual: true, storageQuota: 3e7, virtualConsole: vc,
    beforeParse(w) {w.__ilmNoSplash = 1;w.__noExtras = 1;w.matchMedia = () => ({matches: true});w.scrollTo = () => {}}}).window;
  try {
    const run = code => JSON.parse(w.eval(`JSON.stringify(${code})`));
    const net = {sent: [], on: null, kills: 0};
    w.__pkNet = on => {net.on = on;return {send: m => net.sent.push(JSON.parse(JSON.stringify(m))), kill: () => {net.kills++}}};
    const say = m => net.on(Object.assign({src: 'goalasso-pk', v: 1}, m)), last = () => net.sent[net.sent.length - 1];
    const ask = req => w.eval(`(()=>{window.pkAns=undefined;return BpkKick(${JSON.stringify(req)},r=>{window.pkAns=r===null?'own':r})})()`), ans = () => run('window.pkAns===undefined?null:window.pkAns');
    const fresh = () => {w.eval('BPK.bad=0;BPK.badAt=0;BPK.f&&BpkClose()');net.sent = []};
    /* nothing staged: the kick is not taken, and nothing is opened */
    assert.equal(run('typeof BpkKick'), 'function');w.__pkInfo = null;await w.eval('BpkProbe()');assert.equal(run('BPK.info'), null);assert.equal(ask(request()), false, 'no release, no frame');assert.equal(net.on, null);
    /* a release that is not one */
    for (const bad of [{dir: '../../x', version: '2'}, {dir: 'ph-XYZ', version: '2'}, 'ph-1234567', {}]) {w.__pkInfo = bad;await w.eval('BpkProbe()');assert.equal(run('BPK.info'), null)}
    w.__pkInfo = {dir: 'ph-9447dd3', version: '2.29.0', warm: ['src/game/arena.js', '../../../etc/passwd', 'a b.js', 7]};await w.eval('BpkProbe()');
    assert.deepEqual(run('BPK.info'), {dir: 'ph-9447dd3', version: '2.29.0', warm: ['src/game/arena.js']}, 'what the page keeps of ph.json is its folder, its version and plain paths');
    /* the whistle: the frame is made before anybody asks for a kick */
    w.eval('BpkSoon()');assert.ok(net.on, 'the frame is opened');assert.equal(net.sent.length, 0, 'and told nothing until it says it is ready');
    say({t: 'boot'});say({t: 'ready', version: '2.29.0'});assert.equal(net.sent.length, 1);assert.equal(last().t, 'warm');assert.deepEqual(last().safe, {t: 0, r: 0, b: 0, l: 0});assert.equal(last().src, 'goalasso-pk');assert.equal(last().v, 1);
    /* the kick */
    assert.equal(ask(request()), true);const k1 = last();assert.equal(k1.t, 'kick');assert.ok(/^k\d+[a-z0-9]+$/.test(k1.id));assert.equal(k1.mode, 'kick');assert.equal(k1.taker.name, 'דור פרץ');assert.deepEqual(k1.safe, {t: 0, r: 0, b: 0, l: 0});
    assert.equal(ask(request()), false, 'one kick at a time');assert.equal(ans(), null);
    say({t: 'load', p: 40});say({t: 'shown', id: 'someone-else'});assert.equal(run('BPK.f.shown'), false, 'a word about another kick is not about this one');
    say({t: 'shown', id: k1.id});assert.equal(run('BPK.f.shown'), true);say({t: 'cue', id: k1.id, k: 'contact', power: 80});
    say({t: 'result', id: k1.id, out: 'goal', how: 'goal', auto: false});assert.equal(ans(), null, 'the match waits for the picture to end');
    say({t: 'result', id: k1.id, out: 'miss', how: 'save', auto: false});say({t: 'done', id: k1.id, out: 'miss', how: 'off'});
    assert.deepEqual(ans(), {out: 'goal', how: 'goal', auto: false, heard: true}, 'the first word about how it ended is the one that counts');assert.equal(run('BPK.f'), null);assert.equal(net.kills, 1, 'and the frame is taken away');
    /* a frame that lies: an outcome that is not one, a goal that was saved */
    fresh();assert.equal(ask(request({mode: 'keep'})), true);say({t: 'ready'});let id = last().id;assert.equal(last().mode, 'keep');say({t: 'shown', id});
    say({t: 'result', id, out: 'goal', how: 'save'});say({t: 'result', id, out: 'won', how: 'banana'});assert.equal(run('BPK.f.res'), null, 'neither is taken');
    say({t: 'done', id, out: 'goal', how: '<b>'});let a = ans();assert.ok(a && ['goal', 'miss'].includes(a.out) && ['goal', 'save'].includes(a.how) && a.auto === true && !a.heard, 'the dice decide a kick the frame could not account for');
    /* a frame that gives up before the kick is on the screen: the caller is told to take it elsewhere, and it is not asked again at once */
    fresh();assert.equal(ask(request()), true);say({t: 'ready'});say({t: 'fail', why: 'the film did not load'});assert.equal(ans(), 'own');assert.equal(run('BPK.bad'), 1);
    assert.equal(ask(request()), false, 'not for the same penalty');w.eval('BPK.badAt=Date.now()-21000');assert.equal(ask(request()), true, 'the next one may try again');
    say({t: 'ready'});say({t: 'fail', why: 'again'});assert.equal(ans(), 'own');w.eval('BPK.badAt=Date.now()-21000');assert.equal(ask(request()), false, 'two failures and it is left alone for the visit');
    /* one that gives up after the kick was on the screen: the match still gets its answer */
    fresh();ask(request());say({t: 'ready'});id = last().id;say({t: 'shown', id});say({t: 'fail', why: 'context lost'});a = ans();assert.ok(a && a !== 'own' && a.auto === true, 'by the dice');
    fresh();ask(request());say({t: 'ready'});id = last().id;say({t: 'shown', id});say({t: 'result', id, out: 'miss', how: 'post'});say({t: 'fail', why: 'context lost'});assert.deepEqual(ans(), {out: 'miss', how: 'post', auto: false, heard: true}, 'or by what it had already said');
    /* one that never answers */
    fresh();ask(request());w.eval('BPK.f.k=7001;BPK.f.at=Date.now();BpkWatch(BPK.f)');assert.equal(ans(), 'own', 'a page that did not come up in seven seconds');
    fresh();ask(request());say({t: 'ready'});w.eval('BPK.f.k=3000;BPK.f.idle=8001;BPK.f.at=Date.now();BpkWatch(BPK.f)');assert.equal(ans(), 'own', 'a stadium that stopped loading');
    fresh();ask(request());say({t: 'ready'});say({t: 'load', p: 10});w.eval('BPK.f.k=6000;BPK.f.at=Date.now();BpkWatch(BPK.f)');assert.equal(ans(), null, 'one that is still loading is waited for');
    w.eval('BPK.f.k=25001;BpkWatch(BPK.f)');assert.equal(ans(), 'own', 'but not for ever');
    fresh();ask(request());say({t: 'ready'});id = last().id;say({t: 'shown', id});w.eval('BPK.f.s=60000;BPK.f.at=Date.now();BpkWatch(BPK.f)');assert.equal(ans(), null, 'a kick on the screen has its own clocks');
    w.eval('BPK.f.s=80001;BpkWatch(BPK.f)');a = ans();assert.ok(a && a !== 'own' && a.auto, 'a page that died in the middle of one does not hold the match');
    /* the match is left in the middle: nobody is answered */
    fresh();ask(request());say({t: 'ready'});const kills = net.kills;w.eval('BpkClose()');assert.equal(ans(), null);assert.equal(net.kills, kills + 1);assert.equal(last().t, 'stop');
    /* the frame itself (no stand-in): where it is put, and that it is turned with the match on an upright phone */
    fresh();w.__pkNet = undefined;w.innerWidth = 390;w.innerHeight = 844;w.eval('BpkSoon()');const el = w.document.querySelector('iframe.bpk');assert.ok(el, 'a frame');
    assert.match(el.getAttribute('src'), /^assets\/penalty-kick\/index\.html\?ph=ph-9447dd3(&v=[\w.-]+)?$/);assert.ok(el.classList.contains('rot'));assert.equal(el.style.width, '844px');assert.equal(el.style.height, '390px');assert.equal(el.style.transform, 'translateX(390px) rotate(90deg)', 'as the match is turned');
    assert.ok(w.document.querySelector('.bpk-wait').hidden, 'nothing is said before a kick is asked for');
    w.innerWidth = 844;w.innerHeight = 390;w.dispatchEvent(new w.Event('resize'));assert.equal(el.style.transform, '');assert.equal(el.classList.contains('rot'), false, 'and follows the phone when it is turned');
    w.eval('BpkClose()');assert.equal(w.document.querySelector('iframe.bpk'), null);assert.equal(w.document.querySelector('.bpk-wait'), null);
    const css = fs.readFileSync(path.join(root, 'beginner.html'), 'utf8');
    assert.match(css, /\.bpk\{z-index:13150;opacity:0;pointer-events:none/, 'the frame is unseen and untouchable until it is wanted');assert.match(css, /\.bpk\.live\.up\{opacity:1;pointer-events:auto\}/);
  } finally {w.close()}
}

(async () => {
  await staging();await hostScript();await manager();
  if (errors.length) {console.log('errors', errors);process.exit(1)}
  console.log('errors []');
})().catch(e => {console.error(e);process.exit(1)});
