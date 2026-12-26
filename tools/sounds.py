"""Renders every sound of the game into src/snd (needs numpy, scipy and ffmpeg): python3 tools/sounds.py [preview folder]
All sounds are made from scratch: struck objects as decaying resonances, whistles as beating tones with a rattling pea,
the crowd as hundreds of single voices through vowel filters, the music from its own notes. No samples, no licences."""
import numpy as np, subprocess, json, sys, os
from scipy.io import wavfile
SR = 48000; R = np.random.default_rng(7); OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'snd'); PRE = sys.argv[1] if len(sys.argv) > 1 else None
T = lambda d: np.arange(int(d * SR)) / SR
db = lambda x: 10 ** (x / 20)

# ---------- tools: filters are done on the whole spectrum, so a loop can be filtered without a seam ----------
def filt(x, curve, pad=0.0):
    n = x.shape[-1]; m = n + int(pad * SR); X = np.fft.rfft(x, m); return np.fft.irfft(X * curve(np.fft.rfftfreq(m, 1 / SR)), m)[..., :n]
band = lambda lo, hi, s=2: lambda f: 1 / np.sqrt(1 + (lo / np.maximum(f, 1)) ** (2 * s)) / np.sqrt(1 + (f / hi) ** (2 * s))
def room(x, sec, wet, lo=250, hi=3800, pre=.02, loop=False, seed=3):
    r = np.random.default_rng(seed); n = int(sec * SR); t = np.arange(n) / SR; ir = r.standard_normal((2, n)) * np.exp(-t * 6.9 / sec); ir = np.concatenate([np.zeros((2, int(pre * SR))), ir], 1); ir = filt(ir, band(lo, hi)); ir /= np.sqrt((ir ** 2).sum(1, keepdims=True))
    x = np.atleast_2d(x); x = np.repeat(x, 2, 0) if x.shape[0] == 1 else x; m = x.shape[1] if loop else x.shape[1] + ir.shape[1]
    if loop: ir2 = np.zeros((2, m)); k = min(m, ir.shape[1]); ir2[:, :k] = ir[:, :k]; ir = ir2
    w = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m); y = np.zeros((2, m)); y[:, :x.shape[1]] = x; return y + w * wet
def fade(x, a=.002, b=.02):
    x = np.array(x); i, j = int(a * SR), int(b * SR); x[..., :i] *= np.linspace(0, 1, i); x[..., -j:] *= np.linspace(1, 0, j) ** 2; return x
def add(y, x, at, loop=False):
    i = int(at * SR); n = x.shape[-1]
    if loop: idx = (i + np.arange(n)) % y.shape[-1]; y[..., idx] += x
    else: n = min(n, y.shape[-1] - i); y[..., i:i + n] += x[..., :n]
peak = lambda x, p: x / np.abs(x).max() * db(p)
def rms(x, p, lim=-1.5):                              # to a loudness, with soft peaks
    x = x / np.sqrt((x ** 2).mean()) * db(p); L = db(lim); return np.tanh(x / L) * L
noise = lambda n: R.standard_normal(n)

# ---------- ball and body ----------
def struck(d, modes, slap=(0, 900, 2500, .006), thump=(0, 170, 70, .04)):       # modes: frequency, level, decay in seconds
    t = T(d); y = np.zeros_like(t)
    for f, a, k in modes: y += a * np.sin(2 * np.pi * f * (1 + .12 * np.exp(-t / .008)) * t + R.uniform(0, .6)) * np.exp(-t / k)
    s, lo, hi, k = slap; y += s * filt(noise(len(t)), band(lo, hi), .1) * 3 * np.exp(-t / k)
    a, f0, f1, k = thump; y += a * np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t / .018)) / SR) * np.exp(-t / k)
    return fade(y, .0007, .03)
v = lambda x, k=.06: x * (1 + R.uniform(-k, k))
fx = {}
for i in range(3):
    fx[f'pass{i}'] = peak(struck(.22, [(v(265), .7, .03), (v(455), .5, .02), (v(760), .28, .012)], (.35, 700, 2600, .006), (.8, 190, 85, .04)), -5)
    fx[f'shot{i}'] = peak(struck(.34, [(v(225), .8, .045), (v(390), .6, .032), (v(690), .4, .018), (v(1180), .2, .01)], (1.0, 800, 4800, .011), (1.3, 230, 62, .075)), -1.5)
    fx[f'touch{i}'] = peak(struck(.13, [(v(300), .6, .018), (v(520), .35, .012)], (.25, 500, 1900, .006), (.4, 170, 100, .02)), -8)
    fx[f'bounce{i}'] = peak(struck(.2, [(v(205), .8, .03), (v(345), .45, .02), (v(600), .16, .012)], (.3, 300, 1300, .014), (.7, 160, 80, .035)), -5)
