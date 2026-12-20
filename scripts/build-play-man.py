#!/usr/bin/env python3
"""The body of the men in the match you play (assets/play/man.bin).

The first bodies of that match were lofted in code (assets/play/body.js): rings along a trunk and four limbs. They bend like
skin, but a ring is a ring: no calf, no collar-bone, a mitten for a hand, a mask for a face. The owner asked for the picture
of a real match, and a man is the thing in it the eye knows best. So the surface is now a human one: the MakeHuman base mesh
"hm08", which its authors released into the public domain (CC0 1.0, as are its targets, rig and weights), shaped as a young
athletic man, fitted to this game's own skeleton of twenty-one bones and dressed here in a kit made from its own surface.

    python3 -I scripts/build-play-man.py --mh <makehuman checkout> --mpfb <mpfb2 checkout> [--out assets/play/man.bin]

Sources (neither is kept in this repository; both are plain git checkouts, only data files are read, nothing is executed):
    https://github.com/makehumancommunity/makehuman   makehuman/data/targets/macrodetails/*.target
    https://github.com/makehumancommunity/mpfb2       src/mpfb/data/3dobjs/base.obj, rigs/standard/*.game_engine.json,
                                                      mesh_metadata/basemesh_vertex_groups.json
Licence of all of it: CC0 1.0 Universal (LICENSE.md, section C, in both repositories).

What is and is not taken. The body is the mesh's average young man with some of the "muscle" target: nobody's body. The face
is the mesh's own average face, the same on every man in the game, as the lofted figures had one drawn face: a real player is
never given features, and nothing here is derived from a photograph. Hair, kit, socks and boots are made by this script.

The skeleton. The legs are the lofted body's, to the millimetre: the motion model (assets/play/motion.js) and its tests are
built on them. From the hips up the joints are where this mesh has them, which is where a man has them: the lofted body's
shoulders stood eight centimetres too high over legs six per cent too short. The script prints the joints; body.js holds the
same numbers (JOINT), and this script refuses to write a file if they have drifted apart.
"""
import argparse, json, math, os, re, struct, sys
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('--mh', required=True); ap.add_argument('--mpfb', required=True)
ap.add_argument('--out', default=os.path.join(os.path.dirname(__file__), '..', 'assets', 'play', 'man.bin'))
ap.add_argument('--muscle', type=float, default=.38)
ap.add_argument('--dump', default='')
args = ap.parse_args()
D = os.path.join(args.mpfb, 'src', 'mpfb', 'data'); TG = os.path.join(args.mh, 'makehuman', 'data', 'targets', 'macrodetails')

# ---------------------------------------------------------------------------------------------------------------- the mesh
def load_obj(path):
    v, vt, fv, ft = [], [], [], []
    for line in open(path, encoding='utf8'):
        if line.startswith('v '): v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('vt '): vt.append([float(x) for x in line.split()[1:3]])
        elif line.startswith('f '):
            p = [q.split('/') for q in line.split()[1:]]
            fv.append([int(q[0]) - 1 for q in p]); ft.append([int(q[1]) - 1 for q in p])
    return np.array(v), np.array(vt), np.array(fv), np.array(ft)

def load_target(name):
    idx, d = [], []
    for line in open(os.path.join(TG, name), encoding='utf8'):
        if line.startswith('#') or not line.strip(): continue
        p = line.split(); idx.append(int(p[0])); d.append([float(p[1]), float(p[2]), float(p[3])])
    return np.array(idx, dtype=int), np.array(d)

V, VT, FV, FT = load_obj(os.path.join(D, '3dobjs', 'base.obj'))
groups = json.load(open(os.path.join(D, 'mesh_metadata', 'basemesh_vertex_groups.json')))
NB = groups['body'][0][1] + 1                                   # the body proper is the first vertices; helpers and joint cubes follow
def add(name, w):
    i, d = load_target(name)
    if len(i): V[i] += d * w
for race in ('caucasian', 'african', 'asian'): add(race + '-male-young.target', 1 / 3)      # the mesh's own average of the three
add('universal-male-young-maxmuscle-averageweight.target', args.muscle)                      # an athlete, not a body-builder
def cube(name):
    a, b = groups[name][0]; return V[a:b + 1].mean(axis=0)

# ------------------------------------------------------------------------------------------------- this game's skeleton
BONES = 'hips spine chest neck head clavL armL foreL handL clavR armR foreR handR thighL shinL footL toeL thighR shinR footR toeR'.split()
B = {n: i for i, n in enumerate(BONES)}
ARM_A = math.radians(22); ARMDIR = np.array([math.sin(ARM_A), -math.cos(ARM_A), 0.])
UPPER, FORE, THIGH, SHIN, ANKLE, HIPX, HIPY = .30, .26, .42, .41, .09, .098, .92

