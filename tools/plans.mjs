// Is any formation or instruction simply the best? node tools/plans.mjs [games] [level]
import { Match } from '../src/sim.js'; import { casual } from './casual.mjs'; import { shapes, PLAN, make as mk } from '../src/tactics.js';
const size = 7, SHAPES = shapes(size), make = (i, o = {}) => mk(i, o, size);
const N = +process.argv[2] || 40, level = +(process.argv[3] || 1.4), run = (name, tac) => { let g = [0, 0], w = [0, 0, 0]; for (let k = 0; k < N; k++) { const m = new Match({ level, size, seed: k * 91 + 7, rival: k % 3, tactics: [tac, make(k % 5)] }), b = casual(); let i = 0; while (m.phase !== 'over' && i++ < 54000) { m.step(1 / 60, b(m, i)); m.ev.length = 0; } g[0] += m.score[0]; g[1] += m.score[1]; w[m.score[0] > m.score[1] ? 0 : m.score[0] === m.score[1] ? 1 : 2]++; } console.log(name.padEnd(34), (g[0] / N).toFixed(1) + '-' + (g[1] / N).toFixed(1), w.join('/')); };
if (process.argv[4] !== "press") SHAPES.forEach((s, i) => run(s.name, make(i))); for (const k in PLAN) for (const v of [0, 2]) run(PLAN[k].label + ': ' + PLAN[k].opts[v], make(0, { [k]: v }));
run('All stay back', make(0, { duty: Array(6).fill(0) })); run('All go forward', make(0, { duty: Array(6).fill(2) }));
