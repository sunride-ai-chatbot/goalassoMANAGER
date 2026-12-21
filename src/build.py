#!/usr/bin/env python3
"""Build ligat-haal-manager.html (one self-contained file) from:
  src/index.html          the document shell (__CSS__ and __JS__ placeholders)
  src/styles/NN-*.css     stylesheets, concatenated in file-name order
  src/js/NN-*.js          scripts, concatenated in file-name order into one <script> (shared scope, no modules)
  data/*.json             Israeli club squads;  data/euro/*.json  European squads
  src/splash.webp, src/logo.webp  embedded as data URIs
  data/visuals/players.json       portrait identities (packs stay in assets/facepacks and load at runtime)
The numeric prefix is the load order: a file may use anything declared in files before it, and function declarations
are hoisted, so views may call engine code declared later. Keep new code in the file that owns the subject.
"""
import json, glob, os, base64, datetime, re, struct
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')

def read(p):
    with open(p, encoding='utf8') as fh:
        return fh.read()

def concat(folder, ext):
    files = sorted(glob.glob(os.path.join(SRC, folder, '*' + ext)))
    if not files:
        raise SystemExit('no ' + ext + ' files in src/' + folder)
    return ''.join(read(f) for f in files)

clubs = []
for f in sorted(glob.glob(os.path.join(ROOT, 'data', '*.json'))):
    clubs.append(json.loads(read(f)))
euro = {}
alef = []
for f in sorted(glob.glob(os.path.join(ROOT, 'data', 'euro', '*.json'))):
    try:
        d = json.loads(read(f))
        if d.get('players'):
            euro[d['name_he']] = [{k: p.get(k) for k in ('he', 'en', 'pos', 'age', 'nat', 'nat2', 'value_m') if k != 'nat2' or p.get('nat2')} for p in d['players'] if p.get('he')]
            if d.get('league', '').startswith('alef'):
                alef.append([d['name_he'], d.get('city') or '', d.get('c1') or '#1d4ed8', d.get('c2') or '#ffffff', d['league']])
    except Exception as e:
        print('skip', f, e)
youth_cfg = os.path.join(ROOT, 'data', 'config', 'youth-squads.json')
youth = {k: v['players'] for k, v in json.loads(read(youth_cfg))['clubs'].items()} if os.path.exists(youth_cfg) else {}

def enc(o):
    return json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('</script', '<\\/script')

def mdate(pattern):
    fs = glob.glob(os.path.join(ROOT, 'data', pattern))
    return datetime.date.fromtimestamp(max(os.path.getmtime(f) for f in fs)).strftime('%d.%m.%Y') if fs else None

meta = {'israel': {'clubs': len(clubs), 'players': sum(len(c['players']) for c in clubs), 'date': mdate('*.json')},
        'euro': {'clubs': len(euro), 'players': sum(len(v) for v in euro.values()), 'date': mdate('euro/*.json')},
        'alef': {'clubs': len(alef), 'players': sum(len(euro[a[0]]) for a in alef)}, 'youth': {'clubs': len(youth), 'players': sum(len(v) for v in youth.values())}}

def data_uri(name):
    with open(os.path.join(SRC, name), 'rb') as fh:
        return 'data:image/webp;base64,' + base64.b64encode(fh.read()).decode()

shell = read(os.path.join(SRC, 'index.html'))
assert '__CSS__' in shell and '__JS__' in shell, 'src/index.html must contain __CSS__ and __JS__'
page = shell.replace('__CSS__', concat('styles', '.css')).replace('__JS__', concat('js', '.js'))
catalog = json.loads(read(os.path.join(ROOT, 'data', 'sponsors', 'catalog.json')))
assert len(catalog) == 50 and len({b['id'] for b in catalog}) == 50, 'Expected 50 unique sponsor brands'
def logo_ratio(path):
    """width / height of a sponsor logo, read without an imaging library: the IHDR of a PNG, the viewBox of an SVG."""
    with open(path, 'rb') as fh:
        head = fh.read(4096)
    if head[:8] == b'\x89PNG\r\n\x1a\n':
        w, h = struct.unpack('>II', head[16:24])
    else:
        m = re.search(r'viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)', head.decode('utf8', 'replace'))
        assert m, 'No viewBox in sponsor logo: ' + path
        w, h = float(m.group(1)), float(m.group(2))
    assert w > 0 and h > 0, 'Empty sponsor logo: ' + path
    return round(w / h, 3)

for b in catalog:
    assert os.path.isfile(os.path.join(ROOT, b['logo'])), 'Missing sponsor logo: ' + b['id']
    b['ar'] = logo_ratio(os.path.join(ROOT, b['logo']))   # the newspaper's sign hugs the logo (npSignHTML): an SVG with a viewBox alone has no size of its own as an <img>