hipL, hipR, kneeL = cube('joint-l-upper-leg'), cube('joint-r-upper-leg'), cube('joint-l-knee')
s = THIGH / np.linalg.norm(kneeL - hipL)                         # one scale for the whole man: his thigh is the skeleton's thigh
mid = (hipL + hipR) / 2
def S(p): return (np.asarray(p) - mid) * s + np.array([0, HIPY, 0])
V = S(V)
J = {k: cube(k) for k in ['joint-pelvis', 'joint-spine-4', 'joint-spine-3', 'joint-spine-2', 'joint-spine-1', 'joint-neck', 'joint-head', 'joint-head-2',
                             'joint-l-clavicle', 'joint-l-shoulder', 'joint-l-elbow', 'joint-l-hand', 'joint-l-upper-leg', 'joint-l-knee', 'joint-l-ankle', 'joint-l-foot-1', 'joint-l-toe-2-4',
                             'joint-r-clavicle', 'joint-r-shoulder', 'joint-r-elbow', 'joint-r-hand', 'joint-r-upper-leg', 'joint-r-knee', 'joint-r-ankle', 'joint-r-foot-1', 'joint-r-toe-2-4']}

# ---------------------------------------------------------------------------------------------------------- the weights
wj = json.load(open(os.path.join(D, 'rigs', 'standard', 'weights.game_engine.json')))['weights']
NV = len(V); MHW = {}
for name, pairs in wj.items():
    a = np.zeros(NV); p = np.array(pairs)
    if len(p): a[p[:, 0].astype(int)] = p[:, 1]
    MHW[name] = a
def side(n, sd): return n + ('_l' if sd == 'L' else '_r')
FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky']
W = np.zeros((NV, len(BONES)))
trunk = MHW['Root'] + MHW['pelvis'] + MHW['spine_01'] + MHW['spine_02'] + MHW['spine_03']
W[:, B['neck']] = MHW['neck_01']; W[:, B['head']] = MHW['head']
for sd in 'LR':
    W[:, B['clav' + sd]] = MHW[side('clavicle', sd)]; W[:, B['arm' + sd]] = MHW[side('upperarm', sd)]; W[:, B['fore' + sd]] = MHW[side('lowerarm', sd)]
    W[:, B['hand' + sd]] = MHW[side('hand', sd)] + sum(MHW[side('%s_0%d' % (f, k), sd)] for f in FINGERS for k in (1, 2, 3))
    W[:, B['thigh' + sd]] = MHW[side('thigh', sd)]; W[:, B['shin' + sd]] = MHW[side('calf', sd)]; W[:, B['foot' + sd]] = MHW[side('foot', sd)]; W[:, B['toe' + sd]] = MHW[side('ball', sd)]
# the trunk is one piece while the pose is baked; it is shared out among hips, spine and chest afterwards, by height
tot = trunk + W.sum(axis=1); tot[tot == 0] = 1; trunk = trunk / tot; W = W / tot[:, None]

# ------------------------------------------------------------------------------------- from the mesh's pose to the skeleton's
def rot_between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = float(a @ b); k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)
def segment(h0, t0, h1, t1, stretch=True):
    """the map that carries the mesh's limb (h0 to t0) onto the skeleton's (h1 to t1): turned, and stretched along its length only"""
    d0 = t0 - h0; d1 = t1 - h1; R = rot_between(d0, d1); u = d0 / np.linalg.norm(d0); k = np.linalg.norm(d1) / np.linalg.norm(d0) if stretch else 1.
    A = R @ (np.eye(3) + (k - 1) * np.outer(u, u)); return A, h1 - A @ h0
JOINT = {}                                                       # the skeleton's joints, in metres
JOINT['hips'] = np.array([0, .955, 0]); JOINT['spine'] = np.array([0, 1.09, 0]); JOINT['chest'] = np.array([0, 1.27, 0])
JOINT['neck'] = J['joint-neck'] * [0, 1, 1]; JOINT['head'] = J['joint-head'] * [0, 1, 1]
XF = {n: (np.eye(3), np.zeros(3)) for n in BONES}
for sd, sx in (('L', 1), ('R', -1)):
    l = 'l' if sd == 'L' else 'r'; ad = ARMDIR * [sx, 1, 1]
    JOINT['clav' + sd] = J['joint-%s-clavicle' % l]; sh = J['joint-%s-shoulder' % l]; JOINT['arm' + sd] = sh
    el = sh + ad * UPPER; wr = el + ad * FORE; JOINT['fore' + sd] = el; JOINT['hand' + sd] = wr
    XF['arm' + sd] = segment(sh, J['joint-%s-elbow' % l], sh, el)
    XF['fore' + sd] = segment(J['joint-%s-elbow' % l], J['joint-%s-hand' % l], el, wr)
    A, _ = segment(J['joint-%s-elbow' % l], J['joint-%s-hand' % l], el, wr, False); XF['hand' + sd] = (A, wr - A @ J['joint-%s-hand' % l])
    hp = np.array([sx * HIPX, HIPY, 0]); kn = hp - [0, THIGH, 0]; an = kn - [0, SHIN, 0]; JOINT['thigh' + sd] = hp; JOINT['shin' + sd] = kn; JOINT['foot' + sd] = an; JOINT['toe' + sd] = np.array([sx * HIPX, .032, .118])
    XF['thigh' + sd] = segment(J['joint-%s-upper-leg' % l], J['joint-%s-knee' % l], hp, kn)
    XF['shin' + sd] = segment(J['joint-%s-knee' % l], J['joint-%s-ankle' % l], kn, an)
    A, _ = segment(J['joint-%s-knee' % l], J['joint-%s-ankle' % l], kn, an, False); t = an - A @ J['joint-%s-ankle' % l]; XF['foot' + sd] = (A, t); XF['toe' + sd] = (A, t)
