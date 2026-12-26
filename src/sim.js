// Kick Off: match simulation. No graphics here, so it also runs in Node for balance tests.
// Metres and seconds. x = along the pitch, z = across (towards the camera), y = up. Team 0 attacks +x.
import { make as makeTac, line } from './tactics.js';
// half length and half width of the pitch; they follow the size of the match that was made last
export const PITCH = { 5: [23, 14.5], 7: [28, 17] };
export let HL = 23, HW = 14.5, FAR = 16.5;          // FAR: a kick from further out than this can never go straight in
export function setPitch(n) { [HL, HW] = PITCH[n]; FAR = HL * .72; }
export const GW = 5, GH = 2.2, R = 0.13, NET = 1.5;
const KG = 0.62, KA = 0.1, G = 9.8;             // ground drag, air drag, gravity
const CHARGE = .95;                             // seconds to full shot power
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hyp = Math.hypot;

export const LEVELS = [
  { name: 'Easy',   speed: .88, think: .42, tackle: .7,  err: 1.4, gk: .66, press: 3, fooled: .85, flair: 0, mark: 1.8, calm: 1.0, guess: .3 },
  { name: 'Normal', speed: .96, think: .28, tackle: 1.0, err: .9, gk: .81, press: 1.9, fooled: .7, flair: .05, mark: 1.2, calm: .7, guess: .42 },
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
// what each player is good at, 1 to 10; 5 is average. The keeper's defending is his goalkeeping.
export const SKILLS = ['pace', 'passing', 'shooting', 'defending'];
export const AVERAGE = [5, 5, 5, 5];
export const WEATHER = { clear: 1, day: 1, rain: .84, snow: 1.2 };       // how much the ground slows the ball
export const SPOT = 7, AREA = 7;                // penalty spot and area radius, from the goal centre

export class Match {
  constructor({ level = 1, length = 180, human = true, seed = 1, style = 1, rival = 1, pens = false, shootout = false, skills = null, weather = 'clear', practice = false, setPieces = true, tap = .5, tactics = null, size = 5 } = {}) {
    setPitch(size); this.n = size; this.L = HL; this.q = HL / 23; this.far = 0; this.orig = null;
    this.tac = [0, 1].map(t => tactics?.[t]?.at.length === size - 1 ? tactics[t] : makeTac(0, {}, size)); this.turn = { t: -1, at: -9 }; this.side = -1; this.outlet = [null, null];
    this.lv = [{ ...LEVELS[1], gk: 1 }, levelAt(level + Math.min(1, level) * (size > 5 ? .5 : .1))]; this.lv[1].gk = levelAt(level).gk; this.length = length; this.half = 1; this.human = human;
    this.s = seed >>> 0 || 1; this.style = [style, rival]; this.rival = rival; this.pens = pens; this.so = null; this.pen = null; this.oneTwo = null; this.lastPass = null; this.jobs = new Map();
    this.tap = tap; this.kg = KG * (WEATHER[weather] || 1); this.practice = practice; this.setPieces = setPieces && !practice; this.set = null; this.curl = false; this.rush = false;
    this.P = [];
    for (let t = 0; t < 2; t++) for (let r = 0; r < size; r++) this.P.push({
      id: t * size + r, team: t, role: r, dir: t ? -1 : 1, x: 0, z: 0, px: 0, pz: 0, vx: 0, vz: 0, face: t ? Math.PI : 0,
      cd: 0, slide: 0, down: 0, stam: 1, fit: 1, think: 0, ax: 0, az: 0, sp: false, dive: 0, dvz: 0, react: 0, hold: 0, kick: 0,
      wx: 0, wz: 0, wt: 0, own: 0, skill: 0, skx: 0, skz: 0, skcd: 0, burst: 0, trip: 0, tricks: 0, jump: 0, hc: 0, wall: 0, beat: -1, seen: -1, off: practice && t === 1 && r > 0 && r < size - 1,
      a: (skills?.[t]?.[r] || AVERAGE).map(v => clamp((v - 5) / 5, -1, 1.2)) });
    this.b = { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, px: 0, py: R, pz: 0, cx: 0, cz: 0, dip: 0 };
    this.score = [0, 0]; this.time = 0; this.owner = null; this.target = null; this.last = 0; this.lastP = null; this.shot = 0; this.shotLive = false;
    this.stats = [0, 1].map(() => ({ shots: 0, onTarget: 0, passes: 0, passOk: 0, tackles: 0, poss: 0, saves: 0, fouls: 0, corners: 0, headers: 0 }));
    this.ev = []; this.ctrl = human ? this.front(0) : null; this.swCd = 0; this.queue = null; this.pressT = this.pressC = -1;
    this.btn = { pass: false, shoot: false }; this.pressP = -1; this.pressS = -1; this.mode = '';
    this.pred = Array.from({ length: 26 }, () => ({ x: 0, y: 0, z: 0 }));
    this.kickoff(0); if (shootout) this.startShootout();
  }
  rnd() { let t = this.s += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  gau() { return (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.15; }
  front(t) { const at = this.tac[t].at; let k = 0; at.forEach((p, i) => { if (p[0] > at[k][0]) k = i; }); return this.P[t * this.n + k + 1]; }      // the man furthest forward
  emit(type, d = {}) { this.ev.push({ type, ...d }); }

  kickoff(team) {
    for (const p of this.P) {
      const h = p.role && this.tac[p.team].at[p.role - 1], k = h ? [Math.min(-4.6, h[0] * .7 - 4.3), h[1]] : [1 - HL, 0];
      p.x = p.px = k[0] * p.dir; p.z = p.pz = k[1] * p.dir; p.vx = p.vz = 0; p.face = p.team ? Math.PI : 0;
      p.cd = p.slide = p.down = p.dive = p.hold = p.kick = p.skill = p.burst = p.trip = p.jump = p.hc = p.wall = 0; p.stam = Math.max(p.stam, .8);
    }
    this.park(); if (this.practice) team = 0;
    const s = this.front(team); s.x = s.px = -.6 * s.dir; s.z = s.pz = 0;
    Object.assign(this.b, { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, px: 0, py: R, pz: 0, cx: 0, cz: 0, dip: 0 }); this.set = null; this.curl = false;
    this.oneTwo = this.lastPass = this.lost = null; this.owner = null; this.target = null; this.shotLive = false; this.queue = null; this.pressP = this.pressS = this.pressT = this.pressC = -1;
    this.side = team; this.turn = { t: -1, at: -9 }; this.gain(s); this.phase = 'kickoff'; this.pt = 1.3;
    if (this.human) this.ctrl = team === 0 ? s : this.front(0);
  }

  // a change: the man in this place is replaced where he stands
  sub(i, skills, fit = 1) { const p = this.P[i]; p.a = skills.map(v => clamp((v - 5) / 5, -1, 1.2)); p.fit = fit; p.stam = Math.min(p.stam + .5, .55 + .45 * fit); }
  park() { for (const p of this.P) if (p.off) { p.x = p.px = p.id * 3; p.z = p.pz = -60; p.vx = p.vz = 0; } }
  gain(p) {
    this.b.cx = this.b.cz = this.b.dip = 0; this.high = false;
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
  release(p) { this.high = this.slip = this.long = false; this.far = 0; this.orig = [this.b.x, this.b.z]; this.b.cx = this.b.cz = this.b.dip = 0; this.owner = null; p.cd = .38; p.kick = .25; this.last = p.team; this.lastP = p; }

  // ---------- ball ----------
  moveBall(b, dt, real) {
    const air = b.y > R + .02 || b.vy > .4, k = Math.exp(-(air ? KA : this.kg) * dt);
    b.vx *= k; b.vz *= k;
    if (air) { b.vy -= (G + (b.dip || 0)) * dt; b.vx += (b.cx || 0) * dt; b.vz += (b.cz || 0) * dt; }
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.y < R) { b.y = R; b.cx = b.cz = b.dip = 0; if (b.vy < -1.4) { if (real && b.vy < -2.5) this.emit('bounce', { v: -b.vy }); b.vy *= -.52; b.vx *= .86; b.vz *= .86; } else b.vy = 0; }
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
      if (Math.abs(b.x) > HL - R && !inMouth && b.vx * sx > 0) { b.cx = b.cz = 0; if (real) { this.emit('wall', { v: Math.abs(b.vx) }); if (this.setPieces && this.phase === 'play' && !this.owner && this.last === (sx > 0 ? 1 : 0) && Math.abs(b.vx) > 2.5) this.corner(sx > 0 ? 0 : 1, Math.sign(b.z) || 1); } b.x = sx * (HL - R); b.vx *= -.6; b.vz *= .85; }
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
  meet(p) {                                           // where to be for a high ball: the spot where it drops to head height
    if (!this.high || this.target !== p) return this.reach(p); let was = 0;
    for (let i = 0; i < 26; i++) { const q = this.pred[i]; if (q.y < was && q.y < 2.05) return { t: i * .1, x: q.x, z: q.z }; was = q.y; } return this.reach(p);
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
      const d = hyp(tx - b.x, tz - b.z), end = through ? 4.5 : 6.5; v0 = Math.min(this.kg * d + end, 24);
      const t = Math.log(v0 / Math.max(.8, v0 - this.kg * d)) / this.kg;
      tx = m.x + m.vx * t * .75; tz = m.z + m.vz * t * .75;
      if (through) tx += p.dir * (3 + d * .16);
      tx = clamp(tx, -HL + 1, HL - 1.5); tz = clamp(tz, -HW + .8, HW - .8);
    }
    const a = Math.atan2(tz - b.z, tx - b.x) + this.gau() * .045 * err * (1 - p.a[1] * .55), held = p.role === 0;
    const blocked = (through || (this.human && p === this.ctrl)) && this.lane(b.x, b.z, tx, tz, p.team) < -.3, d = hyp(tx - b.x, tz - b.z);
    this.release(p); this.target = m; this.passLive = true; p.face = a;
    if (held) { b.y = Math.max(b.y, .5); }
    if ((blocked && d > 7) || (held && d > 13)) { const vh = 13, t = d / vh; b.vx = Math.cos(a) * vh; b.vz = Math.sin(a) * vh; b.vy = G * t * .46; b.y = Math.max(b.y, R + .05); }
    else { b.vx = Math.cos(a) * v0; b.vz = Math.sin(a) * v0; b.vy = held ? 1 : 0; }
    this.stats[p.team].passes++; this.emit('kick', { v: v0, p });
    if (this.human && m.team === 0) { this.ctrl = m; this.swCd = .4; }
  }
  shoot(p, pow, aim, err = 1, { v: fast = 0, how = 'foot', curl = false, dip = 0 } = {}) {                       // aim -1..1 across the goal, or null to let the game choose
    if (aim === null) {                               // no corner chosen: go for the side the keeper leaves open
      const k = this.P[(1 - p.team) * this.n]; aim = (Math.abs(k.z) > .25 ? -Math.sign(k.z) : -Math.sign(p.z) || (this.rnd() < .5 ? 1 : -1)) * .8;
    }
    const b = this.b, gx = p.dir * HL, press = clamp(1.6 - this.open(p.x, p.z, p.team), 0, 1.2);
    const tz0 = clamp(aim, -1, 1) * (GW / 2 - .4), d = hyp(gx - b.x, tz0 - b.z);
    const wild = err * (1 - p.a[2] * .4) * (.26 + d * .052 + press * .3 + Math.max(0, pow - .8) * 2.2);
    const tz = tz0 + this.gau() * wild, v = fast || (15.5 + 11.5 * pow + p.a[2] * 1.3) * (curl ? .94 : 1), t = d / (v * .95);
    const h = .25 + pow * 1.4 + this.gau() * wild * .55 + Math.max(0, pow - .92) * 6;
    const a = Math.atan2(tz - b.z, gx - b.x);
    this.release(p); this.target = null; this.passLive = false; p.face = a;
    b.y = Math.max(b.y, R + .02); b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v; b.vy = (Math.max(.1, h) - b.y + .5 * (G + dip) * t * t) / t; b.dip = dip;
    if (curl) { const k = -(Math.sign(tz) || 1) * (9 + p.a[2] * 1.5); b.cz = k; b.vz -= .5 * k * t; }      // starts outside the post and bends back in
    this.far = clamp((hyp(gx - b.x, b.z) - 11) / (FAR - 11), 0, 1);      // from far out the keeper sees it coming
    this.shot++; this.shotLive = true; this.stats[p.team].shots++;
    if (Math.abs(tz) < GW / 2 && h < GH) this.stats[p.team].onTarget++;
    this.emit('shot', { v, p, how, curl });
  }
  // a ball into space that a runner can win. ax, az: where the user points. lob: over the defence. Looks at who gets there first
  pickThrough(p, ax, az, lob = false) {
    const b = this.b; let best = null;
    for (const m of this.P) if (m.team === p.team && m !== p && m.role && !m.off && m.down <= 0) for (const lead of [2.5, 4.5, 7, 9.5, 12.5]) {
      let rx = p.dir, rz = clamp(m.vz * .12 - (m.x * p.dir > HL * .35 ? m.z * .05 : 0), -.7, .7); const rl = hyp(rx, rz); rx /= rl; rz /= rl;
      const x = clamp(m.x + rx * lead, -HL + 1.5, HL - 2.5), z = clamp(m.z + rz * lead, -HW + 1.2, HW - 1.2), d = hyp(x - b.x, z - b.z), run = hyp(x - m.x, z - m.z); if (d < 4 || run < 1.5) continue;
      const tr = run / (6.9 * this.spd(m)) + .2 - clamp(m.vx * p.dir * .03, -.1, .18), c = ((x - p.x) * ax + (z - p.z) * az) / (hyp(x - p.x, z - p.z) || 1); if (c < .1) continue;      // never back the way he came
      for (const up of lob ? [1] : [0, 1]) {
        if (d > (up ? 34 : 27) || up && d < 9) continue; let v = 0, t = 0;
        if (up) { if (lead > 9 || rx * (x - b.x) < 0 && d < 12) continue; t = clamp(Math.max(d / 11, tr), 1.05, 2.4); v = d * KA / (1 - Math.exp(-KA * t)); }
        else for (const end of [7, 4.8, 3]) { v = Math.min(24, this.kg * d + end); t = Math.log(v / Math.max(.8, v - this.kg * d)) / this.kg; if (t >= tr - .08) break; }
        const when = Math.max(t, tr); let race = 1; for (const o of this.P) if (o.team !== p.team && !o.off && o.down <= 0) race = Math.min(race, (hyp(o.x - x, o.z - z) - .7) / (6.6 * this.spd(o)) + .22 - when);
        const s = c * 3 + clamp(race, -.9, .6) * 1.7 + (up ? (lob ? 0 : -.75) : clamp(this.lane(b.x, b.z, x, z, p.team, v * .8), -1.5, .7) * 1.2) + clamp((x - p.x) * p.dir * .04, -.5, .6) - Math.max(0, tr - t - .15) * 1.2;
        if (!best || s > best.s) best = { m, x, z, v, t, up, s };
      }
    }
    return best;
  }
  throughBall(p, q, err = 1) {
    if (q.up) err *= 2.4;                             // a lofted ball over the defence is harder to weigh
    const b = this.b, a = Math.atan2(q.z - b.z, q.x - b.x) + this.gau() * .035 * err * (1 - p.a[1] * .5), v = q.v * (1 + this.gau() * .03 * err); this.release(p); this.slip = true; this.target = q.m; this.passLive = true; p.face = a;
    b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v; b.y = Math.max(b.y, R + (q.up ? .05 : 0)); b.vy = q.up ? (R - b.y + .5 * G * q.t * q.t) / q.t : 0;
    this.stats[p.team].passes++; this.emit('kick', { v: q.up ? 14 : 11, p, through: true, up: !!q.up }); if (this.human && q.m.team === 0) { this.ctrl = q.m; this.swCd = 1.1; }
  }
  // who gets a cross or a long ball: men in the area first when the user points that way. far: the farthest one
  pickLong(p, ax, az, far = false) {
    let best = null, bs = -1e9; const near = p.x * p.dir > HL * .2;
    for (const m of this.P) if (m.team === p.team && m !== p && m.role && !m.off) {
      const dx = m.x - p.x, dz = m.z - p.z, d = hyp(dx, dz) || 1; if (d < 5.5) continue; const box = near && hyp(p.dir * HL - m.x, m.z) < 11 * this.q;
      const s = (dx * ax + dz * az) / d * 3 + Math.min(3.5, this.open(m.x, m.z, p.team)) * .3 + (box ? 1.1 + m.a[2] * .2 : 0) + (far ? d * .07 : -Math.abs(d - 15) * .03) - Math.max(0, d - 36) * .3; if (s > bs) { bs = s; best = m; }
    }
    return best;
  }
  // a high ball: at head height near the goal, at the feet of a teammate anywhere else
  cross(p, m, err = 1) {
    const b = this.b, head = hyp(p.dir * HL - m.x, m.z) < 12 * this.q, hy = head ? 1.72 : .35; let t = 1, x = m.x, z = m.z, d = 1; for (let i = 0; i < 4; i++) { x = clamp(m.x + m.vx * t * .8, -HL + 2, HL - 2.2); z = clamp(m.z + m.vz * t * .8, -HW + 2, HW - 2); d = hyp(x - b.x, z - b.z); t = clamp(d / 13.5, .8, head ? 1.7 : 2.2); }
    const a = Math.atan2(z - b.z, x - b.x) + this.gau() * .035 * err * (1 - p.a[1] * .5), v = d * KA / (1 - Math.exp(-KA * t)) * (1 + this.gau() * .03 * err);
    this.release(p); this.high = head; this.long = true; this.target = m; this.passLive = true; p.face = a; b.y = Math.max(b.y, R + .05); b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v; b.vy = (hy - b.y + .5 * G * t * t) / t;
    this.stats[p.team].passes++; this.emit('kick', { v: 16, p, cross: true, head }); if (this.human && m.team === 0) { this.ctrl = m; this.swCd = 1.2; }
  }
  boxMate(p, az = 0) {                                // the best man to aim a cross at
    let best = null, bs = -1e9; for (const m of this.P) if (m.team === p.team && m !== p && m.role) { const d = hyp(p.dir * HL - m.x, m.z); if (d > 11 * this.q) continue; const s = Math.min(3, this.open(m.x, m.z, p.team)) * .5 - d * .12 + az * m.z * .12 + m.a[2] * .3; if (s > bs) { bs = s; best = m; } } return best;
  }
  // a ball in the air: head it or volley it
  aerial() {
    const b = this.b, v = hyp(b.vx, b.vz); if (this.owner || b.y < .5 || b.y > 2.42 || v > 24) return false; let best = null, bs = -1e9;
    for (const p of this.P) {
      if (!p.role || p.off || this.practice && p.team || p.cd > 0 || p.hc > 0 || p.down > .1 || p.trip > .1 || p.slide > 0) continue; const d = hyp(b.x - p.x, b.z - p.z); if (d > .78) continue;
      const own = this.last === p.team, user = this.human && p === this.ctrl, high = b.y > 1.38; if (!own && b.vy > 2.2) continue;
      const dg = hyp(p.dir * HL - p.x, p.z), back = hyp(-p.dir * HL - p.x, p.z), shot = user ? this.pressS >= 0 || this.queue?.k === 'shoot' : own && dg < (high ? 9.5 : 10) && Math.abs(p.z) < 8, feed = user && (this.pressP >= 0 || this.queue?.k === 'pass');
      let act = shot ? 'shot' : feed && high ? 'pass' : null;
      if (!act && high && !user) act = own ? (this.target === p && b.vy < 0 && b.y > 1.5 ? null : 'pass') : 'clear'; if (!act && high && user && !own && back < 9) act = 'clear';
      if (!act) continue; if (!user && !own && this.rnd() > .55 + p.a[3] * .2) { p.hc = .6; continue; } if (!user && !high && this.rnd() > .5) { p.hc = .5; continue; }
      const s = this.rnd() + (user ? .5 : 0) + (this.target === p ? .35 : 0) + p.a[3] * .15 - d * .4; if (s > bs) { bs = s; best = { p, act, high, user }; }
    }
    if (!best) return false; const { p, act, high, user } = best, q = this.queue; for (const o of this.P) if (o !== p && hyp(o.x - p.x, o.z - p.z) < 1.4) o.hc = .5;
    p.hc = .7; if (high) { p.jump = .42; this.stats[p.team].headers++; }
    if (act === 'shot') {
      const pow = user ? (this.pressS >= 0 ? clamp((this.time - this.pressS) / CHARGE, .3, .85) : clamp(q.pow, .3, .85)) : .3 + this.rnd() * .4, az = user ? this.aimZ ?? null : Math.sign(this.rnd() - .5) * (.5 + this.rnd() * .5), L = user ? .62 : this.lv[p.team].err; this.pressS = -1; this.queue = null;
      high ? this.shoot(p, pow * .55, az, L * 1.05, { v: 13.5 + pow * 5 + p.a[2], how: 'head' }) : this.shoot(p, pow, az, L * 1.35, { v: 19 + pow * 8, how: 'volley' });
    } else {
      let m = null; if (act === 'pass') { this.pressP = -1; this.queue = null; m = this.pickMate(p, user ? this.aimX ?? p.dir : p.dir, user ? this.aimZ ?? 0 : 0); }
      this.release(p); const a = m ? Math.atan2(m.z - p.z, m.x - p.x) : Math.atan2(Math.sign(p.z || this.rnd() - .5) * (.4 + this.rnd()), p.dir), sp = m ? clamp(hyp(m.x - p.x, m.z - p.z) * 1.1, 6, 12) : 9 + this.rnd() * 4;
      b.vx = Math.cos(a) * sp; b.vz = Math.sin(a) * sp; b.vy = m ? 1.2 : 4 + this.rnd() * 2; this.target = m; this.passLive = !!m; this.shotLive = false; this.emit('kick', { v: 8, p, head: high }); if (this.human && m && m.team === 0) { this.ctrl = m; this.swCd = .5; }
    }
    return true;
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
    if (this.rnd() < .62 + p.a[3] * .15) { p.slide = Math.min(p.slide, .08); this.gain(p); }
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
    const dg = hyp(o.dir * HL - o.x, o.z); this.set = !pen && this.setPieces && dg < 17 * this.q ? { kind: 'fk', team: o.team, x: clamp(o.x, -HL + 4, HL - 4), z: clamp(o.z, -HW + 2.5, HW - 2.5) } : null;
    this.oneTwo = null; this.fouled = o; this.phase = 'foul'; this.pt = 1.5; this.foulPen = pen; this.queue = null; this.pressP = this.pressS = this.pressT = this.pressC = -1;
    this.emit('foul', { p, pen, set: !!this.set });
  }
  corner(team, side) { this.stats[team].corners++; this.set = { kind: 'corner', team, side }; this.phase = 'foul'; this.pt = 1.2; this.foulPen = false; this.oneTwo = null; this.queue = null; this.pressP = this.pressS = this.pressT = this.pressC = -1; this.emit('corner', { team }); }
  // corners and free kicks near goal: everyone takes his place, the taker waits for the user (or shoots by himself after a while)
  placeSet() {
    const q = this.set, t = q.team, d = t ? -1 : 1, gx = d * HL, b = this.b, put = (p, x, z, f) => { p.x = p.px = clamp(x, -HL + .5, HL - .5); p.z = p.pz = clamp(z, -HW + .5, HW - .5); if (f !== undefined) p.face = f; }, N = this.n, A = this.P.slice(t * N + 1, t * N + N), D = this.P.slice((1 - t) * N + 1, (1 - t) * N + N), gk = this.P[(1 - t) * N], big = N > 5;
    for (const p of this.P) { p.vx = p.vz = p.ax = p.az = 0; p.cd = p.slide = p.down = p.dive = p.kick = p.skill = p.trip = p.jump = p.hc = p.wall = 0; }
    let tk, spots;
    if (q.kind === 'corner') { tk = [...A].sort((x, y) => y.a[1] - x.a[1] || (x.role === (q.side * d > 0 ? 3 : 2) ? -1 : 1))[0]; b.x = d * (HL - .5); b.z = q.side * (HW - .5); put(tk, d * (HL - .75), q.side * (HW - .35) , Math.atan2(-q.side, -d * .35)); tk.z = tk.pz = q.side * (HW - .4); b.z = q.side * (HW - 1); spots = [[3.2, q.side * .8], [5, -q.side * 2.2], [8.5, q.side * 3], [10.5, -q.side * 4.5], [HL + 4, 0]]; put(gk, gx - d * .7, q.side * .4); }
    else { tk = [...A].sort((x, y) => y.a[2] - x.a[2])[0]; b.x = q.x; b.z = q.z; const a = Math.atan2(-q.z, gx - q.x); put(tk, q.x - Math.cos(a) * 1.8 - Math.sin(a) * .5, q.z - Math.sin(a) * 1.8 + Math.cos(a) * .5, a); spots = [[4.5, -4], [4.5, 4], [9, q.z > 0 ? -5 : 5], [11.5, q.z > 0 ? 6 : -6], [HL + 4, 0]]; const near = (Math.sign(q.z) || 1) * 1.6, w = Math.atan2(near - q.z, gx - q.x), W = D.splice(1, big ? 3 : 2); W.forEach((p, i) => { const o = (i - (W.length - 1) / 2) * .56; put(p, q.x + Math.cos(w) * 4.3 - Math.sin(w) * o, q.z + Math.sin(w) * 4.3 + Math.cos(w) * o, w + Math.PI); p.wall = 1; }); put(gk, gx - d * .6, -near * .3); }
    A.filter(p => p !== tk).forEach((p, i) => { const [o, z] = spots[i]; put(p, gx - d * o, z, d > 0 ? 0 : Math.PI); p.wx = p.x; p.wz = p.z; p.wt = .4; });
    D.forEach((p, i) => { const [o, z] = spots[i] || [11, 0]; put(p, gx - d * (o - .75), z + (z > 0 ? -.55 : .55), d > 0 ? Math.PI : 0); });
    this.park(); b.px = b.x; b.pz = b.z; b.y = b.py = R; b.vx = b.vy = b.vz = 0; this.owner = this.target = null; this.last = t; this.phase = 'set'; q.t = 0; q.tk = tk; q.hold = -1; q.curl = false; q.wait = 1 + this.rnd() * .7;
    if (this.human) this.ctrl = t === 0 ? tk : D[D.length - 1] || this.front(0); this.emit('set', { kind: q.kind, team: t });
  }
  setStep(dt, inp) {
    const q = this.set, p = q.tk, me = this.human && q.team === 0, m = hyp(inp.x || 0, inp.z || 0), az = m > .25 ? inp.z / m : 0; q.t += dt; for (const o of this.P) { o.px = o.x; o.pz = o.z; }
    if (q.go === undefined) {
      if (me) {
        if (inp.shoot && !this.btn.shoot && q.t > .25) q.hold = 0; else if (q.hold >= 0) { q.hold += dt; q.curl ||= !!inp.curl; }
        if (q.hold >= 0 && (!inp.shoot || q.hold > CHARGE + .1)) { q.go = 0; q.act = q.kind === 'corner' ? 'cross' : 'shot'; q.pow = clamp(q.hold / CHARGE, .15, 1); q.aim = m > .25 ? clamp((q.kind === 'corner' ? az : inp.z / m) * 1.15, -1, 1) : null; q.hold = -1; }
        else if (inp.pass && !this.btn.pass && q.t > .25) { q.go = 0; q.act = 'pass'; q.ax = m > .25 ? inp.x / m : Math.cos(p.face); q.az = m > .25 ? az : Math.sin(p.face); }
        else if (q.t > 12) { q.go = 0; q.act = q.kind === 'corner' ? 'cross' : 'shot'; q.pow = .5; q.aim = null; }
      } else if (q.t > q.wait) { q.go = 0; q.act = q.kind === 'corner' ? (this.rnd() < .8 ? 'cross' : 'pass') : this.rnd() < .75 ? 'shot' : 'pass'; q.pow = .35 + this.rnd() * .4; q.aim = (this.rnd() < .5 ? -1 : 1) * (.5 + this.rnd() * .5); q.curl = this.rnd() < .6; q.ax = p.dir * .3; q.az = -Math.sign(p.z || 1); }
    } else {                                          // run-up
      const b = this.b, T = q.kind === 'corner' ? .22 : .42, dx = b.x - p.x, dz = b.z - p.z, d = hyp(dx, dz) || 1; q.go += dt; if (d > .5) { const v = Math.min(6, (d - .4) / Math.max(.03, T - q.go)); p.vx = dx / d * v; p.vz = dz / d * v; p.x += p.vx * dt; p.z += p.vz * dt; p.face = Math.atan2(dz, dx); }
      if (q.go >= T) {
        const L = me ? .6 : this.lv[q.team].err, corner = q.kind === 'corner'; this.set = null; this.phase = 'play'; p.vx = p.vz = 0; this.predict(); this.swCd = .6; this.queue = null; this.pressS = this.pressP = -1; this.btn.shoot = !!inp.shoot; this.btn.pass = !!inp.pass;
        const mt = q.act === 'cross' ? this.boxMate(p, (q.aim || 0) * 2) : q.act === 'pass' ? this.pickMate(p, q.ax, q.az) : null;
        if (q.act === 'cross' && mt) this.cross(p, mt, L); else if (q.act === 'shot') this.shoot(p, Math.min(q.pow, .95), q.aim, L * .85, { curl: q.curl, dip: q.curl ? 15 : 7 }); else this.pass(p, mt || this.P.find(o => o.team === q.team && o.role && o !== p), false, L);
        if (corner) p.cd = .6; return;
      }
    }
    this.btn.shoot = !!inp.shoot; this.btn.pass = !!inp.pass;
  }
  freeKick(o) {                                       // quick restart: the fouled player keeps the ball, opponents back off
    for (const p of this.P) { p.down = p.slide = 0; if (p.team !== o.team && p.role) { const dx = p.x - o.x, dz = p.z - o.z, d = hyp(dx, dz) || 1; if (d < 4.5) { p.x = clamp(o.x + dx / d * 4.5, -HL + 1, HL - 1); p.z = clamp(o.z + dz / d * 4.5, -HW + 1, HW - 1); } } }
    this.gain(o); this.phase = 'play'; this.emit('whistle');
  }

  // ---------- penalties ----------
  startPen(team, so) {
    const dir = team ? -1 : 1, n = so ? this.so.kicks[team].length : 0, tk = so ? this.P[team * this.n + this.n - 1 - n % (this.n - 1)] : this.fouled?.role ? this.fouled : this.front(team), gk = this.P[(1 - team) * this.n], gx = dir * HL;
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
        const lv = this.lv[q.team], wild = (me ? .16 : .3 * lv.err) * (1 - q.tk.a[2] * .4) + Math.max(0, q.pow - .8) * 1.7, tz = q.side * (GW / 2 - .42) + this.gau() * wild, h = .3 + q.pow * 1.35 + this.gau() * wild * .4 + Math.max(0, q.pow - .92) * 6, v = (me ? 17 : 14.5) + 9 * q.pow, d = hyp(SPOT, tz), t = d / v, a = Math.atan2(tz, q.dir * SPOT);
        b.y = R + .02; b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v; b.vy = (Math.max(.12, h) - b.y + .5 * G * t * t) / t;
        q.tk.vx = 0; q.tk.kick = .25; q.st = 'fly'; q.t = 0; this.last = q.team; this.lastP = q.tk; this.emit('shot', { v, p: q.tk });
        if (!q.so) this.stats[q.team].shots++, this.stats[q.team].onTarget += Math.abs(tz) < GW / 2 && h < GH ? 1 : 0;
        if (!keep) { const right = this.rnd() < this.lv[1 - q.team].guess * (1 + q.gk.a[3] * .25), s = Math.abs(q.side) < .3 ? 0 : Math.sign(q.side); q.go = right ? s : s ? (this.rnd() < .3 ? 0 : -s) : (this.rnd() < .5 ? 1 : -1); q.wait = .06 + this.rnd() * .06; }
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
    const lp = this.lastPass, quick = lp && t - lp.t < this.tap && !this.owner && this.target === lp.to;
    if (inp.pass && !this.btn.pass) { if (quick) { this.oneTwo = { from: lp.from, to: lp.to, t }; this.lost = this.rnd() < this.lv[1].fooled + .1 ? { p: lp.from, t: t + 1.7 } : null; this.lastPass = null; this.ctrl = lp.from; this.swCd = 1; let o = null, od = 3.5; for (const e of this.P) if (e.team && e.role) { const d = hyp(e.x - lp.from.x, e.z - lp.from.z); if (d < od) { od = d; o = e; } } if (o && this.rnd() < this.lv[1].fooled) o.trip = .5;       // his marker watches the ball
        this.emit('onetwo', { p: lp.from }); } else if (attack) this.pressP = t; else { this.predict(); this.autoSwitch(true); } }
    if (inp.shoot && !this.btn.shoot) { if (attack) this.pressS = t; else this.lunge(c); }
    const m = hyp(inp.x, inp.z), ax = m > .25 ? inp.x / m : Math.cos(c.face), az = m > .25 ? inp.z / m : Math.sin(c.face);
    if (inp.skill && !this.btn.skill && this.owner === c) this.trick(c, m > .25 ? ax : 0, m > .25 ? az : 0);
    this.btn.skill = inp.skill; this.rush = !attack && !!inp.skill; this.aimZ = m > .25 && Math.abs(inp.z / m) > .3 ? inp.z / m * 1.15 : null; this.aimX = m > .25 ? inp.x / m : null;
    if (this.pressS >= 0) this.curl ||= !!inp.curl;
    if (!attack) { this.pressP = this.pressS = this.pressT = this.pressC = -1; }
    else { if (inp.through && !this.btn.through) this.pressT = t; if (inp.cross && !this.btn.cross) this.pressC = t; }
    for (const [k, key, w] of [['pressT', 'through', 'thru'], ['pressC', 'cross', 'cross']]) if (this[k] >= 0 && (!inp[key] || t - this[k] > .4)) { this.queue = { k: w, long: t - this[k] > .22, ax, az, t }; this[k] = -1; }
    this.btn.through = !!inp.through; this.btn.cross = !!inp.cross;
    if (this.pressP >= 0 && (!inp.pass || t - this.pressP > .45)) { this.queue = { k: 'pass', through: t - this.pressP > .24, ax, az, t }; this.pressP = -1; }
    if (this.pressS >= 0 && (!inp.shoot || t - this.pressS > CHARGE + .1)) { this.queue = { k: 'shoot', pow: clamp((t - this.pressS) / CHARGE, .12, 1), aim: m > .25 && Math.abs(inp.z / m) > .3 ? inp.z / m * 1.15 : null, t, curl: this.curl }; this.pressS = -1; this.curl = false; }
    this.btn.pass = inp.pass; this.btn.shoot = inp.shoot;
    const q = this.queue;
    if (q) {
      if (t - q.t > .9) this.queue = null;
      else if (this.owner === c && c.own > .03) { this.queue = null; if (q.k === 'thru') { const w = q.long && this.pickThrough(c, q.ax, q.az, true) || this.pickThrough(c, q.ax, q.az); if (w) this.throughBall(c, w, .55); else { const mt = this.pickMate(c, q.ax, q.az); if (mt) this.pass(c, mt, true, .5); } } else if (q.k === 'cross') { const mt = this.pickLong(c, q.ax, q.az, q.long); if (mt) this.cross(c, mt, .7); } else if (q.k === 'pass') { const box = q.through && c.x > HL - 13 && Math.abs(c.z) > 6.5 && this.boxMate(c, q.az), mt = this.pickMate(c, q.ax, q.az); if (box) this.cross(c, box, .7); else if (mt) { this.pass(c, mt, q.through, .5); if (mt !== c) this.lastPass = { from: c, to: mt, t }; } } else this.shoot(c, q.pow, q.aim, .55, { curl: q.curl }); }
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
        if (lob) { t = clamp(d / 9.5, .95, 1.4); v = d / t; } else { v = Math.min(23, this.kg * d + 6); t = Math.log(v / Math.max(1, v - this.kg * d)) / this.kg; }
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
  get charge() { return this.set && this.phase === 'set' ? clamp(Math.max(0, this.set.hold) / CHARGE, 0, 1) : this.pen ? clamp(Math.max(0, this.pen.hold) / CHARGE, 0, 1) : this.pressS >= 0 ? clamp((this.time - this.pressS) / CHARGE, 0, 1) : 0; }
  drive(p, inp) {
    const m = Math.min(1, hyp(inp.x, inp.z)); let dx = inp.x, dz = inp.z, mag = m;
    if (!this.owner && this.oneTwo?.from !== p && (this.target === p || (m < .2 && this.last === 0))) {    // help the receiver meet the ball
      const r = this.meet(p), ex = r.x - p.x, ez = r.z - p.z, d = hyp(ex, ez) || 1, w = this.target === p ? .85 : .6;
      dx = ex / d * w + dx * (1 - w); dz = ez / d * w + dz * (1 - w); mag = d < .25 ? 0 : 1;
    }
    if (this.oneTwo && this.oneTwo.from === p && m < .25) { const d = hyp(p.dir * HL - p.x, p.z) || 1; dx = (p.dir * HL - p.x) / d; dz = -p.z * .5 / d; mag = 1; }
    this.go(p, dx, dz, mag, inp.sprint || this.target === p || this.oneTwo?.from === p);
  }

  // ---------- movement ----------
  go(p, dx, dz, mag, sprint) { const d = hyp(dx, dz) || 1; p.ax = dx / d * mag; p.az = dz / d * mag; p.sp = sprint; }
  goTo(p, x, z, sprint, stop = .35) { const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz); this.go(p, dx, dz, d < stop ? 0 : Math.min(1, d / 1.4), sprint && d > 1.5); }
  move(p, dt) {
    if (p.off) return;
    p.px = p.x; p.pz = p.z;
    for (const k of ['cd', 'down', 'react', 'kick', 'skcd', 'burst', 'trip', 'jump', 'hc', 'wall']) if (p[k] > 0) p[k] -= dt;
    if (p.dive > 0) { p.dive -= dt; p.z += p.dvz * dt; p.dvz *= 1 - 2.2 * dt; if (p.dive <= 0) p.down = .35; }
    else if (p.skill > 0 && this.owner === p) {
      p.skill -= dt; p.vx = p.skx * 7.4; p.vz = p.skz * 7.4; p.x += p.vx * dt; p.z += p.vz * dt;
      if (p.back) { p.face += Math.PI / .3 * dt; } if (p.skill <= 0) { p.burst = p.ok ? .9 : .3; if (p.back) p.face = Math.atan2(p.skz, p.skx); }
    }
    else if (p.slide > 0) { p.slide -= dt; const k = 1 - 1.6 * dt; p.vx *= k; p.vz *= k; p.x += p.vx * dt; p.z += p.vz * dt; if (p.slide <= 0) p.down = .42; }
    else {
      const help = this.owner && this.owner !== p && this.owner.team === p.team ? 1.08 : 1, run = p.sp && p.stam > .05 && hyp(p.ax, p.az) > .5;
      const off = p !== this.ctrl && this.owner !== p;                   // runs without the ball cost less, or nobody could mark and break for a whole match
      p.stam = clamp(p.stam + (run ? off ? this.human && p.team ? -.1 : this.tac[p.team].press === 2 ? -.11 : -.07 : -.12 : .06 + (off && !(this.human && p.team) ? .1 : .06) * p.fit) * dt, 0, .55 + .45 * p.fit);
      if (this.phase === 'play') p.fit = Math.max(.25, p.fit - dt / this.length * (p.role ? [.9, 1, 2.1][this.tac[p.team].press] : .3) * (.26 + .5 * (hyp(p.vx, p.vz) / 7) ** 2));      // tiring over the whole match
      let v = (run ? 7.3 : 5.3) * (1 + p.a[0] * .055) * (.93 + .07 * p.fit) * help * this.spd(p) * (this.owner === p ? .9 : 1);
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
      if (this.target === p || this.chaser[p.team] === p) { const r = this.meet(p); return this.goTo(p, r.x, r.z, true, .1); }
      return this.last === p.team ? this.support(p, dt) : this.defend(p);
    }
    return own.team === p.team ? this.support(p, dt) : this.defend(p);
  }
  home(p) {
    const T = this.tac[p.team], S = STYLES[this.style[p.team]], h = T.at[p.role - 1], att = (this.owner ? this.owner.team : this.last) === p.team, bx = this.b.x * p.dir, W = [.78, 1, 1.18][T.width], du = T.duty[p.role - 1] - 1;
    if (att) return [clamp(h[0] + bx * .62 + 3.5 + S.push + du * 3, -HL + 3, HL - 3.5) * p.dir, clamp(h[1] * 1.08 * W, -HW + 1.5, HW - 1.5) * p.dir + this.b.z * .12];
    let x = h[0] * .8 + bx * .62 - 4 + S.line + (T.press - 1) * 3 + du;            // without the ball: closer together, and behind it
    if (p !== this.outlet[p.team]) x = Math.min(x, bx - (T.press === 2 ? -1 : 2));
    return [clamp(x, -HL + 3, HL - 3.5) * p.dir, h[1] * p.dir * .72 + this.b.z * .32];
  }
  support(p, dt) {                                    // offer a pass: one short, one wide, one or two running ahead
    const b = this.b, S = STYLES[this.style[p.team]], T = this.tac[p.team], h = T.at[p.role - 1], brk = this.breaking(p.team); p.wt -= dt;
    const shut = p.wt < .22 && this.lane(b.x, b.z, p.wx, p.wz, p.team) < .1, job = this.jobs.get(p) || 'hold', ahead = job === 'run' || job === 'run2';
    if (p.wt <= 0 || shut || this.lastJob?.get(p) !== this.jobs.get(p)) {
      p.wt = (this.human && p.team ? .32 : .24) + this.rnd() * .2; const d = p.dir, W = [.72, 1, 1.2][T.width], own = Math.abs(h[1]) > 3 ? Math.sign(h[1]) * d : 0;
      const side = Math.abs(p.z - b.z) > 1 ? Math.sign(p.z - b.z) : -Math.sign(b.z) || 1; let hx, hz;
      if (job === 'short') { const w = 6.5 * W; hx = b.x - S.back * d; hz = b.z + (Math.abs(b.z + side * w) > HW - 1.5 ? -side : side) * w; }
      else if (job === 'wide') { hx = b.x + (brk ? 7 : 4.5 + S.push * .7) * d; hz = (this.n > 5 && own || (Math.abs(b.z) > 3 ? -Math.sign(b.z) : own || side)) * 9.5 * W * this.q; }
      else if (job === 'hold') { [hx, hz] = this.home(p); hx = Math.min(hx * d, b.x * d - 4) * d; }
      else { const lane = own || side, far = (brk ? 11 : S.run * (T.build === 0 ? .7 : 1)) * this.q; hx = b.x + far * d; hz = job === 'run2' ? -(this.ahead?.[p.team] || lane) * 7 * W * this.q : b.z * .3 + lane * (brk ? 5.5 : 3.8) * W; }
      hx = clamp(hx, -HL + 3, HL - 3.5); hz = clamp(hz, -HW + 1.5, HW - 1.5); let bs = -1e9, wx = hx, wz = hz;
      const mine = !(this.human && p.team), lead = mine ? .25 : 0, tries = mine ? 34 : 22;      // where the rivals will be, not where they are
      const gap = (x, z) => { let m = 9; for (const o of this.P) if (o.team !== p.team) m = Math.min(m, hyp(o.x + o.vx * lead - x, o.z + o.vz * lead - z)); return m; };
      for (let i = 0; i < tries; i++) {
        const x = i === 0 ? hx : i === 1 ? p.wx : clamp(hx + (this.rnd() - .5) * 12, -HL + 2, HL - 2.5), z = i === 0 ? hz : i === 1 ? p.wz : clamp(hz + (this.rnd() - .5) * 11, -HW + 1.2, HW - 1.2);
        const db = hyp(x - b.x, z - b.z);
        let s = Math.min(4.5, gap(x, z)) * .6 + clamp(this.lane(b.x, b.z, x, z, p.team), -1, 1.2) * 1.7 - hyp(x - hx, z - hz) * .1 - hyp(x - p.x, z - p.z) * (brk && ahead ? .02 : .07) - Math.max(0, 5 - db) * .5 - Math.max(0, db - 16) * .2 + (i === 1 ? .25 : 0);
        if (ahead || job === 'wide') s += clamp((x - b.x) * d - (ahead ? 4 : 2), -7, ahead ? 4 : 0) * (brk ? .25 : 0);
        for (const m of this.P) if (m.team === p.team && m !== p && m.role && m !== this.owner) s -= Math.max(0, 5.5 - hyp(m.wx - x, m.wz - z)) * .3;
        if (s > bs) { bs = s; wx = x; wz = z; }
      }
      p.wx = wx; p.wz = wz; if (job === 'run') (this.ahead ||= [1, 1])[p.team] = Math.sign(wz - b.z * .3) || 1;
    }
    this.goTo(p, p.wx, p.wz, p.stam > (brk && ahead ? .06 : .2) && hyp(p.wx - p.x, p.wz - p.z) > 2, .4);
  }
  breaking(t) { return this.turn.t === t && this.time < this.turn.at + [0, 1.6, 4][this.tac[t].build]; }        // the seconds after winning the ball
  defend(p) {
    if (this.slip && !this.owner && this.target && this.target.team !== p.team && p !== this.chaser[p.team] && (this.marks.get(p) === this.target || hyp(p.x - this.target.x, p.z - this.target.z) < 4)) { const r = this.reach(this.target); return this.goTo(p, r.x - p.dir * 1.2, r.z * .94, true, .3); }      // go with the runner, goal side
    const b = this.b, L = this.lv[p.team], T = this.tac[p.team], gx = -p.dir * HL, o = this.owner;
    if (this.presser[p.team] === p && o && o.role) {
      const dg = hyp(gx - o.x, o.z) || 1, d = hyp(b.x - p.x, b.z - p.z), helper = this.human && p.team === 0;
      const fresh = p.team === 1 && this.human && o.own < L.calm;
      const gap = helper ? STYLES[this.style[0]].gap * [1.15, 1, .6][T.press] : fresh ? 2.6 : d > 4 ? .7 : .25 * L.press;
      this.goTo(p, b.x + o.vx * .22 + (gx - o.x) / dg * gap, b.z + o.vz * .22 - o.z / dg * gap, d > 2.2 || hyp(o.vx, o.vz) > 5, .1);
      const careful = this.behind(p, o) ? (this.inArea(b.x, b.z, -p.dir) ? .2 : .5) : 1;
      if (!helper && d > 1.1 && d < 2 && p.stam > .2 && this.rnd() < .006 * L.tackle * careful) this.lunge(p);
      return;
    }
    const m = this.marks.get(p), [hx, hz] = this.home(p);
    let x = hx, z = hz, fast = false;
    if (m) {
      const dx = gx - m.x, dz = -m.z, d = hyp(dx, dz) || 1, far = hyp(m.x - b.x, m.z - b.z), g = this.human && p.team ? clamp(1.3 + far * .16, 1.3, 4) + L.mark : clamp(1 + far * .09, 1.2, 2.4) + (T.press === 2 ? 1.7 : 0), k = this.human && p.team ? [.6, .75, .85][T.press] : [.85, .95, .8][T.press], u = this.human && p.team ? 0 : .3;
      x = (m.x + m.vx * u + dx / d * g) * k + hx * (1 - k); z = (m.z + m.vz * u + dz / d * g) * k + hz * (1 - k); fast = hyp(m.vx, m.vz) > 4.5 || hyp(x - p.x, z - p.z) > (p.team && this.human ? 2.2 + L.mark * 1.3 : 2.5);
    }
    const late = (p.x - x) * p.dir;                   // caught upfield: run back, do not walk
    this.goTo(p, x, z, p.stam > .1 && (fast || late > (p.team && this.human ? 2 + L.mark * 1.6 : 2)), m ? .5 : .8);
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
      s += nz(); if (s > best) { best = s; act = () => this.shoot(p, clamp(.25 + d * .025 + this.rnd() * .3, .2, .88), aim, L.err, { curl: d > 8 && this.rnd() < .25 }); }
    }
    if (p.x * p.dir > HL - 12 && Math.abs(p.z) > 6.5 && p.own > .3) { const m = this.boxMate(p), s = m ? .5 + this.rnd() * .35 : 0; if (s > best) { best = s; act = () => this.cross(p, m, L.err); } }
    if (p.own > .22) for (const m of this.P) if (m.team === p.team && m !== p && m.role) {
      const md = hyp(m.x - p.x, m.z - p.z), sf = this.lane(p.x, p.z, m.x, m.z, p.team); if (sf < .22 || md < 3) continue;
      const mg = hyp(gx - m.x, m.z);
      const s = .22 + Math.min(sf, 1.2) * .16 + (m.x - p.x) * p.dir * .022 + Math.min(4, this.open(m.x, m.z, p.team)) * .055 + (mg < 9 ? .15 : 0) - Math.abs(md - 9) * .008 + nz();
      if (s > best) { best = s; const th = m.vx * p.dir > 2.5 && this.rnd() < .35; act = () => { const w = th && this.pickThrough(p, (m.x - p.x) / md, (m.z - p.z) / md); w && w.s > 3 ? this.throughBall(p, w, L.err) : this.pass(p, m, th, L.err); }; }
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
    const b = this.b, gx = -p.dir * HL, gk = this.lv[p.team].gk * (1 + p.a[3] * .16);
    if (this.owner === p) {
      p.hold += dt; p.ax = p.az = 0; const wait = 1.1;
      if (p.hold > wait && this.practice && p.team) return this.kickoff(0);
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
      if (p.seen !== this.shot) { p.seen = this.shot; p.react = (.15 + this.rnd() * .13) / gk * (1 - .5 * this.far); }
      if (p.react > 0) return this.go(p, 0, 0, 0, false);
      const t = Math.max(.01, (p.x - b.x) / b.vx), z = b.z + b.vz * t + .5 * (b.cz || 0) * t * t * .35, dz = z - p.z, all = 1 + this.far * .5;      // he reads only part of the bend
      if (t > 0 && t < 1.5 && Math.abs(z) < GW / 2 + .7) {
        if (Math.abs(dz) > .75 && t < .5) { p.dive = .55; p.dvz = clamp((dz - Math.sign(dz) * .35) / Math.max(t, .12), -6.4 * gk * all, 6.4 * gk * all); p.vx = p.vz = 0; this.emit('dive'); return; }
        return this.goTo(p, p.x, z, true, .1);
      }
    }
    if (p.team === 0 && this.rush && db < 17 * this.q && this.last + (this.owner ? this.owner.team : this.last) > 0) return this.goTo(p, b.x + b.vx * .12, b.z + b.vz * .12, true, .05);      // the user calls him out
    if (!this.owner && db < (this.slip ? 15 : 8)) {                      // sweep up loose balls
      const r = this.reach(p); let q = 9; for (const o of this.P) if (o.team !== p.team) q = Math.min(q, this.reach(o).t);
      if (r.t < q + (this.slip ? .12 : -.05) && hyp(r.x - gx, r.z) < (this.slip ? 11 : 7.5)) return this.goTo(p, r.x, r.z, true, .05);
    }
    const o = this.owner; let out = clamp(db * .11, .6, 2.2);
    if (o && o.team !== p.team && db < 9 && !this.P.some(m => m.team === p.team && m.role && hyp(m.x - gx, m.z) < db && Math.abs(m.z - b.z) < 2)) out = clamp(db * .42, 1, 3.6);
    this.goTo(p, gx + (b.x - gx) / (db || 1) * out, b.z / (db || 1) * out, false, .12);
  }
  assign() {
    if (this.owner && this.owner.team !== this.side) { this.side = this.owner.team; this.turn = { t: this.side, at: this.time }; }
    const was = this.marks; this.predict(); this.chaser = [null, null]; this.presser = [null, null]; this.marks = new Map(); this.lastJob = this.jobs; this.jobs = new Map();
    const car = this.owner || this.target;            // jobs for the team on the ball, from the formation and each player's duty
    if (car) {
      const T = this.tac[car.team], du = p => T.duty[p.role - 1], brk = this.breaking(car.team), m = this.P.filter(p => p.team === car.team && p.role && p !== car && !p.off);
      const up = p => T.at[p.role - 1][0] + du(p) * 6 + p.x * p.dir * (brk ? .8 : .35); m.sort((a, c) => up(c) - up(a));
      const near = p => hyp(p.x - this.b.x, p.z - this.b.z), set = (p, j) => this.jobs.set(p, j), first = m.shift(); if (this.n > 5) { set(m.pop(), 'hold'); const l = m.at(-1); if (m.length > 2 && l && (line(T.at[l.role - 1][0], 7) === 0 || m.length > 3) && du(l) < 2) set(m.pop(), 'hold'); } else if (m.length === 3) set(m.pop(), 'hold');      // seven a side: one or two always stay behind the ball
      if (first) set(first, 'run'); m.sort((a, c) => near(a) + du(a) * 5 - near(c) - du(c) * 5); if (m[0]) set(m[0], du(m[0]) === 0 && this.b.x * m[0].dir > 0 ? 'hold' : 'short');   // the nearest offers himself, the other goes wide or runs too
      const runs = p => du(p) === 2 || line(T.at[p.role - 1][0], this.n) === 2 || brk && T.build > 0; let two = false; for (const p of m.slice(1).sort((a, c) => runs(c) - runs(a) || up(c) - up(a))) { const j = du(p) === 0 ? 'hold' : runs(p) && !two ? 'run2' : 'wide'; two ||= j === 'run2'; set(p, j); }
    }
    // the computer opens up when it is behind late on, and sits back when it leads
    if (this.human) { const lead = this.score[1] - this.score[0], late = this.time / this.length > .6; this.style[1] = late && lead < 0 ? 2 : late && lead > 0 ? 0 : this.rival; }
    for (let t = 0; t < 2; t++) {
      let ct = 1e9, pd = 1e9; const free = [], T = this.tac[t], men = this.P.filter(p => p.team === t && p.role && !p.off), bx = this.b.x * (t ? -1 : 1);
      // the man furthest forward waits upfield for the counter, unless the ball is near our goal or we press high
      const front = [...men].sort((a, b) => T.at[b.role - 1][0] + T.duty[b.role - 1] * 3 - T.at[a.role - 1][0] - T.duty[a.role - 1] * 3)[0];
      this.outlet[t] = front && T.duty[front.role - 1] > 0 && (T.build === 2 && bx > 8 - HL || this.style[t] > 0 && T.press < 2 && bx > (this.human && t ? -9 * this.q : 3)) ? front : null;
      const mine = this.human && t === 0 ? this.ctrl : null, near = mine && hyp(mine.x - this.b.x, mine.z - this.b.z) < 4 && (this.b.x - mine.x) * mine.dir > .3 && bx > 12 - HL;
      for (const p of men) {
        if (p === mine) continue;
        if (!this.owner) { const r = this.reach(p).t; if (r < ct) { ct = r; this.chaser[t] = p; } }
        free.push(p); if (p === this.outlet[t] && (p.x - this.b.x) * p.dir > 2) continue;
        const d = hyp(p.x - this.b.x, p.z - this.b.z) + Math.max(0, (p.x - this.b.x) * p.dir) * .6 + (p.down > 0 ? 3 : 0) - (p === this.lastPress?.[t] ? .8 : 0);
        if (d < pd) { pd = d; this.presser[t] = p; }
      }
      // when you are on the man with the ball yourself, your teammates mark instead of crowding him; dropping back means waiting for him
      if (near && T.press < 2 || T.press === 0 && bx > (t ? 2 : 5)) this.presser[t] = null;
      const opp = this.P.filter(o => o.team !== t && o.role && !o.off && o !== this.owner && !(t && this.lost && this.lost.p === o && this.time < this.lost.t))   // nobody tracked the one-two run
       .sort((a, b) => (a.x - b.x) * (t ? -1 : 1));
      const av = free.filter(p => p !== this.presser[t] && p !== this.outlet[t]);
      for (const o of opp) { if (!av.length) break; let k = 0, kd = 1e9; av.forEach((p, i) => { const d = hyp(p.x - o.x, p.z - o.z) - (was?.get(p) === o ? 1.5 : 0); if (d < kd) { kd = d; k = i; } }); this.marks.set(av.splice(k, 1)[0], o); }
    }
    this.lastPress = this.presser;
  }

  // ---------- contact ----------
  contacts(dt) {
    const P = this.P, b = this.b;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const p = P[i], q = P[j], dx = q.x - p.x, dz = q.z - p.z, d = hyp(dx, dz), m = .72;
      if (d < m && d > 1e-4) { const k = (m - d) / d * .5; p.x -= dx * k; p.z -= dz * k; q.x += dx * k; q.z += dz * k; }
    }
    if (this.phase !== 'play') return;
    const o = this.owner;
    if (o) {
      if (!o.role) return;
      for (const p of P) if (p.team !== o.team && !(this.practice && p.role) && p.down <= 0 && p.cd <= 0 && p.trip <= 0) {
        const d = hyp(p.x - b.x, p.z - b.z);
        if (p.slide > 0) { if (d < .95) return this.rnd() < this.risk(p, o) ? this.foul(p, o) : this.steal(p, true); continue; }
        if (!p.role) { if (d < .95 && this.rnd() < 7 * dt) { this.gain(p); return this.emit('save', { p }); } continue; }
        const hum = this.human && p === this.ctrl, rate = (1 + p.a[3] * .45 - o.a[0] * .1) * (hum ? 1.6 : (this.human && p.team === 0) ? .9 : this.lv[p.team].tackle) * (!hum && o === this.ctrl && this.pressS >= 0 ? .4 : 1);   // winding up a shot shields the ball a little
        if (d < .8 && !(o.skill > 0 && o.ok) && o.own > (o.team === 0 && this.human ? this.lv[1].calm : .25) && this.rnd() < rate * dt) return !hum && this.rnd() < this.risk(p, o) ? this.foul(p, o) : this.steal(p, false);
      }
      return;
    }
    if (this.aerial()) return;
    const v = hyp(b.vx, b.vy, b.vz); let best = null, bd = 1e9;
    for (const p of P) {
      if (p.cd > 0 || p.off || this.practice && p.team && p.role) continue;      // the practice defender only gets in the way
      if (!p.role) {
        const s = Math.sign(p.dvz), dv = p.dive > 0, dz = b.z - p.z - (dv ? s * .45 : 0), dx = Math.abs(b.x - p.x);
        if (Math.abs(p.x) > HL - 8 && dx < .3 + v * dt && Math.abs(dz) < (dv ? .85 : .6) + this.far * .35 && b.y < (dv ? 1.75 : 2.25)) {
          if (v > 9 && this.shotLive) {
            if (p.beat === this.shot) continue;
            const far = Math.abs(dz) / .85;
            if (this.rnd() < clamp((v - 15) * .028 + far * .16, 0.03, .5) * (1 - this.far) / (this.lv[p.team].gk * (1 + p.a[3] * .25))) { p.beat = this.shot; b.vx *= .8; continue; }
            this.stats[p.team].saves++; this.emit('save', { p });
            if (v < 19 && this.rnd() < .72 - far * .3) { this.gain(p); return; }
            b.vx = p.dir * (3 + this.rnd() * 5); b.vz = (Math.sign(b.z - p.z) || 1) * (4 + this.rnd() * 5); b.vy = 1 + this.rnd() * 3; p.cd = .5; this.last = p.team; this.shotLive = false; this.orig = null; this.target = null; return;
          }
          if (this.lastP === null || this.lastP.team !== p.team || v < 5) { this.gain(p); return; }
        }
        continue;
      }
      if (p.down > .15 || p.trip > .1 || b.y > 1.5 || (b.vy > 2.2 && this.passLive && p.team !== this.last)) continue;   // a chip on its way up cannot be cut out
      if (p.wall > 0 && b.y > 1.42) continue; const d = hyp(b.x - p.x, b.z - p.z), r = p.wall > 0 ? .4 : p.slide > 0 ? .95 : this.target === p ? .85 : .6;
      if (d < r && d < bd) { bd = d; best = p; }
    }
    if (!best) return;
    if (best.wall > 0 && v > 9) { best.wall = 0; bd = 0; }
    const mine = this.target === best || best.team === this.last;
    if (v < (mine ? 21 : 12.5) || (this.passLive && this.rnd() < 9 * dt)) return this.gain(best);
    if (bd < (this.shotLive && this.human && this.last === 0 ? .25 : .42)) {                                   // body block
      const a = Math.atan2(b.z - best.z, b.x - best.x) + this.gau() * .6; b.vx = Math.cos(a) * v * .35; b.vz = Math.sin(a) * v * .35; b.vy = 1 + this.rnd() * 2.5;
      best.cd = .25; this.last = best.team; this.lastP = best; this.shotLive = false; this.target = null; this.passLive = false; this.orig = null; this.emit('block');
    }
  }

  step(dt, inp = { x: 0, z: 0 }) {
    const b = this.b; b.px = b.x; b.py = b.y; b.pz = b.z;
    if (this.phase === 'over') { for (const p of this.P) { p.ax = p.az = 0; this.move(p, dt); } return; }
    if (this.phase === 'kickoff') {
      for (const p of this.P) { p.px = p.x; p.pz = p.z; }
      if ((this.pt -= dt) <= 0) { this.phase = 'play'; this.emit('whistle', { kick: true }); } this.btn.pass = !!inp.pass; this.btn.shoot = !!inp.shoot; this.btn.through = !!inp.through; this.btn.cross = !!inp.cross; return;
    }
    if (this.phase === 'pen') return this.penStep(dt, inp);
    if (this.phase === 'set') return this.setStep(dt, inp);
    if (this.phase === 'foul') {
      for (const p of this.P) { p.ax = p.az = 0; this.move(p, dt); } b.vx *= .9; b.vz *= .9;
      if ((this.pt -= dt) <= 0) { this.owner = null; this.set ? this.placeSet() : this.foulPen ? this.startPen(this.fouled.team, false) : this.freeKick(this.fouled); }
      return;
    }
    if (this.phase === 'half') {                       // the whistle has gone; then the second half starts with the other team
      for (const p of this.P) { p.ax = p.az = 0; this.move(p, dt); } b.vx *= .94; b.vz *= .94; if (!this.owner) this.moveBall(b, dt, true);
      if ((this.pt -= dt) <= 0) { this.half = 2; for (const p of this.P) { p.fit = Math.min(1, p.fit + .12); p.stam = 1; } this.kickoff(1); this.emit('second'); } return;
    }
    if (this.phase === 'goal') {
      this.moveBall(b, dt, true);
      const w = this.scorer;
      for (const p of this.P) { if (p.team === w.team && p.role) p === w ? this.goTo(p, w.dir * (HL - 4), Math.sign(w.z || 1) * (HW - 1.5), true) : this.goTo(p, w.x, w.z, true, 1.4); else p.ax = p.az = 0; this.move(p, dt); }
      this.contacts(dt);
      if ((this.pt -= dt) <= 0) { if (this.time >= this.length) this.finish(); else if (this.due()) this.interval(); else this.kickoff(this.conceder); }
      return;
    }
    this.time += dt; this.swCd -= dt; if (this.oneTwo && this.time - this.oneTwo.t > 3) this.oneTwo = null;
    if (this.owner) { this.stats[this.owner.team].poss += dt; this.owner.own += dt; }
    if (this.human && !this.rsub && this.time > this.length * .6 && !this.practice) { this.rsub = 1; this.P.slice(this.n + 1).sort((a, b) => a.fit - b.fit).slice(0, 2).forEach(p => { p.fit = .97; p.stam = Math.max(p.stam, .8); this.emit('rsub', { p }); }); }      // the rivals bring on two fresh men
    this.assign();
    if (this.human) {
      if (!this.owner && !this.target && this.swCd <= 0) this.autoSwitch();
      this.buttons(inp);
    }
    for (const p of this.P) if (p.off) continue; else if (this.human && p === this.ctrl) this.drive(p, inp); else this.ai(p, dt);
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
      if (this.orig && hyp(b.x - this.orig[0], this.orig[1]) > FAR) {         // straight in from too far out: it does not count, the keeper restarts
        const k = this.P[(1 - t) * this.n]; k.x = k.px = Math.sign(b.x) * (HL - 1); k.z = k.pz = clamp(b.z, -2, 2); k.dive = k.down = 0; b.x = b.px = k.x; b.z = b.pz = k.z; b.y = b.py = 1; b.vx = b.vy = b.vz = 0; this.oneTwo = null; this.gain(k); this.emit('far', { team: t }); return;
      }
      const w = this.lastP && this.lastP.team === t ? this.lastP : this.front(t);
      return this.goal(t, w);
    }
    if (this.phase === 'play' && this.due() && !(this.shotLive && !this.owner)) return this.interval();
    if (this.phase === 'play' && this.time >= this.length && !(this.shotLive && !this.owner)) this.finish();
  }
  due() { return this.half === 1 && this.time >= this.length / 2 && this.time < this.length; }
  interval() { this.phase = 'half'; this.pt = 2; this.oneTwo = null; this.queue = null; this.pressP = this.pressS = this.pressT = this.pressC = -1; this.emit('half'); }
  finish() { if (this.practice) return; if (this.pens && this.score[0] === this.score[1]) return this.startShootout(); this.phase = 'over'; this.emit('end'); }
}
