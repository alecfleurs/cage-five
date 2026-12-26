// Three objectives per season, paid in coins. Plain data: { id, n target, v so far, coins, done, x rival }.
import { RIVALS } from './teams.js';
// f: facts of a match. us, them, home, sky, opp, heads, volleys, curls, sets (free kicks and penalties scored), tricks, subGoals, young (under 23 who played half the match)
const pl = (n, one, many) => n === 1 ? one : many;
const ALL = {
  away:   { n: 4, coins: 10, text: n => pl(n, 'Win an away match', `Win ${n} away matches`), get: f => +(f.us > f.them && !f.home) },
  rain:   { n: 2, coins: 10, text: n => pl(n, 'Win in rain or snow', `Win ${n} matches in rain or snow`), get: f => +(f.us > f.them && (f.sky === 'rain' || f.sky === 'snow')) },
  heads:  { n: 4, coins: 10, text: n => pl(n, 'Score a header or volley', `Score ${n} headers or volleys`), get: f => f.heads + f.volleys },
  curls:  { n: 3, coins: 10, text: n => pl(n, 'Score a curled shot', `Score ${n} curled shots`), get: f => f.curls },
  sheets: { n: 3, coins: 12, text: n => pl(n, 'Keep a clean sheet', `Keep ${n} clean sheets`), get: f => +(f.them === 0) },
  goals:  { n: 35, coins: 10, text: n => `Score ${n} league goals`, get: f => f.us },
  row:    { n: 4, coins: 14, text: n => `Win ${n} in a row`, get: (f, v) => f.us > f.them ? 1 : -v },
  five:   { n: 1, coins: 8, text: () => 'Score 5 goals in one match', get: f => +(f.us >= 5) },
  beat:   { n: 2, coins: 14, text: (n, o) => `Beat ${RIVALS[o.x].name} ${n === 2 ? 'twice' : 'once'}`, get: (f, v, o) => +(f.us > f.them && f.opp === o.x), rival: true },
  subs:   { n: 3, coins: 12, text: n => pl(n, 'A substitute scores', `Substitutes score ${n} goals`), get: f => f.subGoals },
  young:  { n: 6, coins: 12, text: n => pl(n, 'Give an under-23 half a match', `Give under-23s ${n} appearances`), get: f => f.young },
  tricks: { n: 20, coins: 8, text: n => `Beat ${n} ${pl(n, 'defender', 'defenders')} with skill moves`, get: f => f.tricks },
  dead:   { n: 2, coins: 12, text: n => pl(n, 'Score a free kick or penalty', `Score ${n} free kicks or penalties`), get: f => f.sets, sets: true },
};
export const okObjectives = a => Array.isArray(a) && a.length <= 3 && a.every(o => o && Object.hasOwn(ALL, o.id) && Number.isInteger(o.n) && o.n > 0 && o.n < 200 && Number.isInteger(o.v) && o.v >= 0 && o.v <= o.n && Number.isInteger(o.coins) && o.coins >= 0 && o.coins < 100 && typeof o.done === 'boolean' && (o.id !== 'beat' || Number.isInteger(o.x) && o.x > 0 && o.x < 8));
export function pick(c, rnd = Math.random, sets = true) {
  const ids = Object.keys(ALL).filter(k => sets || !ALL[k].sets), left = 14 - c.rd, out = []; if (left < 3) return [];
  while (out.length < 3) { const id = ids.splice(Math.floor(rnd() * ids.length), 1)[0], a = ALL[id]; let n = left === 14 ? a.n : Math.max(1, Math.round(a.n * left / 14)); if (id === 'row') n = Math.min(a.n, Math.max(2, left - 2)); if (id === 'away') { const games = c.fx.slice(c.rd).filter(r => r.some(m => m[1] === 0)).length; if (!games) continue; n = Math.min(n, Math.max(1, games - 1)); } const o = { id, n, v: 0, coins: a.coins + c.div * 2, done: false };
    if (a.rival) { const best = [1, 2, 3, 4, 5, 6, 7].sort((p, q) => RIVALS[q].str - RIVALS[p].str), games = i => c.fx.slice(c.rd).filter(r => r.some(m => m.includes(0) && m.includes(i))).length; o.x = best.slice(0, 3).find(i => games(i) === 2) ?? best.find(i => games(i) > 0); o.n = Math.min(2, games(o.x)); if (!(o.n > 0)) continue; }
    out.push(o); }
  return out;
}
export const text = o => ALL[o.id].text(o.n, o);
// adds a match; returns the objectives completed by it and pays them. All three together earn eight training points on top.
export function count(c, facts) {
  const won = []; for (const o of c.obj || []) if (!o.done) { o.v = Math.max(0, Math.min(o.n, o.v + ALL[o.id].get(facts, o.v, o))); if (o.v >= o.n) { o.done = true; c.coins += o.coins; won.push(o); } }
  const all = won.length > 0 && c.obj.length === 3 && c.obj.every(o => o.done); if (all) c.points += 8; return { won, all };
}