P = V * trunk[:, None] + sum(W[:, [B[n]]] * (V @ XF[n][0].T + XF[n][1]) for n in BONES)
P[trunk + W.sum(axis=1) == 0] = V[trunk + W.sum(axis=1) == 0]

# the trunk's share, by height: one bone below the waist, one for the small of the back, one for the ribs
def ramp(y, a, b): t = np.clip((y - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
y = P[:, 1]; up1 = ramp(y, .99, 1.15); up2 = ramp(y, 1.17, 1.35)
W[:, B['hips']] = trunk * (1 - up1); W[:, B['spine']] = trunk * up1 * (1 - up2); W[:, B['chest']] = trunk * up2

print('scale', round(float(s), 5), 'height', round(float(P[:NB, 1].max() - P[:NB, 1].min()), 4), 'lowest', round(float(P[:NB, 1].min()), 4))
print('JOINT = {')
for n in BONES: print("  %-7s [% .4f, %.4f, % .4f]," % (n + ':', *JOINT[n]))
print('}')


# ============================================================================================================ dressing him
# From here on the body is triangles. A garment is a set of whole triangles, so before anything is dressed the mesh is cut
# along every line a garment ends at (a hem, a cuff, the collar, the hair line): a hem that follows the mesh's own loops is a
# staircase wherever they run at a slant, and moving vertices onto the line instead folds the triangles beside it.
ZONE = dict(skin=0, shirt=1, trim=2, shorts=3, sock=4, boot=5, sole=6, hair=7, eye=8, glove=9, band=10, brow=11, lip=12, hand=13, arm=14, white=15)
quads = FV[(FV < NB).all(axis=1)]
T = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])
P = list(P); W = list(W)                                         # (they grow while the mesh is cut)
ARMD = {1: ARMDIR, -1: ARMDIR * [-1, 1, 1]}
Y_HEM, Y_SHORTS, Y_SOCK, Y_BOOT, SLEEVE = .945, .635, .452, .078, .165
def arm_t(p): return np.where(p[..., 0] > 0, (p - JOINT['armL']) @ ARMD[1], (p - JOINT['armR']) @ ARMD[-1])     # how far down the arm
def collar(p): return 1.449 - .30 * p[..., 2] + .10 * np.sqrt(p[..., 0] ** 2 + .0009)   # a round neck: lower in front than behind, and it climbs toward the shoulders
def wsum(w, names): return sum(w[..., B[n]] for n in names)
ARMS = ['armL', 'foreL', 'handL', 'armR', 'foreR', 'handR']; LEGS = ['thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR']
def cut(T, hfn, dom):
    """split every triangle of the domain that the surface hfn = 0 passes through, and whatever shares an edge with one"""
    Pa = np.array(P); Wa = np.array(W); h = hfn(Pa); h[np.abs(h) < 4e-4] = 0; inside = dom(Pa[T].mean(axis=1), Wa[T].mean(axis=1)); cache = {}; keep = []; res = []
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in cache: t = h[a] / (h[a] - h[b]); P.append(Pa[a] + (Pa[b] - Pa[a]) * t); W.append(Wa[a] + (Wa[b] - Wa[a]) * t); cache[k] = len(P) - 1
        return cache[k]
    for tri, ins in zip(T, inside):
        sg = np.sign(h[tri])
        if not ins or (sg >= 0).all() or (sg <= 0).all(): keep.append(tri); continue
        a, b, c = tri
        for _ in range(3):                                           # turn it until a is the vertex that is alone on its side (or on the surface)
            sa, sb, sc = np.sign(h[a]), np.sign(h[b]), np.sign(h[c])
            if sa == 0 and sb * sc < 0: m = mid(b, c); res += [(a, b, m), (a, m, c)]; break
            if sa != 0 and sb != sa and sc != sa and sb + sc != 0 or (sa != 0 and sb == -sa and sc == -sa):
                ab = b if sb == 0 else mid(a, b); ac = c if sc == 0 else mid(a, c); res += [(a, ab, ac), (ab, b, c), (ab, c, ac)]; break
            a, b, c = b, c, a
        else: keep.append(tri)
    for tri in keep:                                                 # a neighbour that was not cut itself takes the new vertex on its edge
        a, b, c = tri; e = [cache.get((min(x, y), max(x, y))) for x, y in ((a, b), (b, c), (c, a))]; n = sum(x is not None for x in e)
        if n == 0: res.append((a, b, c)); continue
        for _ in range(3):
            if e[0] is not None: break
            a, b, c = b, c, a; e = e[1:] + e[:1]
        m = e[0]
        if n == 1: res += [(a, m, c), (m, b, c)]
        elif e[1] is not None and e[2] is None: res += [(a, m, c), (m, b, e[1]), (m, e[1], c)]
        elif e[2] is not None and e[1] is None: res += [(a, m, e[2]), (m, b, c), (m, c, e[2])]
        else: res += [(a, m, e[2]), (m, b, e[1]), (m, e[1], e[2]), (e[2], e[1], c)]
    res = np.array(res); Pn = np.array(P); ok = np.linalg.norm(np.cross(Pn[res[:, 1]] - Pn[res[:, 0]], Pn[res[:, 2]] - Pn[res[:, 0]]), axis=1) > 1e-10
    return res[ok]