for i in range(2):
    fx[f'long{i}'] = peak(struck(.32, [(v(205), .8, .05), (v(350), .6, .035), (v(610), .35, .02)], (.65, 600, 3200, .012), (1.2, 200, 60, .07)), -2.5)
    fx[f'head{i}'] = peak(struck(.18, [(v(345), .8, .022), (v(610), .5, .014), (v(900), .2, .009)], (.25, 500, 1700, .006), (.5, 210, 120, .025)), -4)
    fx[f'wall{i}'] = peak(struck(.5, [(v(118), .9, .1), (v(196), .8, .09), (v(287), .7, .075), (v(431), .5, .055), (v(668), .35, .035), (v(1040), .18, .02)], (.5, 400, 2600, .02), (.8, 150, 70, .06)), -3)
    t = T(1.3); y = struck(1.3, [(v(438, .02) * m, a, k) for m, a, k in [(1, .8, .3), (2.756, .9, .34), (5.404, .55, .22), (8.93, .28, .12), (1.013, .5, .26), (2.79, .5, .3)]], (.6, 1500, 6000, .004), (.8, 210, 90, .05)); fx[f'post{i}'] = peak(room(y, .9, .18), -3)
    fx[f'glove{i}'] = peak(struck(.24, [(v(240), .5, .025), (v(410), .4, .018)], (1.1, 450, 2300, .016), (.6, 160, 80, .035)), -3)
    d = .55; t = T(d); g = np.convolve((R.random(len(t)) < .012) * R.random(len(t)), np.exp(-T(.004) / .0011), 'same'); fx[f'slide{i}'] = peak(fade(filt(noise(len(t)) * (.35 + g * 1.5), band(500, 3400), .1) * np.minimum(1, t / .05) * np.exp(-np.maximum(0, t - .12) / .13), .004, .08), -7)
    y = struck(.4, [(v(170), .8, .04), (v(290), .5, .03)], (.7, 400, 2200, .025), (.9, 150, 65, .05)); fx[f'tackle{i}'] = peak(y + .5 * np.pad(fx[f'slide{i}'], (0, 0))[:len(y)] , -4)
    d = .7; t = T(d); y = filt(noise(len(t)), band(1700, 7500), .1) * (np.minimum(1, t / .018) * np.exp(-t / .13) + .35 * np.exp(-((t - .24) / .06) ** 2)); tick = np.zeros_like(t); tick[(R.random(len(t)) < .0025) & (t < .4)] = 1; y += filt(np.convolve(tick, np.exp(-T(.003) / .0006), 'same'), band(1500, 8000), .1) * 2.5 * np.exp(-t / .16); fx[f'net{i}'] = peak(fade(y, .002, .1), -5)
t = T(.05); fx['tap'] = peak(fade(np.sin(2 * np.pi * 880 * t) * np.exp(-t / .007) + .5 * np.sin(2 * np.pi * 1510 * t) * np.exp(-t / .004), .0006, .01), -14)
def bells(notes, step, d=.5):
    y = np.zeros(int((len(notes) * step + d) * SR))
    for i, m in enumerate(notes): t = T(d); f = 440 * 2 ** ((m - 69) / 12); add(y, (np.sin(2 * np.pi * f * t) + .35 * np.sin(4 * np.pi * f * t) * np.exp(-t / .08) + .2 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t / .03)) * np.exp(-t / .16) * np.minimum(1, t / .002), i * step)
    return fade(y)
fx['ok'] = peak(room(bells([77, 84], .08), .5, .15), -9); fx['win'] = peak(room(bells([72, 77, 81, 84, 89], .12, .9), .9, .25), -6)

