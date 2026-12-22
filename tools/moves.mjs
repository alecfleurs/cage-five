// Do the skill move and the one-two help? Plays each from the same situations, with and without the move.
import { Match } from '../src/sim.js';
const lv = ['Easy', 'Normal', 'Hard'];
for (const level of [0, 1, 2]) { const o = {};
  for (const how of ['run', 'skill', 'pass', 'onetwo']) { let kept = 0, past = 0, goalside = 0, far = 0, ret = 0; const N = 400;
    for (let k = 0; k < N; k++) { const m = new Match({ level, seed: k * 13 + 3 }); m.phase = 'play'; m.time = 20; const c = m.P[4], z = (k % 11) - 5; const put = (p, x, z) => { p.x = p.px = x; p.z = p.pz = z; p.vx = p.vz = 0; };
      put(c, 0, z); put(m.P[3], 5, z + (z > 0 ? -5 : 5)); put(m.P[2], -4, -z); put(m.P[1], -9, 0); put(m.P[6], 8 + m.rnd() * 6, (m.rnd() - .5) * 14); put(m.P[7], 3.6, z + .2); put(m.P[8], 7, z + (z > 0 ? -5 : 5)); put(m.P[9], -6, z); c.vx = 5; c.face = 0; m.b.x = .6; m.b.z = z; m.owner = null; m.gain(c); c.own = 1; const d = m.P[7]; let used = 0;
      const mate = m.P[3], l = Math.hypot(5, 5);
      for (let i = 0; i < 130; i++) { const inp = { x: 1, z: 0, sprint: true };
        if (how === 'skill' && !used && Math.hypot(d.x - c.x, d.z - c.z) < 1.5) { inp.skill = true; used = 1; }
        if (how === 'pass' || how === 'onetwo') { if (i < 4) { inp.x = 5 / l; inp.z = (mate.z - c.z) / l; inp.pass = i > 0 && i < 3; } if (how === 'onetwo' && i >= 9 && i < 12) inp.pass = true; }
        m.step(1 / 60, inp); if (m.ev.some(e => e.type === 'return')) ret++; m.ev.length = 0; }
      const w = m.owner; if (c.x > 9) far++; if (w && w.team === 0) { kept++; if (w.x > 6) past++; } if (w === c) goalside++; }
    o[how] = `${(kept / N * 100).toFixed(0)}% kept, ${(goalside / N * 100).toFixed(0)}% same player has it` + (how === 'onetwo' ? `, returned ${(ret / N * 100).toFixed(0)}%` : ''); }
  console.log(lv[level], o); }