page = page.replace('__SPONSOR_CATALOG__', enc(catalog))
page = page.replace('__SPLASH_IMG__', data_uri('splash.webp')).replace('__LOGO_IMG__', data_uri('logo.webp'))

# player portraits: identity manifest (data/visuals/players.json) + per-club packs in assets/facepacks (loaded at runtime)
visuals = json.loads(read(os.path.join(ROOT, 'data', 'visuals', 'players.json')))
face_names = {p['he']: p['visualId'] for p in visuals['players']}
for c in clubs:
    for p in c['players']:
        if p['he'] not in face_names:
            raise ValueError('Missing portrait identity: ' + p['he'])
for face in visuals['faces'].values():
    if not os.path.isfile(os.path.join(ROOT, 'assets', 'facepacks', face['pack'] + '.json')):
        raise ValueError('Missing portrait pack: ' + face['pack'])
# portrait status and skin tone come from the offline rebuild (scripts/build-portraits.py → data/visuals/portrait-audit.json);
# anything not marked ok there renders the designed fallback in the game
audit_path = os.path.join(ROOT, 'data', 'visuals', 'portrait-audit.json')
audit = json.loads(read(audit_path)) if os.path.isfile(audit_path) else {}
def hair_top(k):
    # where the hair starts in the canonical 240x300 frame (px from the top): round avatars frame every head by it
    t = audit.get(k, {}).get('hairTop')
    return int(round(t * 300)) if isinstance(t, (int, float)) else None
runtime_faces = {k: {'pack': v['pack'], 'status': 'ok' if audit.get(k, {}).get('status') == 'ok' else 'unresolved',
                     'skin': audit.get(k, {}).get('skin') or v.get('skin'), 'bust': 1 if audit.get(k, {}).get('shoulders', 1) >= 0.3 else 0, 'top': hair_top(k)}
                 for k, v in visuals['faces'].items()}
# European real squads (data/visuals/euro-players.json, written by scripts/import-commons-portraits.py): keyed by the
# club's Hebrew name + the player's English name exactly as in data/euro; `euroEn` covers saves made before identities
# existed and only lists English names that are unique across all European squads
euro_path = os.path.join(ROOT, 'data', 'visuals', 'euro-players.json')
euro_v = json.loads(read(euro_path)) if os.path.isfile(euro_path) else {'players': [], 'faces': {}}
euro_ids, en_count, en_id = {}, {}, {}
for p in euro_v['players']:
    euro_ids[p['club'] + '|' + p['en']] = p['visualId']
    en_count[p['en']] = en_count.get(p['en'], 0) + 1; en_id[p['en']] = p['visualId']
for sq in euro.values():
    for r in sq:
        en_count[r.get('en')] = en_count.get(r.get('en'), 0) + (0 if r.get('en') in en_id else 1)
for k, v in euro_v['faces'].items():
    if not os.path.isfile(os.path.join(ROOT, 'assets', 'facepacks', v['pack'] + '.json')):
        raise ValueError('Missing portrait pack: ' + v['pack'])
    runtime_faces[k] = {'pack': v['pack'], 'status': 'ok' if audit.get(k, {}).get('status') == 'ok' else 'unresolved', 'skin': audit.get(k, {}).get('skin'),
                        'bust': 1 if audit.get(k, {}).get('shoulders', 1) >= 0.3 else 0, 'top': hair_top(k)}
page = page.replace('__PLAYER_VISUALS__', enc({'names': face_names, 'faces': runtime_faces, 'euro': euro_ids,
                                               'euroEn': {n: i for n, i in en_id.items() if en_count.get(n) == 1}}))
# Supabase (multiplayer): public URL + anon/publishable key only, from the environment or a local .env. Never the
# service_role key. Missing values leave multiplayer switched off in the build (the client shows "לא מוגדר").
def supabase_cfg():
    env = dict(os.environ)
    dotenv = os.path.join(ROOT, '.env')
    if os.path.isfile(dotenv):
        for line in open(dotenv, encoding='utf8'):
            line = line.strip()
            if line and not line.startswith('#') and '=' in line:
                k, v = line.split('=', 1)
                env.setdefault(k.strip(), v.strip().strip('"').strip("'"))
    public = json.loads(read(os.path.join(ROOT, 'data', 'config', 'multiplayer-public.json')))
    url, key = env.get('SUPABASE_URL') or public['url'], env.get('SUPABASE_PUBLISHABLE_KEY') or public['key']
    if not url or not key or 'YOUR-PROJECT' in url or key.startswith('your-'):
        return None
    assert key.startswith('sb_publishable_'), 'only a publishable key may be embedded'
    return {'url': url.rstrip('/'), 'key': key}