# ---------- referee's whistle: two close tones beat, the pea makes it rattle, breath underneath ----------
def whistle(d, hard=1.0, end=.05):
    t = T(d + .03); n = len(t); env = np.minimum(1, t / .012) * np.clip((d + .02 - t) / end, 0, 1) ** .7; jit = np.cumsum(filt(noise(n), band(1, 9), .2)); jit = jit / (np.abs(jit).max() + 1e-9)
    ph = 2 * np.pi * np.cumsum(37 + 5 * jit) / SR; pea = .5 + .5 * np.sin(ph); pea = pea ** 1.5; bend = 1 - .1 * np.exp(-t / .012) - .035 * np.clip((t - d + .05) / .05, 0, 1)
    f = 2920 * (1 + .01 * hard) * bend * (1 + .016 * (pea - .5) + .004 * jit); p = 2 * np.pi * np.cumsum(f) / SR; p2 = 2 * np.pi * np.cumsum(f * 1.0615) / SR
    y = np.sin(p + .35 * np.sin(p)) + .62 * np.sin(p2) + .16 * np.sin(2 * p) + .07 * np.sin(3 * p); y *= .38 + .62 * pea; y += .16 * filt(noise(n), band(2300, 6500), .1) * (.6 + .4 * pea)
    return peak(room(fade(y * env, .003, .02), 1.1, .2 * hard, 900, 5000, .055, seed=11), -3)
fx['wshort'] = whistle(.16, .9); fx['wmid'] = whistle(.38); fx['wsharp'] = whistle(.3, 1.15, .03); fx['wlong'] = whistle(.95, 1.1, .09)

# ---------- crowd ----------
VOW = {'a': [(760, 1, 110), (1180, .62, 140), (2550, .2, 230), (3500, .1, 320)], 'o': [(480, 1, 90), (840, .6, 110), (2500, .07, 220), (3400, .04, 320)], 'u': [(330, 1, 70), (740, .28, 100), (2300, .03, 200)], 'e': [(560, 1, 100), (1780, .42, 160), (2520, .22, 230), (3500, .1, 320)], 'y': [(420, 1, 80), (2050, .35, 180), (2800, .25, 250)]}
def vowel(k, size=1.0, shout=0.0):
    def c(f):
        y = 0
        for fr, a, bw in VOW[k]: fr = fr * size * (1 + .1 * shout); bw = bw * 1.25; y = y + a * (1 + shout * (fr > 1000)) / (1 + ((f - fr) / bw) ** 2)
        return y * band(130, 6000 + 2500 * shout, 1)(f)
    return c
class Choir:                                          # voices are gathered by vowel and throat size, so each group needs only one filter
    def __init__(s, d, loop): s.n = int(d * SR); s.loop = loop; s.g = {}
    def sing(s, at, f0, env, vow, size, shout=0, pan=None, breath=.12):
        n = len(f0); ph = np.cumsum(f0) / SR + R.random(); saw = 2 * (ph % 1) - 1; x = (saw + breath * noise(n) * 1.5) * env; q = int(np.clip(round((size - .85) / .12), 0, 4)); k = (vow, q, shout); y = s.g.setdefault(k, np.zeros((2, s.n)))
        p = R.uniform(.08, .92) if pan is None else pan; i = int(at * SR); idx = i + np.arange(n)
        if s.loop: idx %= s.n
        else: m = (idx >= 0) & (idx < s.n); idx, x = idx[m], x[m]
        y[0, idx] += x * np.cos(p * np.pi / 2); y[1, idx] += x * np.sin(p * np.pi / 2)
    def mix(s): return sum(filt(y, vowel(k, .85 + .12 * q, sh), 0 if s.loop else .1) for (k, q, sh), y in s.g.items())
def person():                                         # pitch and throat
    if R.random() < .7: return R.uniform(105, 165), R.uniform(.88, 1.02)
    return R.uniform(190, 260), R.uniform(1.08, 1.28)
def hump(n, a=.2, b=.35): t = np.linspace(0, 1, n); return np.clip(t / a, 0, 1) ** .8 * np.clip((1 - t) / b, 0, 1) ** 1.2
def rough(n, k): w = filt(noise(n), band(18, 75), .05); return 1 + k * w / (w.std() + 1e-9)
def shout(c, at, d, f, size, vow, lift=.15, drop=.2, lev=1.0, sh=1, harsh=.18):
    n = int(d * SR); t = np.linspace(0, 1, n); f0 = f * (1 - lift + lift * np.clip(t / .18, 0, 1) - drop * np.clip((t - .6) / .4, 0, 1) ** 1.5) * (1 + .012 * np.sin(2 * np.pi * R.uniform(4.5, 6.5) * t * d + R.random() * 6)); f0 = f0 * (1 + .012 * (rough(n, harsh) - 1) / max(harsh, .01)); c.sing(at, f0, hump(n, min(.3, .06 / d + .05), .4) * np.clip(rough(n, harsh), .3, 2) * lev, vow, size, sh)