hvw = np.array(W)[:, B['head']]; top = float(np.array(P)[:NB][hvw[:NB] > .9, 1].max())
eL, eR = (V0 for V0 in (np.array(P)[groups[k][0][0]:groups[k][0][1] + 1] for k in ('helper-l-eye', 'helper-r-eye'))); eyeC = {1: eL.mean(axis=0), -1: eR.mean(axis=0)}; eyeY = (eyeC[1][1] + eyeC[-1][1]) / 2
hp_ = np.array(P)[:NB][hvw[:NB] > .9]; cr = hp_[hp_[:, 1] > eyeY + .03]; skull = np.array([0, top - .108, (cr[:, 2].min() + cr[:, 2].max()) / 2])     # the middle of the skull
def hairline(p):
    """above nothing where there is hair: high over the forehead, back over the temples, down behind the ears and round the nape"""
    d = p - skull; d = d / np.maximum(1e-9, np.linalg.norm(d, axis=-1))[..., None]; f = np.clip(d[..., 2], 0, 1); bk = np.clip(-d[..., 2], 0, 1); sdw = np.abs(d[..., 0])
    line = np.where(d[..., 2] > 0, .40 + .30 * f ** 1.4 - .16 * np.clip((sdw - .55) / .35, 0, 1) * (1 - f), .40 - .16 * np.clip((sdw - .55) / .35, 0, 1) - 1.05 * np.clip(bk * 1.6, 0, 1) * np.where(sdw < .8, 1, .5))
    h = d[..., 1] - line; y = p[..., 1]
    ear = np.maximum(np.maximum(np.maximum(.066 - np.abs(p[..., 0]), y - (eyeY + .016)), (eyeY - .06) - y), np.maximum(p[..., 2] - (skull[2] + .034), (skull[2] - .04) - p[..., 2]))   # (above nothing outside the box an ear is in)
    return np.minimum(np.minimum(h, (y - (eyeY - .085)) * 8), ear * 8)
mid = np.array(P)[:NB]; mid = mid[(np.abs(mid[:, 0]) < .0035) & (mid[:, 2] > skull[2] + .08) & (mid[:, 1] < eyeY) & (mid[:, 1] > eyeY - .11)]; tip = mid[np.argmax(mid[:, 2])]
mo = np.array([0, tip[1] - .0315, tip[2] - .016])                # the line between the lips, found under the nose's tip
def brow(p):
    """above nothing on a brow: an arch over each eye, thicker toward the nose"""
    r = -1e9
    for sd in (1, -1):
        e = eyeC[sd]; bx = (p[..., 0] - e[0]) * sd; arch = .0030 * (1 - np.clip(np.abs(bx - .004) / .028, 0, 1) ** 2); cy = e[1] + .0178 + arch; hw = .0034 - .0012 * np.clip(bx / .027, 0, 1)
        r = np.maximum(r, np.minimum(np.minimum(hw - np.abs(p[..., 1] - cy), np.minimum(bx + .018, .028 - bx) * .5), (p[..., 2] - e[2] + .006)))
    return r