page = page.replace('__SUPABASE_BUILD__', enc(supabase_cfg()))
# Shared league: two phones must simulate the same match, so each carries a fingerprint of the source files the
# match depends on (the engine, the player model, the penalty rules). Phones whose fingerprints differ are told to
# update instead of quietly disagreeing about a result. Screens and styles are deliberately not part of it.
import hashlib as _h
SIM_FILES = ['02-util.js', '03-players.js', '04-euro-clubs.js', '06-lineup.js', '07-engine.js', '10-realism.js', '12-manager.js', '13-tactics.js',
             '27-render.js', '32-chemistry-dev.js', '33-staff-analyst.js', '35d-crest.js', '35f-league-sim.js', '36f-penalty.js', '36j-penalty-cup.js', '37-live.js']
page = page.replace('__SIM_SRC__', _h.sha256(''.join(read(os.path.join(SRC, 'js', f)) for f in SIM_FILES).encode('utf8')).hexdigest()[:12])
out = page.replace('__CLUBS_JSON__', enc(clubs)).replace('__EURO_JSON__', enc(euro)).replace('__DATA_META__', enc(meta)).replace('__YOUTH_JSON__', enc(youth)).replace('__ALEF_JSON__', enc(alef))
for ph in ('__CSS__', '__JS__', '__SPLASH_IMG__', '__LOGO_IMG__', '__PLAYER_VISUALS__', '__CLUBS_JSON__', '__EURO_JSON__', '__DATA_META__', '__SUPABASE_BUILD__', '__YOUTH_JSON__', '__ALEF_JSON__', '__SIM_SRC__'):
    assert ph not in out, 'unfilled placeholder ' + ph
# build stamp: a hash of the page content, so a live check can tell which build a server is actually serving
# The beginner page is this page with its own boot files and styles, so they are part of what is hashed: the id used to be a hash of the full
# game alone, and a change to src/beginner only (most of them) shipped under the old id — the open page never learned that a newer build was
# up (36i-version.js compares ids), and two different beginner builds carried the same ?v= in their address.
import hashlib
BEGINNER_JS = ['app.js', 'engage.js', 'daily.js', 'edition.js', 'moves.js', 'bids.js', 'train.js', 'cups.js', 'depth.js', 'book.js', 'deals.js', 'pk.js', 'play.js', 'duel.js', 'boot.js']
BEGINNER_CSS = ['style.css', 'arena.css', 'engage.css']
beginner_src = '\n'.join(read(os.path.join(SRC, 'beginner', f)) for f in BEGINNER_JS + BEGINNER_CSS)
build_id = hashlib.sha256((out + beginner_src).encode('utf8')).hexdigest()[:12]
# ...and the time of the commit it was built from (Israel time), shown to the player as the version; version.json carries
# the same pair so an open page can find out that the server has a newer build (36i-version.js)
import subprocess
try:
    built = subprocess.run(['git', '-C', ROOT, 'log', '-1', '--format=%cd', '--date=format-local:%d.%m.%Y %H:%M'], capture_output=True, text=True,
                           env=dict(os.environ, TZ='Asia/Jerusalem'), timeout=20).stdout.strip()
except Exception:
    built = ''
out = out.replace('<head>', '<head>\n<meta name="goalasso-build" content="%s">\n<meta name="goalasso-built" content="%s">' % (build_id, built), 1)
with open(os.path.join(ROOT, 'version.json'), 'w', encoding='utf8') as fh:
    json.dump({'build': build_id, 'built': built}, fh)
with open(os.path.join(ROOT, 'ligat-haal-manager.html'), 'w', encoding='utf8') as fh:
    fh.write(out)
print('clubs:', len(clubs), 'players:', sum(len(c['players']) for c in clubs), 'euro clubs:', len(euro),
      'euro players:', sum(len(v) for v in euro.values()), 'size KB:', len(out.encode('utf8')) // 1024)

# Separate beginner surface; source engine and player identities remain shared.
# Replace only the boot entry, leaving the Pro output above unchanged.
# The beginner game is one script scope in file order; boot.js runs it and so stands last (a `const` of a later file is not
# there yet for code that already runs). The styles follow the same idea: arena.css repaints style.css, the rest add to it.
beginner = out.replace(read(os.path.join(SRC, 'js', '38-boot.js')), '\n'.join(read(os.path.join(SRC, 'beginner', f)) for f in BEGINNER_JS))
beginner = beginner.replace('</style>', '\n' + '\n'.join(read(os.path.join(SRC, 'beginner', f)) for f in BEGINNER_CSS) + '\n</style>', 1)
beginner = beginner.replace('<title>GOALASSO</title>', '<title>GOALASSO START · מתחילים</title>')
beginner = beginner.replace('<link rel="manifest" href="assets/manifest.webmanifest">', '')
with open(os.path.join(ROOT, 'beginner.html'), 'w', encoding='utf8') as fh:
    fh.write(beginner)
print('beginner entry: beginner.html')