def claps(d, people, rate, loop=False, spread=None, lev=None, beats=None):
    y = np.zeros((2, int(d * SR)))
    kinds = [filt(noise(int(.03 * SR)) * np.exp(-T(.03) / R.uniform(.003, .007)), band(R.uniform(600, 1100), R.uniform(1700, 3300)), .05) for _ in range(40)]
    for _ in range(people):
        k = kinds[R.integers(40)]; p = R.uniform(.05, .95); a = R.uniform(.3, 1); at = beats + R.normal(0, .016, len(beats)) if beats is not None else np.cumsum(R.normal(1, .07, int(d * 7)) / (rate * R.uniform(.8, 1.25))) + R.random() * .4 - .25
        for q in at:
            if loop: q %= d
            if 0 <= q < d - .04: e = a * (lev(q) if lev else 1) * R.uniform(.7, 1.1); add(y, np.stack([k * np.cos(p * np.pi / 2), k * np.sin(p * np.pi / 2)]) * e, q)
    return y
def fans(d, count, loop, lo=0, hi=None, jeer=False):     # people whistling with their fingers
    y = np.zeros((2, int(d * SR)))
    for _ in range(count):
        L = R.uniform(.35, .9); t = T(L); u = t / L; f = R.uniform(1900, 2900) * (1 + (.22 * np.sin(np.pi * u) if not jeer else .12 * np.sin(2 * np.pi * u * R.uniform(1, 2)) )); s = np.sin(2 * np.pi * np.cumsum(f) / SR) * hump(len(t), .1, .2) * R.uniform(.3, 1); p = R.random(); add(y, np.stack([s * (1 - p), s * p]), R.uniform(lo, (hi or d - L) - 0), loop)
    return y
crowd = {}; air = lambda f: 1 + 1.5 / (1 + (1300 / np.maximum(f, 1)) ** 4)      # presence, or the crowd sounds as if behind a wall
stands = lambda x, loop, wet=.55, sec=1.7: room(filt(x, lambda f: band(150, 6500, 1)(f) * air(f), 0 if loop else .1), sec, wet, 200, 3400, .03, loop, 5)

d = 12.0; c = Choir(d, True)                          # murmur: everyone talks, now and then somebody shouts
for _ in range(230):
    f, z = person(); at = R.random() * d; far = R.uniform(.25, 1)
    for _ in range(14):
        L = R.uniform(.09, .3); n = int(L * SR); t = np.linspace(0, 1, n); c.sing(at % d, f * R.uniform(.9, 1.3) * (1 + .15 * (.5 - t)), hump(n, .25, .4) * far * .5, R.choice(list('aaoeeuy')), z, 0); at += L * R.uniform(1.05, 1.7) + (R.random() < .2) * R.uniform(.3, 1.6)
for _ in range(34): f, z = person(); shout(c, R.random() * d, R.uniform(.35, .9), f * R.uniform(1.7, 2.3), z, R.choice(list('aeo')), lev=R.uniform(.5, 1.3))
b = noise((2, int(d * SR))); base = c.mix(); base += filt(b, band(240, 1500, 1)) * base.std() / 1.1 * .5; crowd['murmur'] = rms(stands(base + fans(d, 5, True) * base.std() * .5 + claps(d, 10, 2.5, True) * base.std() * .25, True), -23)

d = 10.0; c = Choir(d, True)                          # roar: everyone on their feet
for _ in range(620): f, z = person(); shout(c, R.random() * d, R.uniform(.7, 2.4), f * R.uniform(1.75, 2.9), z, R.choice(list('aaaeo')), lev=R.uniform(.4, 1), harsh=.25)
base = c.mix(); base += filt(noise((2, int(d * SR))), band(500, 2600, 1)) * base.std() * .55; crowd['roar'] = rms(stands(base + fans(d, 16, True) * base.std() * .55 + claps(d, 60, 4, True) * base.std() * .35, True), -20)

def crowdshot(d, people, make, extra=None, wet=.5, level=-17, air=.4):
    c = Choir(d, False); [make(c) for _ in range(people)]; base = c.mix(); base += filt(noise((2, int(d * SR))), band(450, 2500, 1), .1) * air * np.abs(filt(np.abs(base).mean(0), band(.01, 5), .5)) * 1.6
    if extra is not None: base = base + extra(base.std())
    y = stands(base, False, wet); m = int((d + .9) * SR); return rms(fade(y[:, :m], .004, .9), level)
def goal(c):
    f, z = person(); at = abs(R.normal(0, .13)) + .02; f *= R.uniform(1.9, 3.0)
    while at < 5.2: L = R.uniform(.8, 2.6); shout(c, at, L, f * R.uniform(.92, 1.06), z, R.choice(list('aaaoe')), .3, .15, R.uniform(.5, 1) * np.clip(1.25 - at / 6.5, .2, 1), harsh=.28); at += L * R.uniform(.9, 1.3)