def lips(p):
    x = p[..., 0] / .0235; y = (p[..., 1] - mo[1] + .0012) / .0100; return np.minimum(1 - (x * x + y * y), (p[..., 2] - mo[2] + .014) * 40)
HEADY = lambda c, w: (wsum(w, ['head', 'neck']) > .5) & (c[:, 1] > eyeY - .12)
T = cut(T, lambda p: p[:, 1] - Y_SOCK, lambda c, w: wsum(w, LEGS) > .5)
T = cut(T, lambda p: p[:, 1] - Y_BOOT, lambda c, w: wsum(w, LEGS) > .5)
T = cut(T, lambda p: p[:, 1] - Y_SHORTS, lambda c, w: wsum(w, ARMS) < .5)
T = cut(T, lambda p: p[:, 1] - Y_HEM, lambda c, w: wsum(w, ARMS) < .5)
T = cut(T, lambda p: SLEEVE - arm_t(p), lambda c, w: wsum(w, ARMS) > .5)
T = cut(T, lambda p: collar(p) - p[:, 1], lambda c, w: (wsum(w, ARMS) < .5) & (w[:, B['head']] < .5) & (c[:, 1] > 1.30))
T = cut(T, hairline, HEADY); T = cut(T, brow, HEADY); T = cut(T, lips, HEADY)
P = np.array(P); W = np.array(W); W = W / W.sum(axis=1)[:, None]

def vnormals(P, tris, n=None):
    N = np.zeros((len(P) if n is None else n, 3)); fn = np.cross(P[tris[:, 1]] - P[tris[:, 0]], P[tris[:, 2]] - P[tris[:, 0]])
    for i in range(3): np.add.at(N, tris[:, i], fn)
    l = np.linalg.norm(N, axis=1); l[l == 0] = 1; return N / l[:, None]
NRM = vnormals(P, T); cen = P[T].mean(axis=1); wq = W[T].mean(axis=1)
arm = np.maximum(wsum(wq, ARMS[:3]), wsum(wq, ARMS[3:])); legs = wsum(wq, LEGS); hands = wsum(wq, ['handL', 'handR']); head = wq[:, B['head']]; isArm = arm > .5; tA = arm_t(cen)
r_foot = (legs > .5) & (cen[:, 1] < Y_BOOT)
r_sock = (legs > .5) & ~r_foot & (cen[:, 1] < Y_SOCK)
r_shirt = ((isArm & (tA < SLEEVE)) | (~isArm & (cen[:, 1] > Y_HEM) & (cen[:, 1] < collar(cen)) & (head < .5))) & ~r_foot & ~r_sock
r_shorts = ~isArm & ~r_shirt & (cen[:, 1] <= Y_HEM) & (cen[:, 1] > Y_SHORTS)
r_skin = ~(r_shirt | r_shorts | r_sock | r_foot); onhead = HEADY(cen, wq)
r_hair = onhead & (hairline(cen) > 0)
zone = np.full(len(T), ZONE['skin']); zone[isArm & ~r_shirt] = ZONE['arm']; zone[hands > .5] = ZONE['hand']
zone[onhead & (brow(cen) > 0)] = ZONE['brow']; zone[onhead & (lips(cen) > 0)] = ZONE['lip']

class Out:                                                       # the mesh being written
    def __init__(s): s.P = []; s.N = []; s.W = []; s.Z = []; s.E = []; s.push = []; s.tri = []; s.key = {}
    def vert(s, p, n, w, z, edge=1., push=0, src=-1, surf=0):
        k = (src, surf, z) if src >= 0 else None
        if k is not None and k in s.key: return s.key[k]
        s.P.append(p); s.N.append(n); s.W.append(w); s.Z.append(z); s.E.append(edge); s.push.append(push); i = len(s.P) - 1
        if k is not None: s.key[k] = i
        return i
out = Out()

def smooth(Q, tris, it, lam=.5, mu=-.53, pinned=()):
    """smooth the positions of the vertices these triangles use without shrinking them (a step in, a step out); the pinned stay"""
    ids = np.unique(tris); loc = np.full(len(Q), -1); loc[ids] = np.arange(len(ids)); n = len(ids); A = [set() for _ in range(n)]
    for f in loc[tris]:
        for i in range(3): A[f[i]].add(f[(i + 1) % 3]); A[f[(i + 1) % 3]].add(f[i])
    rows = np.repeat(np.arange(n), [len(x) for x in A]); cols = np.array([j for x in A for j in x]); deg = np.array([max(1, len(x)) for x in A])
    X = Q[ids].copy(); free = ~np.isin(ids, np.array(list(pinned), dtype=int)) if len(pinned) else np.ones(n, bool)
    for k in range(it * 2):
        m = np.zeros_like(X); np.add.at(m, rows, X[cols]); m /= deg[:, None]; X[free] += (lam if k % 2 == 0 else mu) * (m[free] - X[free])
    R = Q.copy(); R[ids] = X; return R
