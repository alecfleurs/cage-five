// A patient player: jogs with the ball and waits for a free teammate (clear lane, 1.8 m of room), then passes to him.
import { Match } from '../src/sim.js';
export const free = (m, c) => m.P.filter(p => p.team === c.team && p.role && p !== c && m.lane(c.x, c.z, p.x, p.z, c.team) > .15 && m.open(p.x, p.z, c.team) > 1.8);
export const patient = () => { let to = null, h = 0; return (m, n) => { const c = m.ctrl, o = m.owner, i = { x: 0, z: 0, sprint: false, pass: false, shoot: false };
  if (o === c) { const d = Math.hypot((m.L ?? 23) - c.x, c.z); i.x = .8; i.z = -c.z * .03; if (d < 10) { h++; i.shoot = h % 40 < 22; return i; } h = 0;
    if (!to && c.own > .35) { const f = free(m, c).sort((a, b) => b.x - a.x); to = f[0] || null; if (to) { const l = Math.hypot(to.x - c.x, to.z - c.z); i.x = (to.x - c.x) / l; i.z = (to.z - c.z) / l; i.pass = true; } } else if (to && to !== c) { const l = Math.hypot(to.x - c.x, to.z - c.z); i.x = (to.x - c.x) / l; i.z = (to.z - c.z) / l; to = null; } }
  else { to = null; const dx = m.b.x - c.x - .6, dz = m.b.z - c.z, d = Math.hypot(dx, dz) || 1; i.x = dx / d; i.z = dz / d; i.sprint = d > 3; if (o && o.team === 1 && d < 1.7) i.shoot = n % 50 < 4; } return i; }; };
if (process.argv[1].endsWith('open.mjs')) for (const style of [1, 0, 2]) for (const level of style === 1 ? [0, 1, 2] : [1]) {
  let poss = 0, got = 0, gotF = 0, lost = 0, n = 0, sum = 0, T = 0, g = [0, 0], pa = 0, ok = 0; const N = 24;
  for (let k = 0; k < N; k++) { const m = new Match({ level, style, seed: k * 77 + 5 }), b = patient(); let i = 0, cur = null, a = false, f = false;
    while (m.phase !== 'over' && i++ < 54000) { m.step(1 / 60, b(m, i)); m.ev.length = 0; const c = m.owner;
      if (c !== cur) { if (cur && cur.team === 0 && cur.role && m.phase === 'play') { poss++; got += a; gotF += f; if (c && c.team === 1) lost++; } cur = c; a = f = false; }
      if (m.phase === 'play' && c && c === m.ctrl && c.role && c.x < 12) { T++; const q = free(m, c); if (c.own > .2 && c.own < 1.5) { n++; sum += q.length; a ||= q.length > 0; f ||= q.some(p => p.x > c.x); } } }
    g[0] += m.score[0]; g[1] += m.score[1]; pa += m.stats[0].passes; ok += m.stats[0].passOk; }
  console.log(['Easy', 'Normal', 'Hard'][level], ['Defensive', 'Standard', 'Attacking'][style], '| free pass appears', (got / poss * 100).toFixed(0) + '%', 'forward', (gotF / poss * 100).toFixed(0) + '%', '| free at once', (sum / n).toFixed(2), '| tackled before passing', (lost / poss * 100).toFixed(0) + '%', '| passes ok', (ok / pa * 100).toFixed(0) + '%', '| goals', g.map(x => (x / N).toFixed(1)).join('-')); }