crowd['goal'] = crowdshot(6.2, 250, goal, lambda s: fans(6.2, 24, False, .3) * s * .5 + claps(6.2, 90, 4.6, lev=lambda q: min(1, q / 1.6) * min(1, (6.4 - q) / 2)) * s * .5, level=-15)
def ooh(c): f, z = person(); n = int((L := R.uniform(.9, 1.7)) * SR); t = np.linspace(0, 1, n); f *= R.uniform(1.5, 2.1); at = abs(R.normal(0, .06)); g = f * (1 + .1 * np.clip(t / .15, 0, 1) - .42 * np.clip((t - .15) / .85, 0, 1)); e = hump(n, .07, .75); m = np.clip((t - .25) / .4, 0, 1); c.sing(at, g, e * (1 - m), 'o', z, .5); c.sing(at, g, e * m, 'u', z, .5)
crowd['ooh'] = crowdshot(1.9, 230, ooh, level=-16)
def gasp(c): f, z = person(); f *= R.uniform(1.7, 2.4); shout(c, abs(R.normal(0, .07)), R.uniform(.35, .7), f, z, 'o' if R.random() < .5 else 'a', .3, .05, sh=.5)
crowd['gasp'] = crowdshot(.9, 170, gasp, level=-18)
def aww(c): f, z = person(); n = int((L := R.uniform(1.2, 2.3)) * SR); t = np.linspace(0, 1, n); f *= R.uniform(1.15, 1.6); at = .12 + abs(R.normal(0, .12)); g = f * (1.05 - .38 * t ** .8); e = hump(n, .1, .7); m = np.clip((t - .15) / .5, 0, 1); c.sing(at, g, e * (1 - m), 'a', z, 0); c.sing(at, g, e * m, 'o', z, 0)
crowd['aww'] = crowdshot(2.6, 200, aww, level=-17)
def away(c): f, z = person(); at = .1 + abs(R.normal(0, .12)); [shout(c, at + i * R.uniform(.9, 1.3), R.uniform(.8, 1.8), f * R.uniform(1.9, 2.8), z, R.choice(list('ae')), lev=1 - i * .28) for i in range(3)]
crowd['away'] = crowdshot(3.4, 34, away, lambda s: claps(3.4, 14, 4.5) * s * .5, wet=1.0, level=-22)      # the few who travelled with the rivals
def boo(c): f, z = person(); L = R.uniform(1.0, 2.2); n = int(L * SR); t = np.linspace(0, 1, n); c.sing(R.uniform(0, .7), f * R.uniform(1.05, 1.5) * (1 + .06 * np.clip(t / .2, 0, 1) - .16 * t), hump(n, .15, .4) * rough(n, .1), 'u' if R.random() < .75 else 'o', z, .5)
crowd['boo'] = crowdshot(2.9, 200, boo, lambda s: fans(2.9, 20, False, .1, jeer=True) * s * .3, level=-18)
def yeah(c): f, z = person(); shout(c, R.uniform(0, 1.2), R.uniform(.4, 1.0), f * R.uniform(1.8, 2.6), z, R.choice(list('aee')), lev=R.uniform(.4, 1))
crowd['clap'] = crowdshot(3.2, 40, yeah, lambda s: claps(3.2, 150, 4.6, lev=lambda q: min(1, q / .25) * min(1, (3.4 - q) / 1.8)) * s * 2.2 + fans(3.2, 6, False) * s * .5, level=-19, air=.1)