def boundary(tris):
    """the edges that only one of these triangles has, in that triangle's own winding"""
    cnt = {}
    for f in tris:
        for i in range(3): cnt[(f[i], f[(i + 1) % 3])] = 1
    return [e for e in cnt if (e[1], e[0]) not in cnt]

def shell(mask, zid, off, calm=0, keep_min=.004, edge=None, surf=1, push=0, rim=True):
    """Lift these triangles off the body as a layer of their own (a shirt, shorts, a sock, hair). The body under them is first
    calmed, as cloth does not follow a muscle or a navel; each vertex then goes out along the calmed surface's normal by
    off(ids) and is never let back inside the skin; and the layer's open edges are closed down to the skin again, so that a
    sleeve or a hem has a thickness and nothing can be seen under it. edge(ids) is how far a vertex is from the garment's
    trimmed edge, in metres (the shader draws the collar, the cuffs and the bands from it)."""
    tris = T[mask]; ids = np.unique(tris); edges = boundary(tris)
    base = smooth(P, tris, calm, pinned={v for e in edges for v in e}) if calm else P; bn = vnormals(base, tris, len(P)) if calm else NRM   # (a hem stays where it was cut)
    Q = P.copy(); Q[ids] = base[ids] + bn[ids] * off(ids)[:, None]
    d = ((Q[ids] - P[ids]) * NRM[ids]).sum(axis=1); low = d < keep_min; Q[ids[low]] += NRM[ids[low]] * (keep_min - d[low])[:, None]
    N2 = vnormals(Q, tris, len(P)); E = np.ones(len(P)); E[ids] = 1. if edge is None else edge(ids)
    for f in tris: out.tri.append(tuple(out.vert(Q[v], N2[v], W[v], zid, E[v], push, int(v), surf) for v in f))
    if rim:
        for a, b in edges:                                       # the edge's own triangle is on its left; the wall faces away from it
            fn = np.cross(Q[b] - Q[a], P[a] - Q[a]); l = np.linalg.norm(fn); fn = fn / l if l else NRM[a]
            va, vb = out.vert(Q[a], fn, W[a], zid, E[a], push), out.vert(Q[b], fn, W[b], zid, E[b], push); wa, wb = out.vert(P[a], fn, W[a], zid, E[a]), out.vert(P[b], fn, W[b], zid, E[b])
            out.tri += [(vb, va, wa), (vb, wa, wb)]
    return Q

yv = P[:, 1]; tAv = arm_t(P); armv = np.maximum(wsum(W, ARMS[:3]), wsum(W, ARMS[3:]))
def ramp01(x, a, b): return np.clip((x - a) / (b - a), 0, 1)
# a shirt: close on the chest, looser toward its hem and at the cuffs; its trimmed edges are the collar and the cuffs
shirt_off = lambda i: .011 + .018 * ramp01(1.16 - yv[i], 0, .2) * (armv[i] < .5) + .012 * ramp01(tAv[i], .04, SLEEVE) * (armv[i] >= .5)
shirt_edge = lambda i: np.where(armv[i] >= .5, SLEEVE - tAv[i], np.minimum(collar(P[i]) - yv[i], np.where(np.abs(P[i, 0]) > .15, SLEEVE - tAv[i], 1.)))
shell(r_shirt, ZONE['shirt'], shirt_off, calm=5, keep_min=.006, edge=shirt_edge, surf=1)
# shorts: they hang from the waist and stand away from the thigh at the hem, where they are trimmed
shorts_off = lambda i: .012 + .034 * ramp01(Y_HEM - yv[i], .02, .27) * (.35 + .65 * ramp01(np.abs(P[i, 0]), .035, .11))   # (less on the inside of a thigh: the two legs of a pair of shorts do not pass through each other)
shell(r_shorts, ZONE['shorts'], shorts_off, calm=14, keep_min=.008, edge=lambda i: yv[i] - Y_SHORTS, surf=2)
# socks, to under the knee, with a band at the top
shell(r_sock, ZONE['sock'], lambda i: np.full(len(i), .0035), edge=lambda i: Y_SOCK - yv[i], surf=3)
# hair: a layer of its own over the scalp, which body.js pushes out by the cut each man has (push = 1)
shell(r_hair, ZONE['hair'], lambda i: np.full(len(i), .0035), surf=4, push=1)
print('skull', skull.round(4), 'eyes', eyeC[1].round(4), 'mouth', mo.round(4), 'top', round(top, 4))
# the eyes: the mesh's own eyeballs. What looks forward is the iris.
for sd in (1, -1):
    a, b = groups['helper-l-eye' if sd > 0 else 'helper-r-eye'][0]; eq = FV[((FV >= a) & (FV <= b)).all(axis=1)]; et = np.concatenate([eq[:, [0, 1, 2]], eq[:, [0, 2, 3]]]); en = vnormals(P, et)
    wh = np.zeros(len(BONES)); wh[B['head']] = 1
    for f in et:
        c = P[f].mean(axis=0) - eyeC[sd]; c /= np.linalg.norm(c); z = ZONE['eye'] if c[2] > .86 else ZONE['white']
        out.tri.append(tuple(out.vert(P[v], en[v], wh, z, 1., 0, int(v), 5) for v in f))
