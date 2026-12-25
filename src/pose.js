// How a player moves. Pure maths, no graphics: every pose is a list of joint angles in radians.
// Body frame: x forward, y up, z to the player's right. Leg and arm swing > 0 is forward, knee > 0 is bent, lean > 0 is forward.
export const J = { y: 0, lean: 1, roll: 2, yaw: 3, sLean: 4, sYaw: 5, sRoll: 6, hYaw: 7, hPitch: 8,
  rHip: 9, rOut: 10, rTwist: 11, rKnee: 12, rAnkle: 13, lHip: 14, lOut: 15, lTwist: 16, lKnee: 17, lAnkle: 18,
  rArm: 19, rArmOut: 20, rElbow: 21, lArm: 22, lArmOut: 23, lElbow: 24 };
export const NJ = 25, HIP = .93, THIGH = .43, SHIN = .41, FOOT = .09;
const D = Math.PI / 180, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, ease = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t));
// hip, knee and ankle over one stride, starting when the foot lands (typical values from gait studies, degrees)
const RUN = [[41, 20, -5, -23, -23, -8, 20, 48, 59, 55], [25, 36, 27, 20, 48, 90, 110, 98, 60, 28], [2, 15, 14, -14, -28, -16, -4, 0, 4, 4]];
const WALK = [[27, 24, 14, 3, -8, -13, -4, 14, 26, 29], [4, 15, 14, 7, 5, 16, 44, 58, 32, 5], [0, -4, 5, 9, 12, 0, -16, -4, 2, 2]];
const at = (c, u) => { const n = c.length; u = (u - Math.floor(u)) * n; const i = Math.floor(u), f = u - i, a = c[(i + n - 1) % n], b = c[i], d = c[(i + 1) % n], e = c[(i + 2) % n]; return (b + .5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a)))) * D; };
export const stride = v => v < 2 ? .75 + .5 * v : 1.75 + (v - 2) * .31;    // metres per full cycle (two steps)

// how far the lowest point of a foot is below the hip joint
export function reach(p, right) {
  const h = p[right ? J.rHip : J.lHip] - p[J.lean], k = h - p[right ? J.rKnee : J.lKnee], a = k + p[right ? J.rAnkle : J.lAnkle], o = Math.cos(p[right ? J.rOut : J.lOut]);
  const d = (Math.cos(h) * THIGH + Math.cos(k) * SHIN) * o; return d + Math.max(Math.cos(a) * FOOT + Math.sin(a) * .06, Math.cos(a) * FOOT - Math.sin(a) * .17);
}
export function ground(p, hop = 0) { p[J.y] = Math.max(reach(p, true), reach(p, false)) + hop - HIP; return p; }

// standing, walking, jogging or sprinting. u: position in the stride 0..1, v: speed, dir: movement direction relative to where the player faces
export function gait(p, u, v, dir = 0, t = 0) {
  const w = ease(v / 1.1), r = ease((v - 1.6) / 2), amp = mix(1, .8 + .2 * clamp((v - 4) / 3, 0, 1), r), c = Math.cos(dir), s = Math.sin(dir), br = Math.sin(t * 2.1) * .015;
  for (let i = 0; i < 2; i++) {
    const q = u + i * .5, o = i ? J.lHip : J.rHip, hip = mix(at(WALK[0], q), at(RUN[0], q) * amp, r), knee = mix(at(WALK[1], q), at(RUN[1], q) * amp, r), ank = mix(at(WALK[2], q), at(RUN[2], q), r), m = mix(.14, .28, r), side = i ? -1 : 1;
    p[o] = mix(.2, m + (hip - m) * c, w); p[o + 1] = mix(.1, .03 + (hip - m) * s * side * .55, w); p[o + 2] = mix(.18, .04, w); p[o + 3] = mix(.34, knee, w); p[o + 4] = mix(.14, ank, w);
  }
  const sw = Math.cos((u - .06) * Math.PI * 2), e = mix(.35, 1.55, r);          // each arm swings with the opposite leg
  for (let i = 0; i < 2; i++) { const o = i ? J.lArm : J.rArm, k = (i ? 1 : -1) * sw * c; p[o] = mix(.12 + br, mix(.05, .1, r) + k * mix(.38, .85, r), w); p[o + 1] = mix(.2, mix(.1, .16, r), w); p[o + 2] = mix(.4, e + k * .3 * r, w); }
  p[J.lean] = mix(.05, mix(.03, .07 + .012 * v, r), w) * c; p[J.sLean] = mix(.06, mix(.03, .1, r), w); p[J.roll] = Math.sin(u * Math.PI * 2) * .03 * w; p[J.yaw] = sw * .12 * w * c; p[J.sYaw] = -sw * mix(.12, .3, r) * w * c; p[J.sRoll] = -p[J.roll]; p[J.hYaw] = 0; p[J.hPitch] = -.05;
  // both feet leave the ground between steps: the hips glide on instead of dropping to the nearest foot
  ground(p); p[J.y] = Math.max(p[J.y], mix(-.2, -.035 + .012 * Math.cos((u * 2 - .85) * Math.PI * 2), r)); return p;
}

