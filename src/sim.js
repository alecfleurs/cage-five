// Cage Five: match simulation. No graphics here, so it also runs in Node for balance tests.
// Metres and seconds. x = along the pitch, z = across (towards the camera), y = up. Team 0 attacks +x.
export const HL = 23, HW = 14.5, GW = 5, GH = 2.2, R = 0.13, NET = 1.5;
const KG = 0.62, KA = 0.1, G = 9.8;             // ground drag, air drag, gravity
const CHARGE = .95;                             // seconds to full shot power
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hyp = Math.hypot;

export const LEVELS = [
  { name: 'Easy',   speed: .88, think: .42, tackle: .7,  err: 1.5, gk: .62, press: 3, fooled: .85, flair: 0, mark: 1.8, calm: 1.0, guess: .3 },
  { name: 'Normal', speed: .96, think: .28, tackle: 1.0, err: 1.0, gk: .75, press: 2.2, fooled: .7, flair: .05, mark: 1.2, calm: .7, guess: .42 },
  { name: 'Hard',   speed: 1.03, think: .19, tackle: 1.5, err: .7,  gk: .88, press: 1.5, fooled: .52, flair: .14, mark: .5, calm: .4, guess: .55 },
];
// any strength in between, such as 1.4, and a little beyond Hard
export function levelAt(f) {
  const i = Math.min(1, Math.max(0, Math.floor(f))), a = LEVELS[i], b = LEVELS[i + 1], o = { name: LEVELS[Math.round(Math.min(2, f))].name };
  for (const k in a) if (k !== 'name') o[k] = Math.max(0, a[k] + (b[k] - a[k]) * (f - i));
  return o;
}
// push: how far up the team sits, line: same without the ball, run: depth of the forward run, back: how far the support player stays behind the ball
export const STYLES = [
  { name: 'Defensive', push: -3, line: -3.5, run: 6.5, back: 4.5, gap: 3.2, shot: -.04 },
  { name: 'Standard',  push: 0,  line: 0,    run: 9, back: 2, gap: 2.4, shot: 0 },
  { name: 'Attacking', push: 3.5, line: 3,   run: 11.5, back: -1.5, gap: 1.5, shot: .07 },
];
export const SPOT = 7, AREA = 7;                // penalty spot and area radius, from the goal centre
// forward / sideways home positions by role: keeper, back, left, right, striker
const HOME = [[-22, 0], [-11, 0], [-1, -8], [-1, 8], [8, 0]];
const KICK = [[-22, 0], [-12, 0], [-5, -8], [-5, 8], [-4.6, 0]];

