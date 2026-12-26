// Career: seasons of 14 league matches in three divisions, with training points to improve your players. Plain data, saved as JSON.
import { RIVALS, COST } from './teams.js';
export const DIVS = ['Street League', 'City League', 'National League'], ROUNDS = 14;
const empty = () => Array.from({ length: 8 }, () => [0, 0, 0, 0, 0, 0, 0]);        // played, won, drawn, lost, goals for, against, points
export function fixtures(rnd = Math.random) {
  const o = [0, 1, 2, 3, 4, 5, 6, 7]; for (let i = 7; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  const half = []; for (let r = 0; r < 7; r++) { const t = [o[0], ...o.slice(1).map((_, i) => o[1 + (i + r) % 7])], p = []; for (let i = 0; i < 4; i++) { const a = t[i], b = t[7 - i]; p.push((r + i) % 2 ? [b, a] : [a, b]); } half.push(p); }
  return [...half, ...half.map(p => p.map(([a, b]) => [b, a]))];
}
export const newCareer = (level, rnd) => ({ v: 1, level, div: 0, season: 1, points: 0, fx: fixtures(rnd), rd: 0, tab: empty(), last: [], hist: [], goals: {} });
export const validCareer = c => !!c && c.v === 1 && Array.isArray(c.fx) && c.fx.length === ROUNDS && c.tab?.length === 8 && Array.isArray(c.hist) && c.rd >= 0 && c.rd <= ROUNDS && !!c.goals && c.div >= 0 && c.div < 3;
export const done = c => c.rd >= ROUNDS;
export const next = c => { const p = c.fx[c.rd].find(m => m.includes(0)), home = p[0] === 0; return { opp: home ? p[1] : p[0], home }; };
export const strength = c => { const n = next(c), titles = c.hist.filter(h => h.div === 2 && h.pos === 1).length; return Math.max(0, Math.min(2.6, [0, .75, 1.35][c.level] + c.div * .5 + RIVALS[n.opp].str * .15 + (n.home ? -.05 : .05) + Math.min(.4, titles * .12))); };
// rivals in higher divisions have better players, and they catch up with a champion: one point more in every skill per title, three at most
export const level = c => { const top = c.hist.filter(h => h.div === 2); return c.div + Math.min(1, top.length) + Math.min(3, top.filter(h => h.pos === 1).length); };
export const rivalSkills = (c, opp) => (c.riv?.[opp]?.p.map(m => m.s) || RIVALS[opp].skills).map(p => p.map(v => Math.min(10, v + level(c))));
export const ranking = c => c.tab.map((t, i) => ({ i, t })).sort((a, b) => b.t[6] - a.t[6] || (b.t[4] - b.t[5]) - (a.t[4] - a.t[5]) || b.t[4] - a.t[4] || a.i - b.i);
const str = i => i ? RIVALS[i].str : 0, goals = (d, rnd) => { let n = 0; for (let i = 0; i < 6; i++) n += rnd() < .3 + d * .09; return n; };
export const reward = (us, them) => (us > them ? 3 : us === them ? 2 : 1) + (us >= 4 ? 1 : 0) + (them === 0 ? 1 : 0);
export function play(c, us, them, rnd = Math.random) {
  c.last = c.fx[c.rd].map(([h, a]) => { const me = h === 0 || a === 0, d = str(h) - str(a) + .12, s = me ? (h === 0 ? [us, them] : [them, us]) : [goals(d, rnd), goals(-d, rnd)];
    [[h, s[0], s[1]], [a, s[1], s[0]]].forEach(([i, f, g]) => { const t = c.tab[i]; t[0]++; t[f > g ? 1 : f === g ? 2 : 3]++; t[4] += f; t[5] += g; t[6] += f > g ? 3 : f === g ? 1 : 0; }); return [h, a, ...s]; });
  c.rd++; const p = reward(us, them); c.points += p; return p;
}
// closes a finished season: two go up, two go down
export function endSeason(c, rnd) {
  const pos = ranking(c).findIndex(r => r.i === 0) + 1, move = pos <= 2 && c.div < 2 ? 1 : pos >= 7 && c.div > 0 ? -1 : 0, bonus = [10, 7, 5][pos - 1] || 2;
  c.hist.push({ season: c.season, div: c.div, pos, pts: c.tab[0][6] }); c.points += bonus; c.div += move; c.season++; c.rd = 0; c.fx = fixtures(rnd); c.tab = empty(); c.last = []; return { pos, move, bonus };
}
export function train(c, skills, i, k) { const v = skills[i][k], cost = COST(v); if (v >= 10 || cost > c.points) return false; c.points -= cost; skills[i][k]++; return true; }
