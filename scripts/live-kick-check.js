// Is Penalty Hero 2 really there for a penalty of the played match? Opens the deployed site in a phone-sized browser,
// reads what the deploy staged (assets/penalty-kick/ph.json) and takes one kick and one dive in the host page by
// itself (its lab mode, ?demo=). Writes report.json and pictures. A file that is not served, a film that does not
// load or a kick that does not end is what this is for; what a real iPhone does with it, it cannot say.
//   NODE_PATH=<playwright> node scripts/live-kick-check.js <site url> <output folder>
const fs = require('fs'), path = require('path');
const {chromium} = require('playwright');
const [, , site = 'https://sunride-ai-chatbot.github.io/goalassoMANAGER/', out = '/tmp/kick'] = process.argv;
(async () => {
  fs.mkdirSync(out, {recursive: true});
  const report = {asked: site, at: new Date().toISOString(), ok: false, kicks: []};
  /* CHROME_PATH: a browser that is already on the machine (a developer's container), instead of Playwright's own */
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'].concat(process.env.CHROME_PATH ? ['--no-sandbox', '--disable-dev-shm-usage'] : [])});
  try {
    const ctx = await browser.newContext({viewport: {width: 844, height: 390}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'he-IL'});
    const page = await ctx.newPage(), missing = [], errors = [];
    page.on('response', r => {if (r.status() >= 400) missing.push(r.status() + ' ' + r.url().slice(0, 200))});
    page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
    await page.goto(site, {waitUntil: 'domcontentloaded', timeout: 60000});
    const home = new URL('.', page.url()).href;report.home = home;
    report.build = await page.evaluate(() => (document.querySelector('meta[name="goalasso-build"]') || {}).content || '').catch(() => '');
    const r = await ctx.request.get(home + 'assets/penalty-kick/ph.json?t=' + Date.now());
    report.staged = r.ok() ? await r.json() : null;report.stagedStatus = r.status();
    if (report.staged) {report.staged = {dir: report.staged.dir, version: report.staged.version, commit: report.staged.commit, files: report.staged.files, bytes: report.staged.bytes, warm: (report.staged.warm || []).length}}
    if (report.staged && /^ph-[0-9a-f]{7}$/.test(report.staged.dir)) {
      for (const mode of ['kick', 'keep']) {
        const k = {mode}, t0 = Date.now();report.kicks.push(k);
        await page.goto(`${home}assets/penalty-kick/index.html?ph=${report.staged.dir}&demo=${mode}&sal=47&sar=34&t=${Date.now()}`, {waitUntil: 'load', timeout: 60000});
        k.ready = await page.waitForFunction(() => window.__pk && window.__pk.arena && window.__pk.arena.stage && (window.__pkSaid || []).some(m => m.t === 'shown'), null, {timeout: 120000}).then(() => true, () => false);
        k.readyMs = Date.now() - t0;k.picture = await page.evaluate(() => window.__pk && window.__pk.arena && window.__pk.arena.kind || null).catch(() => null);
        await page.waitForTimeout(1500);await page.screenshot({path: path.join(out, `kick-${mode}-1.png`)});
        /* how it is laid out: Penalty Hero's own crests in the scoreboard, and (a phone on its side) a picture taller than the screen, of which the screen shows the middle */
        k.look = await page.evaluate(() => {const a = document.querySelector('#arena'), r = a && a.getBoundingClientRect();return {crests: document.querySelectorAll('.hud .crest-box svg').length, circles: document.querySelectorAll('.hud .marks i').length,
          box: r ? [Math.round(r.top), Math.round(r.height), innerHeight] : null}}).catch(() => null);
        if (k.ready) {
          await page.evaluate(m => m === 'kick' ? window.__pk.arena._kick(2.4, 1.6, .73) : window.__pk.arena._dive('L'), mode);
          await page.waitForTimeout(2600);await page.screenshot({path: path.join(out, `kick-${mode}-2.png`)});
          await page.mouse.click(422, 195);   // a tap skips the replay
          k.done = await page.waitForFunction(() => (window.__pkSaid || []).some(m => m.t === 'done'), null, {timeout: 90000}).then(() => true, () => false);
        }
        k.said = await page.evaluate(() => (window.__pkSaid || []).filter(m => m.t !== 'load').map(m => m.t + (m.k ? ':' + m.k : '') + (m.how ? ':' + m.how : '') + (m.why ? ':' + m.why : ''))).catch(() => []);
        k.ms = Date.now() - t0;
      }
    }
    report.missing = missing.slice(0, 20);report.errors = errors.slice(0, 10);
    report.ok = !!report.staged && report.kicks.length === 2 && report.kicks.every(k => k.ready && k.done && k.look && k.look.crests === 2 && k.look.circles === 1 && k.look.box && k.look.box[1] > k.look.box[2]) && !missing.length && !errors.length;
  } catch (e) {report.crash = String(e && e.stack || e).slice(0, 600)} finally {await browser.close()}
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
})();
