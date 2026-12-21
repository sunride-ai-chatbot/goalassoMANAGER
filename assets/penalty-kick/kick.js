// One penalty of a played match, taken in Penalty Hero 2.
//
// The manager opens this page in a frame over the match when the referee points to the spot, tells it who kicks,
// who keeps and in which colours, and gets back how it ended. Everything that is the penalty itself (the filmed
// taker, the keeper, the hold-aim-release kick, the dive, the rules that decide it) is Penalty Hero's own code,
// loaded as it is from the release that the deploy staged beside this page (ph-<commit>/, see
// scripts/stage-penalty-kick.mjs); this file only runs one kick of it and speaks to the manager.
//
// The two pages talk with postMessage and trust nothing they are told: same origin, the one window, the one tag,
// and every field of a request is rebuilt here before it is used (cleanKick).
//   to the manager   boot · ready{version} · load{p} · shown{id} · cue{k} · result{id,out,how,auto} · done{id,out,how} · fail{why}
//   from the manager warm · kick{…} · safe{…} · stop
export const TAG = 'goalasso-pk', PROTO = 1;

const HEX = /^#[0-9a-f]{6}$/i, FACE = /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/;
const txt = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);
const num = (v, lo, hi, d) => {v = Number(v);return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d};
const hex = (v, d) => typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d;
export const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
/** Dark or light ink on a colour (the rule Penalty Hero uses for a number on a kit). */
export const inkFor = c => {const n = parseInt(c.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255;return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#0b1020' : '#ffffff'};
/** The name on the back of the shirt: the whole name when it fits, else without the first name. */
export const shirtOf = name => {if (name.length <= 13) return name;const parts = name.split(/\s+/);return parts.length > 1 ? parts.slice(1).join(' ').slice(0, 16) : name.slice(0, 16)};

/** A request of the manager, rebuilt field by field. Null when it is not one. */
export function cleanKick(q) {
  if (!q || typeof q !== 'object') return null;
  const mode = q.mode === 'kick' || q.mode === 'keep' ? q.mode : null;
  if (!mode) return null;
  const t = q.taker || {}, k = q.keeper || {}, c = q.kits || {}, cl = q.clubs || {};
  /* a club: its full name (Penalty Hero draws a club's crest from it), the short one that is shown, its own two colours */
  const side = o => {const name = txt(o && o.name, 40) || '—';return {name, short: txt(o && o.short, 22) || name.slice(0, 22), c1: hex(o && o.c1, '#26384a'), c2: hex(o && o.c2, '#d2deed'), goals: num(o && o.goals, 0, 99, 0) | 0}};
  const name = txt(t.name, 40) || 'הבועט';
  return {
    id: txt(q.id, 24).replace(/[^\w-]/g, ''), mode,
    taker: {name, shirt: txt(t.shirt, 16) || shirtOf(name), no: num(t.no, 1, 99, 9) | 0, shot: Math.round(num(t.shot, 35, 96, 70)), pid: txt(t.pid, 24).replace(/[^\w:-]/g, ''),
      face: typeof t.face === 'string' && t.face.length < 400000 && FACE.test(t.face) ? t.face : ''},
    keeper: {name: txt(k.name, 40) || 'השוער', no: num(k.no, 1, 99, 1) | 0, keep: Math.round(num(k.keep, 35, 96, 60))},
    kits: cleanKits(c), clubs: {taker: side(cl.taker), keeper: side(cl.keeper)}, me: txt(q.me, 24),
    minute: num(q.minute, 0, 130, 0) | 0, pressure: q.pressure ? 1 : 0,
    timeKick: num(q.timeKick, 3000, 20000, 10000), timeDive: num(q.timeDive, 2500, 20000, 5000),
    replay: q.replay !== false, party: q.party !== false, safe: cleanSafe(q.safe)
  };
}
export function cleanKits(c) {c = c || {};return {kit: hex(c.kit, '#c6f24e'), trim: hex(c.trim, '#10151d'), oppKit: hex(c.oppKit, '#e9edf2'), gkKit: hex(c.gkKit, '#f2b233')}}
export function cleanSafe(s) {s = s || {};return {t: num(s.t, 0, 90, 0), r: num(s.r, 0, 90, 0), b: num(s.b, 0, 90, 0), l: num(s.l, 0, 90, 0)}}

const sleep = (ms, signal) => new Promise((res, rej) => {
  if (signal && signal.aborted) return rej(aborted());
  const t = setTimeout(() => {signal && signal.removeEventListener('abort', stop);res()}, ms);
  const stop = () => {clearTimeout(t);rej(aborted())};
  signal && signal.addEventListener('abort', stop, {once: true});
});
const aborted = () => Object.assign(new Error('aborted'), {name: 'AbortError'});

/* ---------- the screen around the arena: Penalty Hero's own scoreboard and its taker's strip ----------
   A row of the scoreboard is Penalty Hero's: the club's crest as that game draws it (its own invented shield in the club's
   colours, from `crest`, the release's clubCrest), the club, who plays it, the circle of the kick and the score — here the
   match's score, and one circle, because this is one kick and not five. The side that kicks is lit, his own club is first. */
export function hudHTML(k, crest) {
  const mine = k.mode === 'kick' ? 'taker' : 'keeper', other = mine === 'taker' ? 'keeper' : 'taker';
  const badge = s => {let svg = '';try {svg = crest ? String(crest({name: s.name, short: s.short, c1: s.c1, c2: s.c2}) || '') : ''} catch (e) {}
    return svg ? `<span class="crest-box" aria-hidden="true">${svg}</span>` : `<span class="crest-box pk-kit" style="--c1:${s.c1};--c2:${s.c2}" aria-hidden="true"><i></i></span>`};
  const row = key => {
    const s = k.clubs[key], who = key === mine ? (k.me ? esc(k.me) + ' · ' : '') + 'אתה' : 'המחשב';
    return `<div class="hud-row${key === 'taker' ? ' on' : ''}" data-side="${key}">${badge(s)}<div class="hud-names"><strong>${esc(s.short)}</strong><small>${who}</small></div>` +
      `<span class="marks" aria-hidden="true">${key === 'taker' ? '<i></i>' : ''}</span><b class="score">${s.goals}</b></div>`;
  };
  return `<div class="hud-side pk-when"><b>פנדל</b><bdi dir="ltr">${k.minute}'</bdi></div><div class="hud-rows">${row(mine)}${row(other)}</div>`;
}
export function whoHTML(k) {
  const iKick = k.mode === 'kick', kit = k.kits.kit;
  return `<span class="face${k.taker.face ? ' has' : ''}" style="--kit:${kit};--ink:${inkFor(kit)}" aria-hidden="true"><b>${k.taker.no}</b>${k.taker.face ? `<img alt="" decoding="async" draggable="false" src="${k.taker.face}">` : ''}</span>` +
    `<div><strong>בועט: ${esc(k.taker.name)} <bdi class="no">${k.taker.no}</bdi></strong><small><span>בעיטה <bdi>${k.taker.shot}</bdi></span><i> · </i><span>בשער: ${esc(k.keeper.name)} <bdi>${k.keeper.keep}</bdi></span></small></div>` +
    `<span class="role ${iKick ? 'kick' : 'keep'}">${iKick ? 'אתה בועט' : 'אתה בשער'}</span>`;
}
/** A left-footed taker stands on the other side of the ball (Penalty Hero deals the foot from the player, always the same). */
export const leftOf = (k, R) => !!R.leftFooted(k.taker.pid || k.taker.name);

/**
 * One kick, start to finish, on an arena that already exists. `say` tells the manager; `scene` dresses the picture.
 * It is the computer's branch of Penalty Hero's own duel (src/game/match.js), for a single kick: the same questions,
 * the same resolveKick, the same picture. Resolves {out, how, auto}; rejects with AbortError when the manager stops it.
 */
export async function runKick(k, {arena, rules: R, say, scene, mark = () => {}, signal, random = Math.random, bag, pause = sleep}) {
  const iKick = k.mode === 'kick', T = k.taker, K = k.keeper, hint = t => arena.hint(t);
  const ok = await scene({...k.kits, name: T.shirt, number: T.no, gkNumber: K.no, pid: T.pid, left: leftOf(k, R), mood: 'night'});
  if (signal && signal.aborted) throw aborted();
  if (!ok) throw new Error('the picture did not load');
  arena.pressure(k.pressure);
  arena.info && arena.info({taker: `${T.name} #${T.no} (${T.shot})`, dive: '', how: ''});
  say({t: 'shown', id: k.id});say({t: 'cue', id: k.id, k: 'whistle'});
  arena.role({iKick, keeperTag: iKick ? 'בשער: ' + K.name : 'אתה בשער'});
  const local = R.makeRng((random() * 2 ** 32) >>> 0), seed = 'match:' + Math.floor(local() * 2 ** 32).toString(16);
  let kick, dive, auto = false;
  if (iKick) {
    hint('החזק, כוון ושחרר כשהסמן באזור הלבן. קשת מעקלת\u00a0· אצבע שנייה מטעה');
    const c = await arena.askKick({shotSkill: T.shot, keeperSkill: K.keep, pressure: k.pressure, timeMs: k.timeKick, signal});
    kick = {aim: c.aim, meter: c.meter, curl: c.curl, feint: !!c.feint};auto = !!c.auto;dive = R.aiDive(K.keep, local);
  } else {
    hint('אתה בשער: גרור את העיגול למקום הזינוק ושחרר');
    const c = await arena.askDive({timeMs: k.timeDive, signal});
    dive = c.d;auto = !!c.auto;const a = R.aiKick(T.shot, local, null);kick = {aim: a.aim, meter: a.meter, curl: a.curl, feint: !!a.feint};
    await pause(250, signal);
  }
  if (signal && signal.aborted) throw aborted();
  const result = R.resolveKick({aim: kick.aim, meter: kick.meter, shotSkill: T.shot, keeperSkill: K.keep, dive, curl: kick.curl || 0, feint: kick.feint, rng: R.makeRng(String(seed)), wx: null});
  const out = result.out === 'goal' ? 'goal' : 'miss', how = ['goal', 'save', 'post', 'off'].includes(result.how) ? result.how : out === 'goal' ? 'goal' : 'off';
  hint('');arena.roleOff();
  let told = false;
  const settle = () => {
    if (told) return;told = true;
    const word = R.resultWord(result.how, iKick, result.catch, bag || (() => 'גוללללללל!'));
    arena.flash(word.text, word.good);arena.cheer(word.good ? 1 : .3);mark(out === 'goal');
    say({t: 'result', id: k.id, out, how, auto, mine: iKick, good: !!word.good, caught: !!result.catch, over: !!R.overTheBar(result)});
  };
  await arena.play(result, {onContact: () => say({t: 'cue', id: k.id, k: 'contact', power: result.power}), onResult: settle, signal, decisive: true});settle();
  if (k.replay && !(signal && signal.aborted)) await arena.replay(result, {signal});
  if (k.party && !(signal && signal.aborted)) await arena.celebrate({signal, goal: how === 'goal', win: iKick === (out === 'goal')});
  await pause(450, signal);
  return {out, how, auto};
}

/* ---------- the page ---------- */
function boot() {
  const up = window.parent !== window ? window.parent : null, here = location.origin, q = new URLSearchParams(location.search), dir = q.get('ph') || '', demo = q.get('demo');
  const say = m => {try {if (demo) {console.log('pk', JSON.stringify(m));(window.__pkSaid = window.__pkSaid || []).push(m)} else if (up) up.postMessage({src: TAG, v: PROTO, ...m}, here)} catch (e) {}};
  const app = document.getElementById('app');
  const fail = (why, id) => {say({t: 'fail', id: id || '', why: String(why && why.message || why).slice(0, 120)})};
  say({t: 'boot'});
  if (!/^ph-[0-9a-f]{7}$/.test(dir)) return fail('no release');
  const base = new URL(dir + '/', location.href), own = document.querySelector('style');
  const sheet = f => new Promise((res, rej) => {const l = document.createElement('link');l.rel = 'stylesheet';l.href = new URL(f, base).href;l.onload = res;l.onerror = () => rej(new Error('missing ' + f));document.head.insertBefore(l, own)});
  const stop = e => e.preventDefault();
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu']) document.addEventListener(ev, stop, {passive: false});

  let A = null, R = null, crest = null, arena = null, bag = null, chain = Promise.resolve(), ac = null, busy = '', dead = false, watch = null;
  const mods = Promise.all([sheet('src/styles.css'), sheet('src/premium.css'), import(new URL('src/game/arena.js', base).href), import(new URL('src/core/rules.js', base).href)])
    .then(async ([, , a, r]) => {A = a;R = r;bag = R.makeCallBag();let version = '';try {version = String((await import(new URL('src/version.js', base).href)).VERSION || '')} catch (e) {}
      try {crest = (await import(new URL('src/ui/crest.js', base).href)).clubCrest || null} catch (e) {}   // the crests are Penalty Hero's own; without them a club is its two colours
      say({t: 'ready', version});return true})
    .catch(e => {fail(e);return false});

  /* the arena, once: the cues it gives for sound and touch go to the manager, which owns the sound of the match */
  const cues = {unlock() {}, tap() {}, buzz(kind) {if (busy) say({t: 'cue', id: busy, k: 'buzz', kind: kind === 'kick' ? 'kick' : 'tap'})}};
  const stored = () => {try {return Math.max(0, Math.min(2, parseInt(localStorage.getItem('goalasso.pk.q') || '0', 10) || 0))} catch (e) {return 0}};
  function mount() {
    if (arena) return arena;
    app.innerHTML = '<div class="hud" id="hud"></div><div class="arena" id="arena"></div><div class="who" id="who" aria-live="polite"></div>';
    const host = app.querySelector('#arena');
    arena = A.createArena(host, {audio: cues, quality: () => ({level: stored(), auto: true}), onQuality: l => {try {localStorage.setItem('goalasso.pk.q', String(l))} catch (e) {}}});
    /* the loading line is the arena's own; the manager is told how far it is, and when the film could not be loaded at all */
    watch = new MutationObserver(() => {const el = host.querySelector('.ar-load');if (!el || el.hidden) return;
      if (el.querySelector('button')) return fail('the film did not load', busy);
      const m = /(\d+)%/.exec(el.textContent || '');if (m) say({t: 'load', p: +m[1]})});
    watch.observe(host, {subtree: true, childList: true, characterData: true});
    window.__pk = {arena};
    return arena;
  }
  /* one scene at a time: the arena builds its picture once, and a second request while it builds would build a second one */
  const scene = opts => {mount();const p = chain.then(() => dead ? false : arena.scene(opts));chain = p.catch(() => false);return p};
  const safe = s => {const st = document.documentElement.style;st.setProperty('--sat', s.t + 'px');st.setProperty('--sab', s.b + 'px');st.setProperty('--sal', s.l + 'px');st.setProperty('--sar', s.r + 'px')};

  /* With the whistle: the picture's own modules (the 3D view and its library) are read, so the kick finds them parsed. The
     stadium itself is not built yet — that waits for the kick, by when the match has let go of its large buffers: a phone
     holds both games' pictures in one memory, and the films alone are some 260 MB once they are decoded. */
  async function warm(m) {if (!(await mods) || dead) return;safe(cleanSafe(m.safe));try {await import(new URL('assets/penalties29/demo3d/penalty.js', base).href)} catch (e) {}}
  async function kick(m) {
    if (!(await mods) || dead) return;
    const k = cleanKick(m);
    if (!k || !k.id) return fail('not a kick', m && m.id);
    if (busy) return;busy = k.id;ac = new AbortController();
    try {
      safe(k.safe);mount();app.querySelector('#hud').innerHTML = hudHTML(k, crest);app.querySelector('#who').innerHTML = whoHTML(k);
      app.classList.toggle('lefty', leftOf(k, R));app.classList.toggle('keeping', k.mode === 'keep');
      const mark = goal => {const row = app.querySelector('.hud-row.on');if (!row) return;const i = row.querySelector('.marks i');if (i) i.className = goal ? 'in' : 'no';if (goal) {const sc = row.querySelector('.score');sc.textContent = String(k.clubs.taker.goals + 1);sc.classList.add('pk-up')}};
      const r = await runKick(k, {arena, rules: R, say, scene, mark, signal: ac.signal, bag});
      say({t: 'done', id: k.id, out: r.out, how: r.how, auto: r.auto});
    } catch (e) {if (e && e.name === 'AbortError') return;console.error(e);fail(e, k.id)} finally {busy = ''}
  }
  function stopAll() {dead = true;try {ac && ac.abort()} catch (e) {}try {watch && watch.disconnect()} catch (e) {}try {arena && arena.dispose()} catch (e) {}arena = null}

  window.addEventListener('message', e => {
    if (!up || e.source !== up || e.origin !== here) return;
    const d = e.data;
    if (!d || d.src !== TAG || d.v !== PROTO) return;
    if (d.t === 'warm') warm(d);else if (d.t === 'kick') kick(d);else if (d.t === 'safe') safe(cleanSafe(d.safe));else if (d.t === 'stop') stopAll();
  });
  window.addEventListener('pagehide', stopAll);
  /* the lab: assets/penalty-kick/?ph=ph-…&demo=kick (or keep) takes one kick with nobody asking for it; with &loop=1 a kick
     and a dive take turns for as long as the page is open (turned.html uses it to try touches on a real phone) */
  if (demo) {
    const mta = {name: 'מכבי תל אביב', short: 'מכבי ת"א', c1: '#f5d000', c2: '#1d4ed8'}, hbs = {name: 'הפועל באר שבע', short: 'הפועל ב"ש', c1: '#d7141a', c2: '#ffffff'};
    const sample = mode => ({id: 'demo' + Date.now().toString(36), mode, minute: 63, pressure: q.has('pressure') ? 1 : 0, party: false, me: 'דני',
      taker: {name: 'בועט לדוגמה', no: mode === 'keep' ? 23 : 10, shot: 82, pid: q.get('pid') || (mode === 'keep' ? 'demo23' : 'demo10')}, keeper: {name: 'שוער לדוגמה', no: 1, keep: 78},
      kits: mode === 'keep' ? {kit: hbs.c1, trim: hbs.c2, oppKit: mta.c1, gkKit: '#39c3d6'} : {kit: mta.c1, trim: mta.c2, oppKit: hbs.c1, gkKit: '#39c3d6'},
      clubs: mode === 'keep' ? {taker: {...hbs, goals: 1}, keeper: {...mta, goals: 1}} : {taker: {...mta, goals: 0}, keeper: {...hbs, goals: 1}},
      safe: {l: +q.get('sal') || 0, r: +q.get('sar') || 0, b: +q.get('sab') || 0}});
    let mode = demo === 'keep' ? 'keep' : 'kick';
    const turn = async () => {await kick(sample(mode));if (!q.has('loop') || dead) return;mode = mode === 'kick' ? 'keep' : 'kick';setTimeout(turn, 900)};
    turn();
  }
}
if (typeof window !== 'undefined' && typeof document !== 'undefined' && !window.__pkNoBoot && document.getElementById('app')) boot();