# chants: invented tunes for many voices, with claps and a drum. note = semitones from the root, None = rest; beats
def drum(): t = T(.4); return (np.sin(2 * np.pi * np.cumsum(78 + 60 * np.exp(-t / .02)) / SR) * np.exp(-t / .11) + .5 * np.sin(2 * np.pi * 175 * t) * np.exp(-t / .06) + .3 * filt(noise(len(t)), band(200, 1200), .1) * np.exp(-t / .02))
def chant(bpm, tune, root, clapat, drumat, beats, vows='oooa', people=120, level=-18):
    B = 60 / bpm; d = beats * B; c = Choir(d + .3, False)
    for _ in range(people):
        low = R.random() < .72; z = R.uniform(.88, 1.02) if low else R.uniform(1.08, 1.25); late = R.normal(0, .028); off = R.normal(0, .28); lev = R.uniform(.5, 1); at = 0
        for i, (m, L) in enumerate(tune):
            if m is not None:
                f = 440 * 2 ** ((root + m + (0 if low else 12) + off - 69) / 12); n = int(L * B * .96 * SR); t = np.linspace(0, 1, n); g = f * (1 - .05 * np.exp(-t * L * B / .05) - .015 * t) * (1 + .006 * np.sin(2 * np.pi * 5.3 * t * L * B + late * 90)); c.sing(max(0, at + late + R.normal(0, .012)), g, hump(n, min(.4, .05 / (L * B)), .16) * lev, vows[i % len(vows)], z, .5)
            at += L * B
    base = c.mix() if any(m is not None for m, _ in tune) else np.zeros((2, int((d + .3) * SR))); s = base.std() or .1
    if clapat: base = base + claps(d + .3, 110, 1, beats=np.array(clapat) * B + .03) * s * 1.5
    for q in drumat: add(base, np.repeat(drum()[None], 2, 0) * s * 3.2, q * B)
    y = stands(base, False, .5); m = int((d + 1.4) * SR); return rms(fade(y[:, :m], .01, 1.2), level)
q4 = [i * 4 for i in range(4)]
crowd['chant0'] = chant(104, [(0, 1), (0, .5), (4, 1.5), (2, 1), (0, 1), (2, 1), (4, 2), (0, 1), (0, .5), (4, 1.5), (5, 1), (4, 1), (2, 1), (0, 2)], 50, [1, 3, 5, 7, 9, 11, 13, 15], [0, 2, 4, 6, 8, 10, 12, 14], 16)
crowd['chant1'] = chant(118, [(7, 1.5), (5, .5), (4, 2), (7, 1.5), (5, .5), (4, 2), (0, 1), (2, 1), (4, 1), (5, 1), (4, 1), (2, 1), (0, 2)], 47, [2, 3, 6, 7, 14, 14.5, 15], [0, 4, 8, 9, 10, 11, 12], 16, 'aooa')
crowd['chant2'] = chant(96, [(0, 2), (5, 2), (4, 1), (2, 1), (0, 2), (0, 2), (7, 2), (5, 1), (4, 1), (0, 2)], 48, [], [0, 2, 4, 6, 8, 10, 12, 14], 16, 'ooao')
crowd['chant3'] = chant(126, [(None, 16)], 48, [0, 1, 2, 2.5, 3, 4, 5, 6, 6.5, 7, 8, 9, 10, 10.5, 11, 12, 12.5, 13, 13.5, 14], [0, 1, 4, 5, 8, 9, 12, 13, 14], 16, level=-21)