# what is left of the skin
for f, z in zip(T[r_skin], zone[r_skin]): out.tri.append(tuple(out.vert(P[v], NRM[v], W[v], int(z), 1., 0, int(v), 0) for v in f))

# ---- boots: the mesh has bare feet, and a boot is not a foot with a colour on it. Lofted sections from the heel to the toe,
# flat underneath, high enough at the ankle for the sock to end inside.
def boot(sx):
    ax = sx * HIPX; NBs = 14; secs = [(-.090, .020, .062), (-.076, .034, .104), (-.050, .0415, .118), (-.015, .044, .120), (.022, .0455, .108), (.058, .047, .082), (.095, .0495, .062), (.132, .049, .049), (.165, .044, .041), (.190, .034, .033)]
    def w_of(z):
        w = np.zeros(len(BONES)); t = min(1, max(0, (z - .07) / .05)); w[B['footL' if sx > 0 else 'footR']] = 1 - t; w[B['toeL' if sx > 0 else 'toeR']] = t; return w
    rings = []
    for z, wd, h in secs:
        ring = []
        for k in range(NBs):
            a = k / NBs * 2 * math.pi; c, sn = math.cos(a), math.sin(a); se = math.copysign(abs(c) ** .78, c)
            yy = h * (.40 + .60 * sn) if sn >= 0 else h * .40 * (1 - (-sn) ** .5)
            flare = 1 + .05 * (sn < -.2)                              # the sole is a little wider than the upper
            p = np.array([ax + wd * se * flare, .003 + yy, z - .004]); nrm = np.array([se, sn if sn > 0 else sn * 2.2, 0.]); nrm /= np.linalg.norm(nrm)
            ring.append(out.vert(p, nrm, w_of(z), ZONE['sole'] if sn < -.45 else ZONE['boot'], 1.))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(NBs): a, b, c, d = r0[k], r0[(k + 1) % NBs], r1[(k + 1) % NBs], r1[k]; out.tri += [(a, d, c), (a, c, b)]
    hc = out.vert(np.array([ax, .034, -.098]), np.array([0, 0, -1.]), w_of(-.1), ZONE['boot'], 1.); tc = out.vert(np.array([ax, .017, .204]), np.array([0, .2, 1.]), w_of(.2), ZONE['boot'], 1.)
    for k in range(NBs): out.tri.append((hc, rings[0][k], rings[0][(k + 1) % NBs])); out.tri.append((tc, rings[-1][(k + 1) % NBs], rings[-1][k]))
boot(1); boot(-1)

OP = np.array(out.P); OT = np.array(out.tri); OZ = np.array(out.Z); ON = np.array(out.N); OW = np.array(out.W); OE = np.array(out.E); OPU = np.array(out.push)
print('vertices', len(OP), 'triangles', len(OT))

# ---- the shade a body keeps on itself: under the chin, in the eye sockets, between the fingers, under a hem. Measured once,
# here, on a grid of small cubes (which of them the surface passes through), by looking out from every vertex in sixty-four
# directions for a hand's breadth. An arm is measured by itself: it does not stay beside the body it would darken.
VOX = .007; lo = OP.min(axis=0) - .02; dims = np.ceil((OP.max(axis=0) + .02 - lo) / VOX).astype(int) + 1
grp = np.zeros(len(OP), int); aw = OW[:, [B[n] for n in ARMS[:3]]].sum(axis=1); bw = OW[:, [B[n] for n in ARMS[3:]]].sum(axis=1); grp[aw > .5] = 1; grp[bw > .5] = 2
def voxels(tris):
    g = np.zeros(dims, bool); a, b, c = OP[tris[:, 0]], OP[tris[:, 1]], OP[tris[:, 2]]
    n = np.ceil(np.maximum(np.linalg.norm(b - a, axis=1), np.maximum(np.linalg.norm(c - a, axis=1), np.linalg.norm(c - b, axis=1))) / (VOX * .5)).astype(int) + 1
    for k in np.unique(n):
        m = n == k; u, v = np.meshgrid(np.arange(k + 1) / k, np.arange(k + 1) / k); ok = (u + v) <= 1.0001; u, v = u[ok], v[ok]
        pts = a[m][:, None] * (1 - u - v)[None, :, None] + b[m][:, None] * u[None, :, None] + c[m][:, None] * v[None, :, None]
        ijk = ((pts.reshape(-1, 3) - lo) / VOX).astype(int); g[ijk[:, 0], ijk[:, 1], ijk[:, 2]] = True
    return g