export class Match {
  constructor({ level = 1, length = 180, human = true, seed = 1, style = 1, rival = 1, pens = false, shootout = false } = {}) {
    this.lv = [{ ...LEVELS[1], gk: 1 }, levelAt(level)]; this.length = length; this.human = human;
    this.s = seed >>> 0 || 1; this.style = [style, rival]; this.rival = rival; this.pens = pens; this.so = null; this.pen = null; this.oneTwo = null; this.lastPass = null; this.jobs = new Map();
    this.P = [];
    for (let t = 0; t < 2; t++) for (let r = 0; r < 5; r++) this.P.push({
      id: t * 5 + r, team: t, role: r, dir: t ? -1 : 1, x: 0, z: 0, px: 0, pz: 0, vx: 0, vz: 0, face: t ? Math.PI : 0,
      cd: 0, slide: 0, down: 0, stam: 1, think: 0, ax: 0, az: 0, sp: false, dive: 0, dvz: 0, react: 0, hold: 0, kick: 0,
      wx: 0, wz: 0, wt: 0, own: 0, skill: 0, skx: 0, skz: 0, skcd: 0, burst: 0, trip: 0, tricks: 0, beat: -1, seen: -1 });
    this.b = { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, px: 0, py: R, pz: 0 };
    this.score = [0, 0]; this.time = 0; this.owner = null; this.target = null; this.last = 0; this.lastP = null; this.shot = 0; this.shotLive = false;
    this.stats = [0, 1].map(() => ({ shots: 0, onTarget: 0, passes: 0, passOk: 0, tackles: 0, poss: 0, saves: 0, fouls: 0 }));
    this.ev = []; this.ctrl = human ? this.P[4] : null; this.swCd = 0; this.queue = null;
    this.btn = { pass: false, shoot: false }; this.pressP = -1; this.pressS = -1; this.mode = '';
    this.pred = Array.from({ length: 26 }, () => ({ x: 0, y: 0, z: 0 }));
    this.kickoff(0); if (shootout) this.startShootout();
  }
  rnd() { let t = this.s += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  gau() { return (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.15; }
  emit(type, d = {}) { this.ev.push({ type, ...d }); }

  kickoff(team) {
    for (const p of this.P) {
      const k = KICK[p.role];
      p.x = p.px = k[0] * p.dir; p.z = p.pz = k[1] * p.dir; p.vx = p.vz = 0; p.face = p.team ? Math.PI : 0;
      p.cd = p.slide = p.down = p.dive = p.hold = p.kick = p.skill = p.burst = p.trip = 0; p.stam = Math.max(p.stam, .8);
    }
    const s = this.P[team * 5 + 4]; s.x = s.px = -.6 * s.dir; s.z = s.pz = 0;
    Object.assign(this.b, { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, px: 0, py: R, pz: 0 });
    this.oneTwo = this.lastPass = this.lost = null; this.owner = null; this.target = null; this.shotLive = false; this.queue = null; this.pressP = this.pressS = -1;
    this.gain(s); this.phase = 'kickoff'; this.pt = 1.3;
    if (this.human) this.ctrl = team === 0 ? s : this.P[4];
  }

  gain(p) {
    const was = this.owner;
    if (this.target && this.target.team === p.team && this.lastP !== p && this.passLive) this.stats[p.team].passOk++;
    this.passLive = false; this.owner = p; this.target = null; this.last = p.team; this.lastP = p; this.shotLive = false;
    p.own = 0; p.tricks = 0; p.think = .12 + this.rnd() * .15; p.hold = 0;
    if (this.human) {
      const w = this.oneTwo; if (w && p !== w.to) this.oneTwo = null;
      if (this.oneTwo) this.ctrl = w.from;            // the user keeps steering the runner
      else if (p.team === 0 && p.role) { this.ctrl = p; }
      else if (p.team === 1 && (!was || was.team === 0)) { this.autoSwitch(); this.queue = null; }
    }
    if (!was || was.team !== p.team) this.emit('gain', { p });
  }
  release(p) { this.owner = null; p.cd = .38; p.kick = .25; this.last = p.team; this.lastP = p; }

  // ---------- ball ----------
  moveBall(b, dt, real) {
    const air = b.y > R + .02 || b.vy > .4, k = Math.exp(-(air ? KA : KG) * dt);
    b.vx *= k; b.vz *= k;
    if (air) b.vy -= G * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.y < R) { b.y = R; if (b.vy < -1.4) { if (real && b.vy < -2.5) this.emit('bounce', { v: -b.vy }); b.vy *= -.52; b.vx *= .86; b.vz *= .86; } else b.vy = 0; }
    const inMouth = Math.abs(b.z) < GW / 2 && b.y < GH, sx = Math.sign(b.x);
    if (Math.abs(b.x) > HL) {                         // behind the line: only possible through the mouth
      if (Math.abs(b.x) > HL + NET) { b.x = sx * (HL + NET); b.vx *= -.08; b.vz *= .4; }
      const lim = GW / 2 - R; if (Math.abs(b.z) > lim) { b.z = Math.sign(b.z) * lim; b.vz *= -.1; }
      if (b.y > GH - R) { b.y = GH - R; b.vy = -Math.abs(b.vy) * .2; }
    } else {
      if (real && Math.abs(b.x) > HL - .5) {          // woodwork
        for (const s of [-1, 1]) {
          const dx = b.x - sx * HL, dz = b.z - s * GW / 2, d = hyp(dx, dz), m = R + .07;
          if (d < m && b.y < GH + .1 && d > 0) { const nx = dx / d, nz = dz / d, vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= 1.75 * vn * nx; b.vz -= 1.75 * vn * nz; b.x = sx * HL + nx * m; b.z = s * GW / 2 + nz * m; this.emit('post'); } }
        }
        const dx = b.x - sx * HL, dy = b.y - GH, d = hyp(dx, dy), m = R + .07;
        if (Math.abs(b.z) < GW / 2 && d < m && d > 0) { const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= 1.7 * vn * nx; b.vy -= 1.7 * vn * ny; b.x = sx * HL + nx * m; b.y = GH + ny * m; this.emit('post'); } }
      }
      if (Math.abs(b.x) > HL - R && !inMouth && b.vx * sx > 0) { if (real) this.emit('wall', { v: Math.abs(b.vx) }); b.x = sx * (HL - R); b.vx *= -.6; b.vz *= .85; }
    }
    if (Math.abs(b.z) > HW - R) { const s = Math.sign(b.z); if (real && b.vz * s > 1) this.emit('wall', { v: Math.abs(b.vz) }); b.z = s * (HW - R); if (b.vz * s > 0) b.vz *= -.62; b.vx *= .92; }
  }
  predict() {
    const c = { ...this.b };
    for (let i = 0; i < 26; i++) { const q = this.pred[i]; q.x = c.x; q.y = c.y; q.z = c.z; for (let j = 0; j < 4; j++) this.moveBall(c, .025, false); }
  }
  reach(p) {                                          // earliest point where p can meet the loose ball
    const v = 6.4 * this.spd(p);
    for (let i = 0; i < 26; i++) { const q = this.pred[i]; if (q.y < 1.1 && Math.abs(q.x) < HL && hyp(q.x - p.x, q.z - p.z) - .5 <= v * i * .1) return { t: i * .1, x: q.x, z: q.z }; }
    const q = this.pred[25]; return { t: 2.5 + hyp(q.x - p.x, q.z - p.z) / v, x: q.x, z: q.z };
  }
  spd(p) { return p.team === 1 || !this.human ? this.lv[p.team].speed : .98; }

  // ---------- kicks ----------
  lane(ax, az, bx, bz, team, v = 13) {                // how safe a ground pass is; > 0 is open
    const dx = bx - ax, dz = bz - az, d = hyp(dx, dz) || 1; let m = 3;
    for (const o of this.P) if (o.team !== team) {
      const u = ((o.x - ax) * dx + (o.z - az) * dz) / d; if (u < .3 || u > d + .8) continue;
      m = Math.min(m, Math.abs((o.x - ax) * dz - (o.z - az) * dx) / d - .55 - 2.6 * u / v);
    }
    return m;
  }
  open(x, z, team) { let m = 9; for (const o of this.P) if (o.team !== team) m = Math.min(m, hyp(o.x - x, o.z - z)); return m; }
  pickMate(p, ax, az) {
    let best = null, bs = -1e9;
    for (const m of this.P) if (m.team === p.team && m !== p && m.role) {
      const dx = m.x - p.x, dz = m.z - p.z, d = hyp(dx, dz) || 1, c = (dx * ax + dz * az) / d;
      const s = c * 3.2 - Math.abs(d - 9) * .05 + clamp(this.lane(p.x, p.z, m.x, m.z, p.team), -1, 1) * .35;
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  }
  pass(p, m, through = false, err = 1) {
    const b = this.b; let tx = m.x, tz = m.z, v0 = 10;
    for (let i = 0; i < 3; i++) {
      const d = hyp(tx - b.x, tz - b.z), end = through ? 4.5 : 6.5; v0 = Math.min(KG * d + end, 24);
      const t = Math.log(v0 / Math.max(.8, v0 - KG * d)) / KG;
      tx = m.x + m.vx * t * .75; tz = m.z + m.vz * t * .75;
      if (through) tx += p.dir * (3 + d * .16);
      tx = clamp(tx, -HL + 1, HL - 1.5); tz = clamp(tz, -HW + .8, HW - .8);
    }
    const a = Math.atan2(tz - b.z, tx - b.x) + this.gau() * .045 * err, held = p.role === 0;
    const blocked = (through || (this.human && p === this.ctrl)) && this.lane(b.x, b.z, tx, tz, p.team) < -.3, d = hyp(tx - b.x, tz - b.z);
    this.release(p); this.target = m; this.passLive = true; p.face = a;
    if (held) { b.y = Math.max(b.y, .5); }
    if ((blocked && d > 7) || (held && d > 13)) { const vh = 13, t = d / vh; b.vx = Math.cos(a) * vh; b.vz = Math.sin(a) * vh; b.vy = G * t * .46; b.y = Math.max(b.y, R + .05); }
    else { b.vx = Math.cos(a) * v0; b.vz = Math.sin(a) * v0; b.vy = held ? 1 : 0; }
    this.stats[p.team].passes++; this.emit('kick', { v: v0, p });
    if (this.human && m.team === 0) { this.ctrl = m; this.swCd = .4; }
  }
  shoot(p, pow, aim, err = 1) {                       // aim -1..1 across the goal, or null to let the game choose
    if (aim === null) {                               // no corner chosen: go for the side the keeper leaves open
      const k = this.P[(1 - p.team) * 5]; aim = (Math.abs(k.z) > .25 ? -Math.sign(k.z) : -Math.sign(p.z) || (this.rnd() < .5 ? 1 : -1)) * .8;
    }
    const b = this.b, gx = p.dir * HL, press = clamp(1.6 - this.open(p.x, p.z, p.team), 0, 1.2);
    const tz0 = clamp(aim, -1, 1) * (GW / 2 - .4), d = hyp(gx - b.x, tz0 - b.z);
    const wild = err * (.26 + d * .052 + press * .3 + Math.max(0, pow - .8) * 2.2);
    const tz = tz0 + this.gau() * wild, v = 15.5 + 11.5 * pow, t = d / (v * .95);
    const h = .25 + pow * 1.4 + this.gau() * wild * .55 + Math.max(0, pow - .92) * 6;
    const a = Math.atan2(tz - b.z, gx - b.x);
    this.release(p); this.target = null; this.passLive = false; p.face = a;
    b.y = Math.max(b.y, R + .02); b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v; b.vy = (Math.max(.1, h) - b.y + .5 * G * t * t) / t;
    this.shot++; this.shotLive = true; this.stats[p.team].shots++;
    if (Math.abs(tz) < GW / 2 && h < GH) this.stats[p.team].onTarget++;
    this.emit('shot', { v, p });
  }
  lunge(p) {
    if (p.slide > 0 || p.down > 0 || p.cd > 0) return;
    const b = this.b, dx = b.x + b.vx * .15 - p.x, dz = b.z + b.vz * .15 - p.z, d = hyp(dx, dz) || 1;
    if (d < 3.2) p.face = Math.atan2(dz, dx);
    p.slide = .38; p.vx = Math.cos(p.face) * 9.2; p.vz = Math.sin(p.face) * 9.2; this.emit('slide', { p });
  }
  steal(p, clean) {
    const o = this.owner; if (!o) return;
    this.stats[p.team].tackles++; o.cd = .55; o.down = clean ? .3 : .12; this.emit('tackle', { p });
    if (this.rnd() < .62) { p.slide = Math.min(p.slide, .08); this.gain(p); }
    else { const a = p.face + this.gau() * .9; this.release(o); o.cd = .55; this.b.vx = Math.cos(a) * 6; this.b.vz = Math.sin(a) * 6; this.last = p.team; this.passLive = false; if (this.human) this.autoSwitch(); }
  }

  behind(p, o) { const c = Math.cos(o.face), s = Math.sin(o.face); return (o.x - p.x) * c + (o.z - p.z) * s > .2 && c * Math.cos(p.face) + s * Math.sin(p.face) > .4; }
  risk(p, o) {                                        // chance that a tackle is a foul; the user is only punished for tackles from behind
    if (this.behind(p, o)) return .5; if (this.human && p.team === 0) return 0;
    return this.inArea(o.x, o.z, o.dir) ? .42 : .2;
  }
  inArea(x, z, side) { return hyp(x - side * HL, z) < AREA; }
  foul(p, o) {
    this.stats[p.team].fouls++; o.down = 1; const pen = this.inArea(o.x, o.z, o.dir);
    this.oneTwo = null; this.fouled = o; this.phase = 'foul'; this.pt = 1.5; this.foulPen = pen; this.queue = null; this.pressP = this.pressS = -1;
    this.emit('foul', { p, pen });
  }
  freeKick(o) {                                       // quick restart: the fouled player keeps the ball, opponents back off
    for (const p of this.P) { p.down = p.slide = 0; if (p.team !== o.team && p.role) { const dx = p.x - o.x, dz = p.z - o.z, d = hyp(dx, dz) || 1; if (d < 4.5) { p.x = clamp(o.x + dx / d * 4.5, -HL + 1, HL - 1); p.z = clamp(o.z + dz / d * 4.5, -HW + 1, HW - 1); } } }
    this.gain(o); this.phase = 'play'; this.emit('whistle');
  }

  // ---------- penalties ----------
  startPen(team, so) {
    const dir = team ? -1 : 1, n = so ? this.so.kicks[team].length : 0, tk = so ? this.P[team * 5 + [4, 3, 2, 1][n % 4]] : this.fouled?.role ? this.fouled : this.P[team * 5 + 4], gk = this.P[(1 - team) * 5], gx = dir * HL;
    let i = 0;
    for (const p of this.P) {
      p.vx = p.vz = p.ax = p.az = 0; p.cd = p.slide = p.down = p.dive = p.kick = 0; p.dvz = 0;
      if (p === tk) { p.x = gx - dir * (SPOT + 2.6); p.z = -.5 * dir; p.face = dir > 0 ? 0 : Math.PI; }
      else if (p === gk) { p.x = gx - dir * .4; p.z = 0; p.face = dir > 0 ? Math.PI : 0; }
      else if (!p.role) { p.x = -dir * (HL - 2); p.z = 0; }
      else if (so) { p.x = (p.team ? 1.2 : -1.2); p.z = -4 + p.role * 1.6; p.face = dir > 0 ? 0 : Math.PI; }
      else { p.x = gx - dir * (SPOT + 3.5 + i % 2); p.z = (i % 2 ? 1 : -1) * (5 + (i >> 1) * 2.2); i++; }
      p.px = p.x; p.pz = p.z;
    }
    const b = this.b; b.x = b.px = gx - dir * SPOT; b.z = b.pz = 0; b.y = b.py = R; b.vx = b.vy = b.vz = 0;
    this.owner = this.target = null; this.shotLive = this.passLive = false; this.queue = null; this.phase = 'pen';
    this.pen = { team, dir, tk, gk, so, st: 'aim', t: 0, hold: -1, side: 0, pow: .5, wait: 1.3 + this.rnd() * .9, res: '', dived: false };
    if (this.human) this.ctrl = team ? gk : tk;
    this.emit('pen', { team, so });
  }
  penStep(dt, inp) {
    const q = this.pen, b = this.b, me = this.human && q.team === 0, keep = this.human && q.team === 1, side = clamp(inp.x || 0, -1, 1) * q.dir; q.t += dt;
    for (const p of this.P) { p.px = p.x; p.pz = p.z; if (p.kick > 0) p.kick -= dt; }
    if (q.st === 'aim') {
      if (me) {                                       // stick picks the side, hold and release Shoot for power
        if (inp.shoot && q.hold < 0 && !this.btn.shoot && q.t > .3) q.hold = 0; else if (q.hold >= 0) q.hold += dt;
        if ((q.hold >= 0 && (!inp.shoot || q.hold > CHARGE + .1)) || q.t > 15) { q.pow = q.hold < 0 ? .5 : clamp(q.hold / CHARGE, .15, 1); q.side = Math.abs(side) > .2 ? side : 0; q.hold = -1; q.st = 'run'; q.t = 0; }
      } else if (q.t > q.wait) { q.side = (this.rnd() < .5 ? -1 : 1) * (this.rnd() < .15 ? .1 : .55 + this.rnd() * .45); q.pow = .15 + this.rnd() * .6; q.st = 'run'; q.t = 0; }
      q.tell = 0;
    } else if (q.st === 'run') {
      const T = me ? .5 : .9, u = Math.min(1, q.t / T), sx = q.dir * (HL - SPOT - 2.6);
      q.tk.x = sx + q.dir * 2.1 * u; q.tk.z = -.5 * q.dir + .3 * q.dir * u; q.tk.vx = q.dir * 4.5; q.tk.vz = 0;
      if (!me && u > .55) q.tk.face = Math.atan2(q.side * .55, q.dir);       // he opens his body towards the corner he picked
      if (u >= 1) {
        const lv = this.lv[q.team], wild = (me ? .16 : .3 * lv.err) + Math.max(0, q.pow - .8) * 1.7, tz = q.side * (GW / 2 - .42) + this.gau() * wild, h = .3 + q.pow * 1.35 + this.gau() * wild * .4 + Math.max(0, q.pow - .92) * 6, v = (me ? 17 : 14.5) + 9 * q.pow, d = hyp(SPOT, tz), t = d / v, a = Math.atan2(tz, q.dir * SPOT);
        b.y = R + .02; b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v; b.vy = (Math.max(.12, h) - b.y + .5 * G * t * t) / t;
        q.tk.vx = 0; q.tk.kick = .25; q.st = 'fly'; q.t = 0; this.last = q.team; this.lastP = q.tk; this.emit('shot', { v, p: q.tk });
        if (!q.so) this.stats[q.team].shots++, this.stats[q.team].onTarget += Math.abs(tz) < GW / 2 && h < GH ? 1 : 0;
        if (!keep) { const right = this.rnd() < this.lv[1 - q.team].guess, s = Math.abs(q.side) < .3 ? 0 : Math.sign(q.side); q.go = right ? s : s ? (this.rnd() < .3 ? 0 : -s) : (this.rnd() < .5 ? 1 : -1); q.wait = .06 + this.rnd() * .06; }
      }
    } else {
      this.moveBall(b, dt, true); const g = q.gk;
      if (!q.dived && q.st === 'fly' && q.t < .4) {
        const s = keep ? (Math.abs(side) > .35 ? Math.sign(side) : 0) : q.t > q.wait ? q.go : 0;
        if (s) { q.dived = true; g.dive = .6; g.dvz = s * 6.2; this.emit('dive'); }
      }
      if (q.st === 'fly' && (b.x - g.x) * q.dir > -.25 && (b.x - g.x) * q.dir < .5 && !q.past) {
        const s = Math.sign(g.dvz), dv = g.dive > 0, dz = b.z - g.z - (dv ? s * .45 : 0); q.past = Math.abs(dz) > (dv ? .95 : .6) || b.y > (dv ? 1.8 : 2.1);
        if (!q.past) { if (this.rnd() < clamp(.05 + q.pow * .22 + (Math.abs(b.z) > 1.7 ? .15 : 0), 0, .4)) q.past = true; else { this.stats[g.team].saves++; b.vx *= -.3; b.vz = (Math.sign(dz) || 1) * 5; b.vy = 2; q.st = 'done'; q.t = 0; q.res = 'save'; } }
      }
      if (q.st === 'fly' && Math.abs(b.x) > HL + R) { q.st = 'done'; q.t = 0; q.res = 'goal'; }
      else if (q.st === 'fly' && (q.t > 1.5 || (q.t > .1 && b.vx * q.dir < 0))) { q.st = 'done'; q.t = 0; q.res = 'miss'; }
      if (q.st === 'done' && !q.told) { q.told = true; if (q.so) this.so.kicks[q.team].push(q.res === 'goal' ? 1 : 0); if (q.so || q.res !== 'goal') this.emit('penres', { res: q.res, team: q.team, so: q.so }); }
      if (q.st === 'done' && (q.t > 1.5 || (!q.so && q.res === 'goal'))) this.penEnd(q);
    }
    const g = q.gk; if (g.dive > 0) { g.dive -= dt; g.z = clamp(g.z + g.dvz * dt, -3.2, 3.2); g.dvz *= 1 - 2.2 * dt; if (g.dive <= 0) g.down = .6; } else if (g.down > 0) g.down -= dt;
    this.btn.shoot = !!inp.shoot; this.btn.pass = !!inp.pass;
  }
  penEnd(q) {
    if (q.so) {
      const [a, c] = this.so.kicks, A = a.reduce((x, y) => x + y, 0), C = c.reduce((x, y) => x + y, 0), la = Math.max(0, 5 - a.length), lc = Math.max(0, 5 - c.length);
      if (A > C + lc || C > A + la || (a.length === c.length && a.length >= 5 && A !== C)) { this.so.win = A > C ? 0 : 1; this.pen = null; this.phase = 'over'; return this.emit('end'); }
      return this.startPen(1 - q.team, true);
    }
    this.pen = null;
    if (q.res === 'goal') return this.goal(q.team, q.tk);
    this.b.y = 1; this.gain(q.gk); this.phase = 'play'; if (this.human) this.autoSwitch();
  }
  startShootout() { this.so = { kicks: [[], []], win: -1 }; this.startPen(0, true); }
  goal(t, w) { this.score[t]++; this.conceder = 1 - t; this.scorer = w; this.phase = 'goal'; this.pt = 3.4; this.emit('goal', { team: t, p: w }); }

  // ---------- human ----------
  autoSwitch(force) {
    const loose = !this.owner; let best = null, bs = 1e9;
    for (const p of this.P) if (p.team === 0 && p.role && !(force && p === this.ctrl)) {
      let s = loose ? this.reach(p).t * 6 : hyp(p.x - this.b.x, p.z - this.b.z) + Math.max(0, p.x - this.b.x) * .5;
      if (p === this.ctrl) s -= 2; if (p.down > 0) s += 4;
      if (s < bs) { bs = s; best = p; }
    }
    if (best !== this.ctrl) { this.ctrl = best; this.swCd = .7; }
  }
  buttons(inp) {
    const c = this.ctrl, t = this.time, attack = this.owner ? this.owner.team === 0 : this.last === 0;
    const lp = this.lastPass, quick = lp && t - lp.t < .5 && !this.owner && this.target === lp.to;
    if (inp.pass && !this.btn.pass) { if (quick) { this.oneTwo = { from: lp.from, to: lp.to, t }; this.lost = this.rnd() < this.lv[1].fooled + .1 ? { p: lp.from, t: t + 1.7 } : null; this.lastPass = null; this.ctrl = lp.from; this.swCd = 1; let o = null, od = 3.5; for (const e of this.P) if (e.team && e.role) { const d = hyp(e.x - lp.from.x, e.z - lp.from.z); if (d < od) { od = d; o = e; } } if (o && this.rnd() < this.lv[1].fooled) o.trip = .5;       // his marker watches the ball
        this.emit('onetwo', { p: lp.from }); } else if (attack) this.pressP = t; else { this.predict(); this.autoSwitch(true); } }
    if (inp.shoot && !this.btn.shoot) { if (attack) this.pressS = t; else this.lunge(c); }
    const m = hyp(inp.x, inp.z), ax = m > .25 ? inp.x / m : Math.cos(c.face), az = m > .25 ? inp.z / m : Math.sin(c.face);
    if (inp.skill && !this.btn.skill && this.owner === c) this.trick(c, m > .25 ? ax : 0, m > .25 ? az : 0);
    this.btn.skill = inp.skill;
    if (!attack) { this.pressP = this.pressS = -1; }
    if (this.pressP >= 0 && (!inp.pass || t - this.pressP > .45)) { this.queue = { k: 'pass', through: t - this.pressP > .24, ax, az, t }; this.pressP = -1; }
    if (this.pressS >= 0 && (!inp.shoot || t - this.pressS > CHARGE + .1)) { this.queue = { k: 'shoot', pow: clamp((t - this.pressS) / CHARGE, .12, 1), aim: m > .25 && Math.abs(inp.z / m) > .3 ? inp.z / m * 1.15 : null, t }; this.pressS = -1; }
    this.btn.pass = inp.pass; this.btn.shoot = inp.shoot;
    const q = this.queue;
    if (q) {
      if (t - q.t > .9) this.queue = null;
      else if (this.owner === c && c.own > .03) { this.queue = null; if (q.k === 'pass') { const mt = this.pickMate(c, q.ax, q.az); if (mt) { this.pass(c, mt, q.through, .5); if (mt !== c) this.lastPass = { from: c, to: mt, t }; } } else this.shoot(c, q.pow, q.aim, .55); }
    }
  }
  // step past a defender (push sideways or straight on) or turn away from him (push back)
  trick(p, dx, dz) {
    if (p.skcd > 0 || p.skill > 0 || p.stam < .15 || p.down > 0 || p.own < .12) return;
    const fx = Math.cos(p.face), fz = Math.sin(p.face), along = dx * fx + dz * fz, side = -dx * fz + dz * fx;
    let near = null, nd = 2.5; for (const o of this.P) if (o.team !== p.team && o.role && o.down <= 0 && o.trip <= 0) { const d = hyp(o.x - p.x, o.z - p.z); if (d < nd) { nd = d; near = o; } }
    const back = along < -.5; let sx, sz;
    if (back) { sx = -fx; sz = -fz; }
    else {                                            // go round the side the user pushes, or the side the defender leaves open
      let k = Math.abs(side) > .3 ? Math.sign(side) : near ? -Math.sign(-(near.x - p.x) * fz + (near.z - p.z) * fx) || 1 : p.z > 0 ? -1 : 1;
      if (Math.abs(p.z + k * fx * 1.6) > HW - .6) k = -k;
      sx = fx * .45 - fz * k * .9; sz = fz * .45 + fx * k * .9;
    }
    p.skx = sx; p.skz = sz; p.skill = .3; p.skcd = 1.3; p.stam -= .14; p.back = back; p.ok = false;
    const lv = this.human && p.team === 0 ? this.lv[1].fooled : .5;     // using it again and again in one run works less well
    if (near && nd > .55 && this.rnd() < lv * Math.pow(.75, p.tricks)) { near.trip = .6; near.slide = 0; p.ok = true; }
    p.tricks++; this.emit('skill', { p, ok: p.ok, near });
  }
  returnBall(p) {                                     // second half of a one-two: straight back so that ball and runner arrive together
    const w = this.oneTwo, f = w.from, b = this.b; this.goTo(p, p.x, p.z, false);
    let best = null;
    for (const lead of [.3, 1.2, 2.4]) for (const lob of [0, 1]) {
      let t = .6, x = 0, z = 0, d = 0, v = 0;
      for (let i = 0; i < 6; i++) {
        x = clamp(f.x + f.vx * t + f.dir * lead, -HL + 1, HL - 2.5); z = clamp(f.z + f.vz * t, -HW + .8, HW - .8); d = hyp(x - b.x, z - b.z);
        if (lob) { t = clamp(d / 9.5, .95, 1.4); v = d / t; } else { v = Math.min(23, KG * d + 6); t = Math.log(v / Math.max(1, v - KG * d)) / KG; }
      }
      let race = 1; for (const o of this.P) if (o.team !== p.team && o.trip <= 0) race = Math.min(race, (hyp(o.x - x, o.z - z) - .5) / 6.6 - t);   // can a defender get there first?
      const s = (lob ? -.1 : clamp(this.lane(b.x, b.z, x, z, p.team, v), -1.5, .6)) + clamp(race, -.8, .5) * 1.2 - lead * .05;
      if (!best || s > best.s) best = { s, x, z, v, t, lob };
    }
    if (best.s < .1 && p.own < .5) return;            // wait a moment for a gap
    this.oneTwo = null; this.release(p); this.target = f; this.passLive = true; this.stats[p.team].passes++; this.ctrl = f; this.swCd = .5;
    const a = Math.atan2(best.z - b.z, best.x - b.x) + this.gau() * .02; p.face = a; b.vx = Math.cos(a) * best.v; b.vz = Math.sin(a) * best.v; b.y = R + (best.lob ? .05 : 0); b.vy = best.lob ? G * best.t * .5 : 0;
    this.emit('kick', { v: best.v, p }); this.emit('return', { p });
  }
  get charge() { return this.pen ? clamp(Math.max(0, this.pen.hold) / CHARGE, 0, 1) : this.pressS >= 0 ? clamp((this.time - this.pressS) / CHARGE, 0, 1) : 0; }
  drive(p, inp) {
    const m = Math.min(1, hyp(inp.x, inp.z)); let dx = inp.x, dz = inp.z, mag = m;
    if (!this.owner && this.oneTwo?.from !== p && (this.target === p || (m < .2 && this.last === 0))) {    // help the receiver meet the ball
      const r = this.reach(p), ex = r.x - p.x, ez = r.z - p.z, d = hyp(ex, ez) || 1, w = this.target === p ? .85 : .6;
      dx = ex / d * w + dx * (1 - w); dz = ez / d * w + dz * (1 - w); mag = d < .4 ? 0 : 1;
    }
    if (this.oneTwo && this.oneTwo.from === p && m < .25) { const d = hyp(p.dir * HL - p.x, p.z) || 1; dx = (p.dir * HL - p.x) / d; dz = -p.z * .5 / d; mag = 1; }
    this.go(p, dx, dz, mag, inp.sprint || this.target === p || this.oneTwo?.from === p);
  }

  // ---------- movement ----------
  go(p, dx, dz, mag, sprint) { const d = hyp(dx, dz) || 1; p.ax = dx / d * mag; p.az = dz / d * mag; p.sp = sprint; }
  goTo(p, x, z, sprint, stop = .35) { const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz); this.go(p, dx, dz, d < stop ? 0 : Math.min(1, d / 1.4), sprint && d > 1.5); }
  move(p, dt) {
    p.px = p.x; p.pz = p.z;
    for (const k of ['cd', 'down', 'react', 'kick', 'skcd', 'burst', 'trip']) if (p[k] > 0) p[k] -= dt;
    if (p.dive > 0) { p.dive -= dt; p.z += p.dvz * dt; p.dvz *= 1 - 2.2 * dt; if (p.dive <= 0) p.down = .35; }
    else if (p.skill > 0 && this.owner === p) {
      p.skill -= dt; p.vx = p.skx * 7.4; p.vz = p.skz * 7.4; p.x += p.vx * dt; p.z += p.vz * dt;
      if (p.back) { p.face += Math.PI / .3 * dt; } if (p.skill <= 0) { p.burst = p.ok ? .9 : .3; if (p.back) p.face = Math.atan2(p.skz, p.skx); }
    }
    else if (p.slide > 0) { p.slide -= dt; const k = 1 - 1.6 * dt; p.vx *= k; p.vz *= k; p.x += p.vx * dt; p.z += p.vz * dt; if (p.slide <= 0) p.down = .42; }
    else {
      const help = this.owner && this.owner !== p && this.owner.team === p.team ? 1.08 : 1, run = p.sp && p.stam > .05 && hyp(p.ax, p.az) > .5;
      p.stam = clamp(p.stam + (run ? -.12 : .12) * dt, 0, 1);
      let v = (run ? 7.3 : 5.3) * help * this.spd(p) * (this.owner === p ? .9 : 1);
      if (p.burst > 0) v *= 1.1; if (p.down > 0) v *= .12; else if (p.trip > 0) v *= .15;
      const ex = p.ax * v - p.vx, ez = p.az * v - p.vz, e = hyp(ex, ez), a = (this.owner === p ? 24 : 29) * dt, k = e > a ? a / e : 1;
      p.vx += ex * k; p.vz += ez * k; p.x += p.vx * dt; p.z += p.vz * dt;
      const s = hyp(p.vx, p.vz); let want = p.face;
      if (s > .8) want = Math.atan2(p.vz, p.vx); else if (this.owner !== p) want = Math.atan2(this.b.z - p.z, this.b.x - p.x);
      if (p.role === 0 && this.owner !== p) want = Math.atan2(this.b.z - p.z, this.b.x - p.x);
      let da = want - p.face; da = Math.atan2(Math.sin(da), Math.cos(da)); p.face += clamp(da, -13 * dt, 13 * dt);
    }
    p.x = clamp(p.x, -HL + .35, HL - .35); p.z = clamp(p.z, -HW + .35, HW - .35);
  }

  // ---------- AI ----------
  ai(p, dt) {
    if (p.role === 0) return this.keeper(p, dt);
    if (this.owner === p) return this.oneTwo?.to === p ? this.returnBall(p) : this.carrier(p, dt);
    const b = this.b, own = this.owner;
    if (!own) {
      if (this.target === p || this.chaser[p.team] === p) { const r = this.reach(p); return this.goTo(p, r.x, r.z, true, .1); }
      return this.last === p.team ? this.support(p, dt) : this.defend(p);
    }
    return own.team === p.team ? this.support(p, dt) : this.defend(p);
  }
  home(p) {
    const S = STYLES[this.style[p.team]], h = HOME[p.role], att = (this.owner ? this.owner.team : this.last) === p.team, bx = this.b.x * p.dir;
    return [clamp(h[0] + bx * .62 + (att ? 3.5 + S.push : -4 + S.line), -HL + 3, HL - 3.5) * p.dir, h[1] * p.dir * (att ? 1.08 : .72) + this.b.z * (att ? .12 : .32)];
  }
  support(p, dt) {                                    // offer a pass: one short, one wide, one running ahead
    const b = this.b, S = STYLES[this.style[p.team]]; p.wt -= dt;
    const shut = p.wt < .22 && this.lane(b.x, b.z, p.wx, p.wz, p.team) < .1;
    if (p.wt <= 0 || shut || this.lastJob?.get(p) !== this.jobs.get(p)) {
      p.wt = .32 + this.rnd() * .25; const job = this.jobs.get(p) || 'wide', d = p.dir;
      const side = Math.abs(p.z - b.z) > 1 ? Math.sign(p.z - b.z) : -Math.sign(b.z) || 1; let hx, hz;
      if (job === 'short') { hx = b.x - S.back * d; hz = b.z + (Math.abs(b.z + side * 6.5) > HW - 1.5 ? -side : side) * 6.5; }
      else if (job === 'wide') { hx = b.x + (4.5 + S.push * .7) * d; hz = (Math.abs(b.z) > 3 ? -Math.sign(b.z) : side) * 9.5; }
      else { hx = b.x + S.run * d; hz = b.z * .35 + side * 3.5; }
      hx = clamp(hx, -HL + 3, HL - 3.5); hz = clamp(hz, -HW + 1.5, HW - 1.5); let bs = -1e9, wx = hx, wz = hz;
      for (let i = 0; i < 22; i++) {
        const x = i === 0 ? hx : i === 1 ? p.wx : clamp(hx + (this.rnd() - .5) * 12, -HL + 2, HL - 2.5), z = i === 0 ? hz : i === 1 ? p.wz : clamp(hz + (this.rnd() - .5) * 11, -HW + 1.2, HW - 1.2);
        const db = hyp(x - b.x, z - b.z);
        let s = Math.min(4.5, this.open(x, z, p.team)) * .55 + clamp(this.lane(b.x, b.z, x, z, p.team), -1, 1.2) * 1.7 - hyp(x - hx, z - hz) * .1 - hyp(x - p.x, z - p.z) * .07 - Math.max(0, 5 - db) * .5 - Math.max(0, db - 16) * .2 + (i === 1 ? .25 : 0);
        for (const m of this.P) if (m.team === p.team && m !== p && m.role && m !== this.owner) s -= Math.max(0, 5.5 - hyp(m.wx - x, m.wz - z)) * .3;
        if (s > bs) { bs = s; wx = x; wz = z; }
      }
      p.wx = wx; p.wz = wz;
    }
    this.goTo(p, p.wx, p.wz, p.stam > .2 && hyp(p.wx - p.x, p.wz - p.z) > 2, .4);
  }
  defend(p) {
    const b = this.b, L = this.lv[p.team], gx = -p.dir * HL, o = this.owner;
    if (this.presser[p.team] === p && o && o.role) {
      const dg = hyp(gx - o.x, o.z) || 1, d = hyp(b.x - p.x, b.z - p.z), helper = this.human && p.team === 0;
      const fresh = p.team === 1 && this.human && o.own < L.calm;
      const gap = helper ? STYLES[this.style[0]].gap : fresh ? 2.6 : d > 4 ? .7 : .25 * L.press;
      this.goTo(p, b.x + o.vx * .22 + (gx - o.x) / dg * gap, b.z + o.vz * .22 - o.z / dg * gap, d > 2.2 || hyp(o.vx, o.vz) > 5, .1);
      const careful = this.behind(p, o) ? (this.inArea(b.x, b.z, -p.dir) ? .2 : .5) : 1;
      if (!helper && d > 1.1 && d < 2 && p.stam > .2 && this.rnd() < .006 * L.tackle * careful) this.lunge(p);
      return;
    }
    const m = this.marks.get(p);
    if (m) {
      const dx = gx - m.x, dz = -m.z, d = hyp(dx, dz) || 1, g = clamp(1.3 + hyp(m.x - b.x, m.z - b.z) * .16, 1.3, 4) + (this.human && p.team ? L.mark : .3), [hx, hz] = this.home(p);
      return this.goTo(p, (m.x + dx / d * g) * .75 + hx * .25, (m.z + dz / d * g) * .75 + hz * .25, hyp(m.vx, m.vz) > 4.5, .5);
    }
    this.goTo(p, ...this.home(p), false, .8);
  }
  carrier(p, dt) {
    p.think -= dt; if (p.think > 0 || p.skill > 0) return;
    const L = this.lv[p.team]; p.think = L.think * (.8 + this.rnd() * .5);
    const gx = p.dir * HL, d = hyp(gx - p.x, p.z), near = this.open(p.x, p.z, p.team), nz = () => this.rnd() * .22 * L.err;
    if (near < 1.7 && p.own > .3 && !p.tricks && this.human && this.rnd() < (p.team ? L.flair : .04)) return this.trick(p, 0, 0);
    let best = .6 - clamp(1.8 - near, 0, 1.8) * .22 + nz(), act = null;
    if (d < 16 && p.own > .15) {
      let s = 1.36 + STYLES[this.style[p.team]].shot - d * .062 - Math.abs(p.z) * .035; const aim = Math.sign(this.rnd() - .5) * (.55 + this.rnd() * .5);
      for (const o of this.P) if (o.team !== p.team && o.role) { const u = (o.x - p.x) * p.dir; if (u > 0 && u < d) { const q = Math.abs(o.z - (p.z + (aim * 2 - p.z) * u / d)); if (q < .7) s -= .3; } }
      s += nz(); if (s > best) { best = s; act = () => this.shoot(p, clamp(.25 + d * .025 + this.rnd() * .3, .2, .88), aim, L.err); }
    }
    if (p.own > .22) for (const m of this.P) if (m.team === p.team && m !== p && m.role) {
      const md = hyp(m.x - p.x, m.z - p.z), sf = this.lane(p.x, p.z, m.x, m.z, p.team); if (sf < .22 || md < 3) continue;
      const mg = hyp(gx - m.x, m.z);
      const s = .22 + Math.min(sf, 1.2) * .16 + (m.x - p.x) * p.dir * .022 + Math.min(4, this.open(m.x, m.z, p.team)) * .055 + (mg < 9 ? .15 : 0) - Math.abs(md - 9) * .008 + nz();
      if (s > best) { best = s; const th = m.vx * p.dir > 2.5 && this.rnd() < .35; act = () => this.pass(p, m, th, L.err); }
    }
    if (act) return act();
    let bs = -1e9, bx = p.dir, bz = 0;                // dribble into space, towards goal
    const ga = Math.atan2(-p.z * .8, gx - p.x);
    for (let i = -4; i <= 4; i++) {
      const a = ga + i * .42, cx = Math.cos(a), cz = Math.sin(a); let s = Math.cos(i * .42) * 1.5;
      for (const k of [1.6, 3.4]) { const x = p.x + cx * k, z = p.z + cz * k; s += Math.min(2.6, this.open(x, z, p.team)) * .75; if (Math.abs(z) > HW - .6 || Math.abs(x) > HL - .8) s -= 2; }
      if (s > bs) { bs = s; bx = cx; bz = cz; }
    }
    this.go(p, bx, bz, 1, near > 2.2 && p.stam > .3);
  }
  keeper(p, dt) {
    const b = this.b, gx = -p.dir * HL, gk = this.lv[p.team].gk;
    if (this.owner === p) {
      p.hold += dt; p.ax = p.az = 0; const wait = 1.1;
      if (p.hold > wait) {
        let best = null, bs = -1e9;
        for (const m of this.P) if (m.team === p.team && m.role) { const s = this.lane(p.x, p.z, m.x, m.z, p.team) + Math.min(5, this.open(m.x, m.z, p.team)) * .5 + this.rnd() * .5; if (s > bs) { bs = s; best = m; } }
        this.pass(p, best, false, .6);
      }
      return;
    }
    if (p.dive > 0) return;
    const db = hyp(b.x - gx, b.z), toward = !this.owner && b.vx * -p.dir > 6;
    if (toward && this.last !== p.team || toward && db < 7) {
      if (p.seen !== this.shot) { p.seen = this.shot; p.react = (.15 + this.rnd() * .13) / gk; }
      if (p.react > 0) return this.go(p, 0, 0, 0, false);
      const t = Math.max(.01, (p.x - b.x) / b.vx), z = b.z + b.vz * t, dz = z - p.z;
      if (t > 0 && t < 1.5 && Math.abs(z) < GW / 2 + .7) {
        if (Math.abs(dz) > .75 && t < .5) { p.dive = .55; p.dvz = clamp((dz - Math.sign(dz) * .35) / Math.max(t, .12), -6.4 * gk, 6.4 * gk); p.vx = p.vz = 0; this.emit('dive'); return; }
        return this.goTo(p, p.x, z, true, .1);
      }
    }
    if (!this.owner && db < 8) {                      // sweep up loose balls
      const r = this.reach(p); let q = 9; for (const o of this.P) if (o.team !== p.team) q = Math.min(q, this.reach(o).t);
      if (r.t < q - .05 && hyp(r.x - gx, r.z) < 7.5) return this.goTo(p, r.x, r.z, true, .05);
    }
    const o = this.owner; let out = clamp(db * .11, .6, 2.2);
    if (o && o.team !== p.team && db < 9 && !this.P.some(m => m.team === p.team && m.role && hyp(m.x - gx, m.z) < db && Math.abs(m.z - b.z) < 2)) out = clamp(db * .42, 1, 3.6);
    this.goTo(p, gx + (b.x - gx) / (db || 1) * out, b.z / (db || 1) * out, false, .12);
  }
  assign() {
    this.predict(); this.chaser = [null, null]; this.presser = [null, null]; this.marks = new Map(); this.lastJob = this.jobs; this.jobs = new Map();
    const car = this.owner || this.target;            // jobs for the team on the ball
    if (car) { const m = this.P.filter(p => p.team === car.team && p.role && p !== car); if (m.length === 4) m.splice(m.findIndex(p => p.role === 1), 1);
      m.sort((a, c) => (c.x - a.x) * car.dir); this.jobs.set(m.shift(), 'run'); m.sort((a, c) => hyp(a.x - this.b.x, a.z - this.b.z) - hyp(c.x - this.b.x, c.z - this.b.z)); this.jobs.set(m[0], 'short'); this.jobs.set(m[1], 'wide'); }
    // the computer opens up when it is behind late on, and sits back when it leads
    if (this.human) { const lead = this.score[1] - this.score[0], late = this.time / this.length > .6; this.style[1] = late && lead < 0 ? 2 : late && lead > 0 ? 0 : this.rival; }
    for (let t = 0; t < 2; t++) {
      let ct = 1e9, pd = 1e9; const free = [];
      for (const p of this.P) if (p.team === t && p.role) {
        if (this.human && p === this.ctrl) continue;
        if (!this.owner) { const r = this.reach(p).t; if (r < ct) { ct = r; this.chaser[t] = p; } }
        const d = hyp(p.x - this.b.x, p.z - this.b.z) + Math.max(0, (p.x - this.b.x) * p.dir) * .6 + (p.down > 0 ? 3 : 0) - (p === this.lastPress?.[t] ? .8 : 0);
        if (p.role === 4 && this.style[t] > 0 && (p.x - this.b.x) * p.dir > 2) { free.push(p); continue; }
        if (d < pd) { pd = d; this.presser[t] = p; }
        free.push(p);
      }
      const opp = this.P.filter(o => o.team !== t && o.role && o !== this.owner && !(t && this.lost && this.lost.p === o && this.time < this.lost.t))   // nobody tracked the one-two run
       .sort((a, b) => (a.x - b.x) * (t ? -1 : 1));
      const outlet = this.style[t] > 0 ? 4 : -1;       // unless playing defensively, the striker waits upfield for the counter
      const av = free.filter(p => p !== this.presser[t] && p.role !== outlet);
      for (const o of opp) { if (!av.length) break; let k = 0, kd = 1e9; av.forEach((p, i) => { const d = hyp(p.x - o.x, p.z - o.z); if (d < kd) { kd = d; k = i; } }); this.marks.set(av.splice(k, 1)[0], o); }
    }
    this.lastPress = this.presser;
  }

  // ---------- contact ----------
  contacts(dt) {
    const P = this.P, b = this.b;
    for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) {
      const p = P[i], q = P[j], dx = q.x - p.x, dz = q.z - p.z, d = hyp(dx, dz), m = .72;
      if (d < m && d > 1e-4) { const k = (m - d) / d * .5; p.x -= dx * k; p.z -= dz * k; q.x += dx * k; q.z += dz * k; }
    }
    if (this.phase !== 'play') return;
    const o = this.owner;
    if (o) {
      if (!o.role) return;
      for (const p of P) if (p.team !== o.team && p.down <= 0 && p.cd <= 0 && p.trip <= 0) {
        const d = hyp(p.x - b.x, p.z - b.z);
        if (p.slide > 0) { if (d < .95) return this.rnd() < this.risk(p, o) ? this.foul(p, o) : this.steal(p, true); continue; }
        if (!p.role) { if (d < .95 && this.rnd() < 7 * dt) { this.gain(p); return this.emit('save', { p }); } continue; }
        const hum = this.human && p === this.ctrl, rate = hum ? 1.6 : (this.human && p.team === 0) ? .9 : this.lv[p.team].tackle * (o === this.ctrl && this.pressS >= 0 ? .4 : 1);   // winding up a shot shields the ball a little
        if (d < .8 && !(o.skill > 0 && o.ok) && o.own > (o.team === 0 && this.human ? this.lv[1].calm : .25) && this.rnd() < rate * dt) return !hum && this.rnd() < this.risk(p, o) ? this.foul(p, o) : this.steal(p, false);
      }
      return;
    }
    const v = hyp(b.vx, b.vy, b.vz); let best = null, bd = 1e9;
    for (const p of P) {
      if (p.cd > 0) continue;
      if (!p.role) {
        const s = Math.sign(p.dvz), dv = p.dive > 0, dz = b.z - p.z - (dv ? s * .45 : 0), dx = Math.abs(b.x - p.x);
        if (Math.abs(p.x) > HL - 8 && dx < .3 + v * dt && Math.abs(dz) < (dv ? .85 : .6) && b.y < (dv ? 1.75 : 2.25)) {
          if (v > 9 && this.shotLive) {
            if (p.beat === this.shot) continue;
            const far = Math.abs(dz) / .85;
            if (this.rnd() < clamp((v - 15) * .028 + far * .16, .03, .5) / this.lv[p.team].gk) { p.beat = this.shot; b.vx *= .8; continue; }
            this.stats[p.team].saves++; this.emit('save', { p });
            if (v < 19 && this.rnd() < .72 - far * .3) { this.gain(p); return; }
            b.vx = p.dir * (3 + this.rnd() * 5); b.vz = (Math.sign(b.z - p.z) || 1) * (4 + this.rnd() * 5); b.vy = 1 + this.rnd() * 3; p.cd = .5; this.last = p.team; this.shotLive = false; this.target = null; return;
          }
          if (this.lastP === null || this.lastP.team !== p.team || v < 5) { this.gain(p); return; }
        }
        continue;
      }
      if (p.down > .15 || p.trip > .1 || b.y > 1.5 || (b.vy > 2.2 && this.passLive && p.team !== this.last)) continue;   // a chip on its way up cannot be cut out
      const d = hyp(b.x - p.x, b.z - p.z), r = p.slide > 0 ? .95 : this.target === p ? .85 : .6;
      if (d < r && d < bd) { bd = d; best = p; }
    }
    if (!best) return;
    const mine = this.target === best || best.team === this.last;
    if (v < (mine ? 21 : 12.5) || (this.passLive && this.rnd() < 9 * dt)) return this.gain(best);
    if (bd < (this.shotLive && this.human && this.last === 0 ? .25 : .42)) {                                   // body block
      const a = Math.atan2(b.z - best.z, b.x - best.x) + this.gau() * .6; b.vx = Math.cos(a) * v * .35; b.vz = Math.sin(a) * v * .35; b.vy = 1 + this.rnd() * 2.5;
      best.cd = .25; this.last = best.team; this.lastP = best; this.shotLive = false; this.target = null; this.passLive = false; this.emit('block');
    }
  }

  step(dt, inp = { x: 0, z: 0 }) {
    const b = this.b; b.px = b.x; b.py = b.y; b.pz = b.z;
    if (this.phase === 'over') { for (const p of this.P) { p.ax = p.az = 0; this.move(p, dt); } return; }
    if (this.phase === 'kickoff') {
      for (const p of this.P) { p.px = p.x; p.pz = p.z; }
      if ((this.pt -= dt) <= 0) { this.phase = 'play'; this.emit('whistle'); } this.btn.pass = !!inp.pass; this.btn.shoot = !!inp.shoot; return;
    }
    if (this.phase === 'pen') return this.penStep(dt, inp);
    if (this.phase === 'foul') {
      for (const p of this.P) { p.ax = p.az = 0; this.move(p, dt); } b.vx *= .9; b.vz *= .9;
      if ((this.pt -= dt) <= 0) { this.owner = null; this.foulPen ? this.startPen(this.fouled.team, false) : this.freeKick(this.fouled); }
      return;
    }
    if (this.phase === 'goal') {
      this.moveBall(b, dt, true);
      const w = this.scorer;
      for (const p of this.P) { if (p.team === w.team && p.role) p === w ? this.goTo(p, w.dir * (HL - 4), Math.sign(w.z || 1) * (HW - 1.5), true) : this.goTo(p, w.x, w.z, true, 1.4); else p.ax = p.az = 0; this.move(p, dt); }
      this.contacts(dt);
      if ((this.pt -= dt) <= 0) { if (this.time >= this.length) this.finish(); else this.kickoff(this.conceder); }
      return;
    }
    this.time += dt; this.swCd -= dt; if (this.oneTwo && this.time - this.oneTwo.t > 3) this.oneTwo = null;
    if (this.owner) { this.stats[this.owner.team].poss += dt; this.owner.own += dt; }
    this.assign();
    if (this.human) {
      if (!this.owner && !this.target && this.swCd <= 0) this.autoSwitch();
      this.buttons(inp);
    }
    for (const p of this.P) if (this.human && p === this.ctrl) this.drive(p, inp); else this.ai(p, dt);
    for (const p of this.P) this.move(p, dt);
    const o = this.owner;
    if (o) {
      const hands = !o.role, k = hands ? .5 : .62 + hyp(o.vx, o.vz) * .035, f = Math.min(1, 20 * dt);
      const tx = clamp(o.x + Math.cos(o.face) * k, -HL + R, HL - R), tz = clamp(o.z + Math.sin(o.face) * k, -HW + R, HW - R);
      b.x += o.vx * dt; b.z += o.vz * dt; b.x += (tx - b.x) * f; b.z += (tz - b.z) * f; b.y += ((hands ? 1.05 : R) - b.y) * f; b.vx = o.vx; b.vz = o.vz; b.vy = 0;
    } else this.moveBall(b, dt, true);
    this.contacts(dt);
    if (!this.owner && Math.abs(b.x) > HL + R) {
      const t = b.x > 0 ? 0 : 1;
      const w = this.lastP && this.lastP.team === t ? this.lastP : this.P[t * 5 + 4];
      return this.goal(t, w);
    }
    if (this.phase === 'play' && this.time >= this.length && !(this.shotLive && !this.owner)) this.finish();
  }
  finish() { if (this.pens && this.score[0] === this.score[1]) return this.startShootout(); this.phase = 'over'; this.emit('end'); }
}