const set = (o, y) => { const p = new Float32Array(NJ); for (const k in o) p[J[k]] = o[k]; if (y === undefined) ground(p); else p[J.y] = y - HIP; return p; };
const SLIDE = set({ lean: -1.02, roll: -.18, sLean: .45, rHip: .72, rKnee: .1, rAnkle: -.25, rOut: .08, lHip: .75, lKnee: 1.75, lOut: .55, rArm: -.5, rArmOut: .75, rElbow: .3, lArm: .5, lArmOut: 1.1, lElbow: .5, hPitch: .25 }, .24);
const SIT = set({ lean: -.4, sLean: .5, rHip: 1.35, rKnee: .75, lHip: 1.6, lKnee: 1.9, lOut: .4, rArm: -.6, rArmOut: .4, rElbow: .2, lArm: .4, lArmOut: .5, lElbow: .9 }, .25);
const TRIP = set({ lean: .32, sLean: .3, roll: .12, rHip: 1.0, rKnee: .8, rOut: .22, lHip: -.12, lKnee: .6, lOut: .18, lAnkle: -.3, rArm: .7, rArmOut: 1.0, rElbow: .7, lArm: .9, lArmOut: .9, lElbow: .5, hPitch: .1 });
const READY = set({ lean: .16, sLean: .3, rHip: .85, rKnee: .95, rOut: .26, lHip: .85, lKnee: .95, lOut: .26, rAnkle: .22, lAnkle: .22, rArm: .55, rArmOut: .5, rElbow: 1.05, lArm: .55, lArmOut: .5, lElbow: 1.05, hPitch: -.3 });
const HOLD = { rArm: .75, rArmOut: -.12, rElbow: 1.45, lArm: .75, lArmOut: -.12, lElbow: 1.45 };
const KICK = [[0, { rHip: .3, rKnee: .5, rAnkle: -.45, lHip: .3, lKnee: .42, lean: -.02, sLean: .08, yaw: .15, sYaw: -.35, rArm: -.5, rArmOut: .45, rElbow: .5, lArm: .75, lArmOut: .95, lElbow: .5 }],
  [.09, { rHip: 1.12, rKnee: .18, rAnkle: -.5, lHip: .12, lKnee: .28, lean: -.12, sLean: .2, yaw: .3, sYaw: -.5, rArm: -.75, rArmOut: .6, rElbow: .4, lArm: .95, lArmOut: .75, lElbow: .6 }],
  [.22, { rHip: 1.3, rKnee: .45, rAnkle: -.3, rOut: -.12, lHip: -.02, lKnee: .16, lean: -.1, sLean: .22, yaw: .38, sYaw: -.45, rArm: -.6, rArmOut: .5, rElbow: .5, lArm: .8, lArmOut: .55, lElbow: .8 }],
  [.42, { rHip: .55, rKnee: .7, lHip: .05, lKnee: .3, lean: .05, sLean: .1, rArm: 0, rArmOut: .3, rElbow: .8, lArm: .2, lArmOut: .3, lElbow: .9 }]].map(([t, o]) => [t, set(o)]);