tg = grp[OT].max(axis=1)
grids = [voxels(OT[tg == 0]), voxels(OT[tg == 1]), voxels(OT[tg == 2])]
rs = np.random.RandomState(7); dirs = rs.normal(size=(64, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]
occ = np.zeros(len(OP)); wsum_ = np.zeros(len(OP)); STEPS = 20
for g in (0, 1, 2):
    sel = np.where(grp == g)[0]; G = grids[g]; p0 = OP[sel] + ON[sel] * VOX * 1.6
    for d in dirs:
        cs = ON[sel] @ d; use = cs > .12; q = p0[use]; hit = np.zeros(len(q))
        for st in range(1, STEPS + 1):
            ijk = ((q + d * (st * VOX) - lo) / VOX).astype(int); ok = ((ijk >= 0) & (ijk < dims)).all(axis=1); h = np.zeros(len(q), bool); h[ok] = G[ijk[ok, 0], ijk[ok, 1], ijk[ok, 2]]
            hit = np.maximum(hit, h * (1 - (st - 1) / STEPS))
        occ[sel[use]] += hit * cs[use]; wsum_[sel[use]] += cs[use]
AO = 1 - occ / np.maximum(wsum_, 1e-6)
AO = np.clip(.18 + .82 * np.clip((AO - .25) / .68, 0, 1), 0, 1)
print('shade: mean %.3f, darkest %.3f, under .6: %d' % (AO.mean(), AO.min(), (AO < .6).sum()))

# ---- the file
want = {}
try:
    src = open(os.path.join(os.path.dirname(__file__), '..', 'assets', 'play', 'body.js'), encoding='utf8').read()
    m = re.search(r'const MAN_JOINT=(\{.*?\});', src, re.S)
    if m: want = json.loads(re.sub(r'(\w+):', r'"\1":', m.group(1)))
except Exception as e: print('body.js not read:', e)
for n in BONES:
    if n in want and np.abs(np.array(want[n]) - JOINT[n]).max() > 2e-4: sys.exit('the skeleton in body.js (MAN_JOINT.%s) is not the one this mesh was fitted to: %s against %s' % (n, want[n], JOINT[n].round(4).tolist()))
if not want: print('MAN_JOINT was not found in body.js: paste the joints printed above into it')
order = np.argsort(-OW, axis=1)[:, :4]; w4 = np.take_along_axis(OW, order, axis=1); w4 = w4 / w4.sum(axis=1)[:, None]; q = np.floor(w4 * 255 + .5).astype(int); q[:, 0] += 255 - q.sum(axis=1)
pos = np.round(OP / 1e-4).astype('<i2'); nrm = np.round(ON * 127).astype('i1')
info = np.stack([OZ, np.clip(np.round(OE / 5e-4), 0, 255), np.round(AO * 255), OPU], axis=1).astype('u1')
bufs = [('position', pos.tobytes()), ('normal', nrm.tobytes()), ('skinIndex', order.astype('u1').tobytes()), ('skinWeight', q.astype('u1').tobytes()), ('info', info.tobytes()), ('index', OT.astype('<u2').tobytes())]
assert len(OP) < 65536
head_ = dict(v=1, vertices=len(OP), triangles=len(OT), unit=1e-4, edgeUnit=5e-4, bones=BONES, joint={n: [round(float(x), 4) for x in JOINT[n]] for n in BONES}, zones=ZONE,
             skull=[round(float(x), 4) for x in skull], top=round(top, 4), eyes=[round(float(x), 4) for x in eyeC[1]], hem=dict(waist=Y_HEM, shorts=Y_SHORTS, sock=Y_SOCK, sleeve=SLEEVE),
             source='MakeHuman hm08 base mesh, targets, game_engine rig and weights (CC0 1.0), shaped, fitted and dressed by scripts/build-play-man.py', buffers={})
off = 0
for name, b in bufs: head_['buffers'][name] = [off, len(b)]; off += len(b) + (-len(b)) % 4
js = json.dumps(head_, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
with open(args.out, 'wb') as f:
    f.write(b'GMAN' + struct.pack('<II', 1, len(js)) + js)
    for name, b in bufs: f.write(b + b'\0' * ((-len(b)) % 4))
print('wrote', os.path.normpath(args.out), os.path.getsize(args.out), 'bytes')
if args.dump:
    np.savez(args.dump, P=OP, T=OT, Z=OZ, N=ON, E=OE)
    print('dumped', args.dump)
