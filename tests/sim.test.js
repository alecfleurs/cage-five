import test from 'node:test'; import assert from 'node:assert/strict';
import { Match } from '../src/sim.js'; import { casual } from '../tools/casual.mjs';
const play = (o, bot) => { const m = new Match(o); let n = 0; while (m.phase !== 'over' && n++ < 54000) { m.step(1 / 60, bot?.(m, n)); m.ev.length = 0; for (const p of [m.b, ...m.P]) assert.ok(Number.isFinite(p.x + p.z)); } assert.equal(m.phase, 'over', 'match must end'); return m; };
const series = (level, N = 20) => { let f = 0, a = 0, s = 0; for (let i = 0; i < N; i++) { const m = play({ level, seed: i * 77 + 5 }, casual()); f += m.score[0]; a += m.score[1]; s += m.stats[0].shots; } return { f: f / N, a: a / N, conv: f / s }; };
test('AI matches finish with sane scores', () => { let g = 0; for (let i = 0; i < 15; i++) { const m = play({ human: false, seed: i + 1 }); g += m.score[0] + m.score[1]; } assert.ok(g / 15 > 1 && g / 15 < 10, 'goals per match ' + g / 15); });
test('a casual player can score on Normal, and levels get harder', () => { const [e, n, h] = [0, 1, 2].map(l => series(l)); assert.ok(n.conv > .24, 'Normal conversion ' + n.conv); assert.ok(e.f - e.a > n.f - n.a && n.f - n.a > h.f - h.a); });
test('same seed gives the same match', () => assert.deepEqual(play({ human: false, seed: 9 }).score, play({ human: false, seed: 9 }).score));