const HEAD = [set({ lean: -.12, sLean: -.38, rHip: .1, rKnee: .75, lHip: -.05, lKnee: .95, rAnkle: -.4, lAnkle: -.4, rArm: .5, rArmOut: .75, rElbow: .8, lArm: .5, lArmOut: .75, lElbow: .8, hPitch: .3 }), set({ lean: .12, sLean: .42, rHip: .5, rKnee: .5, lHip: .4, lKnee: .6, rAnkle: -.4, lAnkle: -.4, rArm: -.5, rArmOut: .6, rElbow: .9, lArm: -.5, lArmOut: .6, lElbow: .9, hPitch: -.35 })];
const blend = (out, a, w) => { for (let i = 0; i < NJ; i++) out[i] += (a[i] - out[i]) * w; return out; };

const tmp = new Float32Array(NJ);
export const newMotion = i => ({ u: i * .37 % 1, pose: gait(new Float32Array(NJ), 0, 0), act: new Float32Array(NJ), w: 0, kt: 9, was: 0, face: 0, v: 0, turn: 0, push: 0, slid: 0, lvx: 0, lvz: 0 });
// p: the player from the match, look: angle to the ball relative to the player, o: what else is going on
export function animate(m, p, dt, t, o = {}) {
  const v = Math.hypot(p.vx, p.vz), k = x => 1 - Math.exp(-x * dt), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  m.v += (v - m.v) * k(14); const dir = v > .3 ? wrap(Math.atan2(p.vz, p.vx) - p.face) : 0; m.dir = (m.dir || 0) + wrap(dir - (m.dir || 0)) * k(12);
  if (dt > 0) { m.turn += (clamp(wrap(p.face - m.face) / dt, -9, 9) - m.turn) * k(9); const acc = ((p.vx - m.lvx) * Math.cos(p.face) + (p.vz - m.lvz) * Math.sin(p.face)) / dt; m.push += (clamp(acc, -25, 25) - m.push) * k(9); } m.face = p.face; m.lvx = p.vx; m.lvz = p.vz;
  if (!(p.slide > 0) && !(p.dive > 0)) m.u += v * dt / stride(m.v);
  const g = gait(tmp, m.u, m.v, m.dir, t + (m.id || 0));
  g[J.roll] += clamp(m.turn * m.v * .012, -.38, .38); g[J.lean] += clamp(m.push * .012, -.22, .2);      // lean into turns, starts and stops
  if (p.role === 0 && !o.party && !o.calm) { const w = (1 - ease((m.v - 2.5) / 2)); if (o.hold) { for (const n in HOLD) g[J[n]] = HOLD[n]; } else blend(g, READY, w * .85); }
  if (o.look !== undefined) { const l = clamp(wrap(o.look), -1.15, 1.15); g[J.hYaw] = l * .75 - g[J.sYaw] - g[J.yaw]; }
  if (p.wall > 0 && m.v < 2) { g[J.rArm] = g[J.lArm] = .42; g[J.rArmOut] = g[J.lArmOut] = -.22; g[J.rElbow] = g[J.lElbow] = .55; }      // in the wall, hands in front
  // actions
  let a = null, w = 0, rate = 16;
  if (p.slide > 0) { a = SLIDE; w = 1; rate = 22; m.slid = .5; }
  else if (p.dive > 0) { const s = Math.sign(p.dvz || 1) * (Math.cos(p.face) < 0 ? -1 : 1), q = clamp((.6 - p.dive) / .6, 0, 1), e = m.act; a = e; w = 1; rate = 20; m.slid = 0; m.side = s;
    e.set(set({ roll: s * 1.38, lean: .05, sRoll: s * -.12, rHip: .25, rKnee: s > 0 ? .9 : .35, rOut: .12, lHip: .25, lKnee: s > 0 ? .35 : .9, lOut: .12, rArm: 2.75, rArmOut: -.05, rElbow: .15, lArm: 2.75, lArmOut: -.05, lElbow: .15, rAnkle: -.4, lAnkle: -.4 }, .3 + Math.sin(q * Math.PI) * .55 + (1 - q) * .25)); }
  else if (p.down > 0 && p.role === 0) { const e = m.act, s = m.side || 1; a = e; w = clamp(p.down * 6, 0, 1); rate = 14; e.set(set({ roll: s * 1.35, rHip: .7, rKnee: .9, lHip: .55, lKnee: .8, rArm: 1.9, rElbow: .5, lArm: 1.9, lElbow: .5 }, .2)); }
  else if (p.down > .02) { a = m.slid > 0 ? SIT : TRIP; w = clamp(p.down * 5, 0, 1); rate = 12; }
  else if (p.jump > 0) { const e = m.act, u = 1 - p.jump / .42; a = e; w = u < .8 ? 1 : (1 - u) * 5; rate = 30; e.set(HEAD[0]); blend(e, HEAD[1], ease(u * 3.2)); e[J.y] = -.02 + Math.max(0, .42 * (1 - (u * 1.25) ** 2)); }      // the ball is met at the top of the jump
  else if (p.skill > 0) { const e = m.act, s = Math.sin(p.skill * 21), c2 = Math.cos(p.skill * 21); a = e; w = 1; rate = 26;      // step-over: one foot circles the ball, hips drop the other way
    e.set(set({ lean: .14, sLean: .2, roll: s * .2, sRoll: -s * .28, yaw: s * .3, sYaw: -s * .45, rHip: .55 + c2 * .5, rOut: .15 + Math.max(0, s) * .55, rKnee: .8, lHip: .5 - c2 * .5, lOut: .15 + Math.max(0, -s) * .55, lKnee: .85, rArm: -.2 - s * .5, rArmOut: .75, rElbow: .8, lArm: -.2 + s * .5, lArmOut: .75, lElbow: .8 })); }
  else if (p.trip > .05) { a = TRIP; w = clamp(p.trip * 3.5, 0, 1); rate = 12; }
  if (m.slid > 0 && !(p.slide > 0) && !(p.down > 0)) m.slid -= dt;
  if (p.kick > m.was + .02) m.kt = 0; m.was = p.kick > 0 ? p.kick : 0; m.kt += dt;
  if (!a && m.kt < .42) { let i = 0; while (i < 2 && KICK[i + 1][0] < m.kt) i++; const f = ease((m.kt - KICK[i][0]) / (KICK[i + 1][0] - KICK[i][0])), e = m.act; e.set(KICK[i][1]); blend(e, KICK[i + 1][1], f); a = e; w = 1 - ease((m.kt - .26) / .16); rate = 40; }
  if (!a && o.party) { const e = m.act, j = Math.abs(Math.sin(t * 6.5 + (m.id || 0) * 1.7)); a = e; e.set(g); rate = 10; w = 1;
    if (o.lift !== undefined) { const u = ease(o.lift); e[J.rArm] = e[J.lArm] = mix(.75, 2.86, u); e[J.rArmOut] = e[J.lArmOut] = mix(-.1, -.12, u); e[J.rElbow] = e[J.lElbow] = mix(1.25, .12, u); e[J.hPitch] = .12 * u; e[J.sLean] = -.06 * u; }
    else if (o.scorer) { e[J.rArm] = e[J.lArm] = .15; e[J.rArmOut] = e[J.lArmOut] = 1.45; e[J.rElbow] = e[J.lElbow] = .12; e[J.sLean] = -.05; e[J.hPitch] = .2; }
    else { e[J.rArm] = e[J.lArm] = 2.75 + j * .2; e[J.rArmOut] = e[J.lArmOut] = .15; e[J.rElbow] = e[J.lElbow] = .3; if (m.v < 1.5) e[J.y] += j * .3; } }
  if (a) { if (m.w < .01) m.last = m.last || new Float32Array(NJ), m.last.set(a); m.w += (w - m.w) * k(rate); blend(m.last, a, k(rate * 1.6)); } else m.w += (0 - m.w) * k(11);
  if (m.w > .005 && m.last) blend(g, m.last, m.w); else m.w = 0;
  m.pose.set(g); return m.pose;
}