# ---------- menu music: 32 bars, F major / D minor, 112 beats a minute ----------
def music():
    B = 60 / 112; S = B / 4; bars = 32; n = int(round(bars * 4 * B * SR)); hz = lambda m: 440 * 2 ** ((m - 69) / 12); L = {k: np.zeros((2, n)) for k in ['drum', 'bass', 'chord', 'lead', 'pad', 'choir']}
    put = lambda k, x, bar, step, g=1, p=.5: add(L[k], np.stack([x * np.cos(p * np.pi / 2), x * np.sin(p * np.pi / 2)]) * g * 1.414, bar * 4 * B + (step + (.12 if step % 2 == 1 else 0)) * S, True)
    saw = lambda f, t, k=26: sum(np.sin(2 * np.pi * f * h * t) / h for h in range(1, k) if f * h < 12000)
    t = T(.34); kick = np.sin(2 * np.pi * np.cumsum(47 + 130 * np.exp(-t / .022)) / SR) * np.exp(-t / .12) + .22 * filt(noise(len(t)), band(1500, 5000), .1) * np.exp(-t / .003)
    t = T(.25); snap = filt(noise(len(t)), band(900, 5200), .1) * (np.exp(-t / .045) + .7 * np.exp(-np.abs(t - .012) / .004)) * .5
    t = T(.07); shk = filt(noise(len(t)), band(5200, 12000), .1) * np.minimum(1, t / .012) * np.exp(-t / .018); t = T(.22); hat = filt(noise(len(t)), band(6500, 14000), .1) * np.exp(-t / .06)
    tom = lambda f: (lambda t: np.sin(2 * np.pi * np.cumsum(f * (1 + .5 * np.exp(-t / .015))) / SR) * np.exp(-t / .09) + .1 * noise(len(t)) * np.exp(-t / .004))(T(.3)); C1, C2 = tom(196), tom(147)
    A = [(38, [57, 60, 65, 69]), (34, [58, 62, 65, 69]), (41, [57, 60, 65, 72]), (36, [55, 60, 64, 70])]; Z = [(34, [58, 62, 65, 69]), (36, [55, 60, 64, 67]), (38, [57, 62, 65, 69]), (33, [57, 60, 65, 72])]
    song = [A] * 4 + [Z] * 2 + [A] * 2
    # lead: (step, length, note) over two bars
    m1 = [(0, 3, 72), (3, 3, 69), (6, 2, 72), (8, 3, 74), (11, 5, 72), (18, 2, 70), (20, 3, 69), (23, 3, 65), (26, 6, 67)]; m2 = [(0, 3, 72), (3, 3, 69), (6, 2, 72), (8, 3, 77), (11, 5, 76), (18, 2, 74), (20, 3, 72), (23, 3, 70), (26, 6, 72)]
    c1 = [(0, 6, 77), (6, 4, 74), (10, 6, 72), (16, 6, 76), (22, 4, 72), (26, 6, 67)]; c2 = [(0, 6, 77), (6, 4, 81), (10, 6, 79), (16, 6, 77), (22, 4, 72), (26, 6, 72)]
    def pluck(m, d): t = T(max(.45, d * S + .3)); f = hz(m); return (np.sin(2 * np.pi * f * t + 1.6 * np.exp(-t / .05) * np.sin(2 * np.pi * f * 4 * t)) * np.exp(-t / .22) + .35 * np.sin(4 * np.pi * f * t) * np.exp(-t / .1)) * np.minimum(1, t / .002)
    def brass(m, d): t = T(d * S * .92 + .08); f = hz(m) * (1 + .004 * np.sin(2 * np.pi * 5 * t) * np.clip(t / .3 - .4, 0, 1)); e = np.minimum(1, t / .025) * np.clip((t[-1] - t) / .07, 0, 1); br = np.minimum(1, .35 + t / .09) * np.exp(-t / 1.2); p = 2 * np.pi * np.cumsum(f) / SR; return sum(np.sin(p * h * k) / h ** (1.9 - .7 * br) for h in range(1, 14) for k in [.9975, 1.0025]) * e * .5
    def stab(ms, d): t = T(d); return sum(sum(np.sin(2 * np.pi * hz(m) * k * h * t) / h * np.exp(-t * (3 + h * 2.6)) for h in range(1, 12)) for m in ms for k in [.997, 1.003]) * np.minimum(1, t / .003) * np.clip((d - t) / .02, 0, 1)
    ch = Choir(bars * 4 * B, True); ch.n = n
    for bar in range(bars):
        sec = bar // 8; bass, ms = song[bar // 4][bar % 4]; full = sec in (1, 3); brk = sec == 2; fill = bar % 8 == 7
        for s in ([0, 8] if brk and bar < 20 else [0, 4, 8, 12]): put('drum', kick, bar, s, .95 if not (brk and bar < 20) else .7)
        for s in (4, 12): put('drum', snap, bar, s, .8, .45); put('drum', snap, bar, s + .16, .3, .75)
        for s in range(16): put('drum', shk, bar, s, [.34, .16, .26, .2][s % 4], .7)
        if full or sec == 0 and bar >= 4: [put('drum', hat, bar, s, .3, .35) for s in (2, 6, 10, 14)]
        for s, c, g, p in [(3, C1, .32, .3), (6, C2, .34, .62), (10, C1, .3, .3), (11, C1, .22, .3), (14, C2, .32, .62)]: put('drum', c, bar, s, g * (1.2 if brk else .9), p)
        if fill: [put('drum', c, bar, s, .3 + .03 * i, .3 + .05 * i) for i, (s, c) in enumerate([(8, C1), (9, C1), (10, C2), (12, C1), (13, C2), (14, C2), (15, C2)])]
        pat = [(0, 3, 0), (3, 2, 0), (6, 2, 12), (8, 2, 0), (11, 2, 7), (14, 2, 12)] if not brk else [(0, 6, 0), (6, 2, 7), (8, 6, 0), (14, 2, 12)]
        for s, d, up in pat: t = T(d * S * .95); f = hz(bass + up); x = np.tanh((np.sin(2 * np.pi * f * t) + .5 * filt(saw(f, t, 14), band(20, 700), .05)) * 1.3) * np.minimum(1, t / .004) * np.clip((t[-1] - t) / .02, 0, 1) * np.exp(-t / .5); put('bass', x, bar, s, .55)
        for s, g in ([(2, .8), (5, 1), (8, .55), (10, .9), (13, 1)] if not brk else [(2, .6), (7, .8), (10, .6)]): put('chord', stab(ms, .3), bar, s, .1 * g, .35 if s % 2 else .65)
        if sec != 0: t = T(4 * B + .4); e = np.minimum(1, t / .25) * np.clip((t[-1] - t) / .4, 0, 1); put('pad', filt(sum(saw(hz(m) * k, t, 9) for m in ms for k in (.998, 1.0024)), band(200, 1500, 1), .1) * e, bar, 0, .035)
        if bar % 2 == 0:
            tune = (m1, m2)[bar // 2 % 2] if not brk else (c1, c2)[bar // 2 % 2]
            if sec == 0 and bar >= 4 or full:
                for s, d, m in tune: put('lead', pluck(m, d), bar, s, .3, .42); put('lead', pluck(m + 12, d), bar, s, .1, .7)
            if full:
                for s, d, m in tune: put('lead', brass(m - (0 if sec == 3 else 12), d), bar, s, .075 if sec == 3 else .06, .55)
            if brk or sec == 3 and bar >= 28:
                for s, d, m in tune:
                    for _ in range(26): low = R.random() < .7; f = hz(m - (24 if low else 12) + R.normal(0, .16)); k = int((d * S * .97) * SR); u = np.linspace(0, 1, k); ch.sing((bar * 4 * B + s * S + abs(R.normal(0, .014))) % (bars * 4 * B - .001), f * (1 - .035 * np.exp(-u * d * S / .05)) * (1 + .006 * np.sin(2 * np.pi * 5.2 * u * d * S + R.random() * 6)), hump(k, min(.35, .04 / (d * S)), .2), 'o' if s % 4 else 'a', .92 if low else 1.15, .5)
    c = ch.mix(); L['choir'] = room(c / np.abs(c).max() * .42, 1.3, .5, 250, 5000, .02, True, 8)
    beat = (np.arange(n) / SR % B) / B; duck = 1 - .5 * np.exp(-beat / .22); echo = lambda x, g, k: x + g * np.roll(x[::-1], int(k * S * SR), 1) + g * g * np.roll(x, int(2 * k * S * SR), 1)
    y = L['drum'] + (L['bass'] + L['pad'] + echo(L['chord'], .35, 3) * 1.0) * duck + room(echo(L['lead'], .32, 3), .9, .22, 300, 6000, .015, True, 9) + L['choir']
    y = filt(y, lambda f: band(32, 15000, 1)(f) * (1 + .35 * np.exp(-((np.log2(np.maximum(f, 1) / 2600)) ** 2)))); return rms(y, -17.5, -1.2)
song = music()

# ---------- write: three files, with the place of every sound in index.json ----------
def pack(name, parts, rate, chans, gap=.06):
    at = 0; idx = {}; out = []
    for k, x in parts.items():
        x = np.atleast_2d(x); x = np.repeat(x, 2, 0) if x.shape[0] == 1 else x; loop = k in ('murmur', 'roar', 'music')
        if loop: e = int(.1 * SR); out += [x[:, -e:], x, x[:, :e]]; idx[k] = [round(at + e / SR, 5), round(x.shape[1] / SR, 5)]; at += x.shape[1] / SR + 2 * e / SR      # a little extra on both sides hides the edges of the compression
        else: out += [x]; idx[k] = [round(at, 5), round(x.shape[1] / SR, 5)]; at += x.shape[1] / SR
        g = np.zeros((2, int(gap * SR))); out.append(g); at += g.shape[1] / SR
        if PRE: wavfile.write(f'{PRE}/{k}.wav', SR, (x.T * 32767).astype(np.int16))
    y = np.concatenate(out, 1); y = y if chans == 2 else y.mean(0, keepdims=True); p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(chans), '-i', '-', '-c:a', 'libopus', '-b:a', rate, '-vbr', 'on', f'{OUT}/{name}.ogg'], input=y.T.astype('<f4').tobytes(), check=True); return idx
idx = {'fx': pack('fx', fx, '72k', 1), 'crowd': pack('crowd', crowd, '72k', 2), 'music': pack('music', {'music': song}, '96k', 2)}
json.dump(idx, open(f'{OUT}/index.json', 'w'), separators=(',', ':'))
for g in (fx, crowd, {'music': song}):
    for k, x in g.items(): x = np.atleast_2d(x); print(f'{k:9s} {x.shape[1] / SR:6.2f} s  peak {20 * np.log10(np.abs(x).max()):6.1f}  rms {20 * np.log10(np.sqrt((x ** 2).mean())):6.1f} dB')
