// Knockout cup for eight teams. Team 0 is the user, 1-7 are RIVALS. Plain data, so it can be saved as JSON.
import { RIVALS } from './teams.js';
export const ROUNDS = ['Quarter-final', 'Semi-final', 'Final'];
export function newCup(level, rnd = Math.random) {
  const o = [1, 2, 3, 4, 5, 6, 7]; for (let i = 6; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return { v: 1, level, round: 0, r: [[0, ...o]], res: [], out: -1, champ: -1, goals: {} };
}
export const validCup = c => !!c && c.v === 1 && Array.isArray(c.r) && c.r[0]?.length === 8 && Array.isArray(c.res) && c.r.length === c.round + 1 && !!c.goals;
export const over = c => c.champ >= 0;
export const opponent = c => { const r = c.r[c.round]; return r[r.indexOf(0) ^ 1]; };
// opponents get better every round; 0 = Easy, 1 = Normal, 2 = Hard
export const strength = c => Math.max(0, Math.min(2.4, [0, .7, 1.4][c.level] + c.round * .4 + RIVALS[opponent(c)].str * .15));
const str = i => i ? RIVALS[i].str : 0;
function quick(a, b, rnd) {                           // a match the user does not play
  const g = d => { let n = 0; for (let i = 0; i < 6; i++) n += rnd() < .3 + d * .1; return n; }, d = str(a) - str(b), s = [g(d), g(-d)];
  if (s[0] === s[1]) { const w = rnd() < .5 + d * .1, l = 2 + Math.floor(rnd() * 3); s.push(w ? l + 1 : l, w ? l : l + 1); }
  return s;
}
export const winner = s => (s[0] === s[1] ? s[2] > s[3] : s[0] > s[1]) ? 0 : 1;
function playRound(c, mine, rnd) {
  const t = c.r[c.round], res = [], next = [];
  for (let i = 0; i < t.length; i += 2) { const me = t[i] === 0 || t[i + 1] === 0, s = me ? (t[i] === 0 ? mine : [mine[1], mine[0], ...(mine.length > 2 ? [mine[3], mine[2]] : [])]) : quick(t[i], t[i + 1], rnd); res.push(s); next.push(t[i + winner(s)]); }
  c.res.push(res); c.round++; c.r.push(next); if (next.length === 1) c.champ = next[0];
}
// score: [us, them] or [us, them, our penalties, their penalties]
export function finish(c, score, rnd = Math.random) {
  const at = c.round, won = winner(score) === 0; playRound(c, score, rnd);
  if (!won) { c.out = at; while (!over(c)) playRound(c, null, rnd); }
  return won;
}
