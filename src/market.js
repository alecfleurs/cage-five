// Transfers, reserves and youth. The seven starters live in the team (names, skills, looks); age, talent and the rest live in the career.
// A player: n name, s skills, age, tal talent 1-3, gk keeper, look appearance,
// xp progress to the next skill point 0-99, g goals since he last improved, ap matches played, gl goals in your team.
// fo skills he works on (at most two), mi minutes in full matches x 100, s0 skills when he joined, lg progress from the last matches,
// hs every change of a skill: season d, match r, skill k, new value v, why w (0 matches, 1 training points, 2 age).
import { pick } from './objectives.js'; import { SIDE } from './teams.js';
export const BENCH = 5, LIST = 5, GROW = [8, 6, 4], YOUNG = 23, OLD = 32;
const FIRST = ['Milan', 'Goran', 'Dusan', 'Petar', 'Ilija', 'Tomas', 'Jakub', 'Marek', 'Andrei', 'Radu', 'Emre', 'Kerem', 'Yusuf', 'Karim', 'Amine', 'Moussa', 'Kwame', 'Jamal', 'Andre', 'Rafa', 'Diego', 'Santi', 'Bruno', 'Caio', 'Enzo', 'Marco', 'Luca', 'Theo', 'Hugo', 'Oscar', 'Elias', 'Anton', 'Mika', 'Aleksi', 'Noah', 'Ben', 'Owen', 'Declan', 'Kenji', 'Haru', 'Minho', 'Ravi', 'Arjun', 'Samir', 'Omar', 'Zoran', 'Bojan', 'Vedran', 'Ivo', 'Matej'];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, int = (rnd, n) => Math.floor(rnd() * n), SHAPE = { gk: [0, 1, -1.5, 2.6], back: [0, 0, -1.3, 2], wing: [1.8, .8, -.3, -1.4], striker: [.6, -.3, 2.2, -1.8] };
export const kind = p => { if (p.gk) return 'Keeper'; const [a, b, c, d] = p.s; return d >= Math.max(a, b, c) ? 'Back' : c >= Math.max(a, b) ? 'Striker' : 'Wing'; };
export const worth = p => { const q = p.s.reduce((a, v, k) => a + (p.gk && k === 2 ? 0 : Math.max(0, v - 3) ** 2), 0) / 3; return Math.max(1, Math.round(q * (p.age < 29 ? 1 : p.age < OLD ? .75 : .4) + (p.age < YOUNG ? p.tal * 2 : 0))); };
export const price = p => Math.ceil(worth(p) * 1.25), sale = p => Math.max(1, Math.floor(worth(p) * .7));
export function person(rnd, taken, { base = 5, youth = false, gk } = {}) {
  const free = FIRST.filter(n => !taken.includes(n)), n = free.length ? free[int(rnd, free.length)] : 'New ' + int(rnd, 99), keeper = gk ?? rnd() < .2, sh = SHAPE[keeper ? 'gk' : ['back', 'wing', 'wing', 'striker'][int(rnd, 4)]];
  const age = youth ? 16 + int(rnd, 2) : 18 + int(rnd, 16), b = youth ? 4 : base + (rnd() - .5) * 2.4 - (age < 21 ? .8 : 0); return complete({ n, s: sh.map(d => clamp(Math.round(b + d * (youth ? .7 : 1) + (rnd() - .5) * 1.4), 1, 10)), age, tal: youth ? 2 + (rnd() < .45 ? 1 : 0) : 1 + int(rnd, 3), gk: keeper, xp: 0, g: 0, ap: 0, gl: 0, look: 10 + int(rnd, 990) }, true);
}
const everyone = (c, team) => [...team.names, ...c.bench.map(p => p.n), ...(c.market || []).map(p => p.n), ...(c.youth ? [c.youth.n] : [])];
export function refresh(c, team, rnd = Math.random) { c.market = []; for (let i = 0; i < LIST; i++) c.market.push(person(rnd, everyone(c, team), { base: 5.1 + c.div * .9 + Math.min(.8, c.season * .1) + i * .22, gk: i === 0 ? true : i > 2 ? false : undefined })); }
export const META = [[26, true], [24, false], [21, false], [22, false], [25, false], [23, false], [27, false]].map(([age, gk]) => ({ age, tal: 2, gk, xp: 0, g: 0, ap: 0, gl: 0 }));
const metaOf = ({ n, s, look, ...m }) => m;
const whole = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
// fills in, and checks, what a player from an older version does not have
export function complete(p, s = p?.s) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return p; const four = Array.isArray(s) && s.length === 4 ? s : [5, 5, 5, 5];
  return { ...p, fo: Array.isArray(p.fo) ? [...new Set(p.fo.filter(k => whole(k, 3)))].slice(0, 2) : [], mi: whole(p.mi, 1e6) ? p.mi : 0, s0: Array.isArray(p.s0) && p.s0.length === 4 && p.s0.every(v => whole(v, 10) && v > 0) ? [...p.s0] : [...four], lg: Array.isArray(p.lg) ? p.lg.filter(v => whole(v, 200)).slice(-6) : [],
    hs: Array.isArray(p.hs) ? p.hs.filter(h => h && whole(h.d, 1e4) && whole(h.r, 14) && whole(h.k, 3) && whole(h.v, 10) && whole(h.w, 2)).map(({ d, r, k, v, w }) => ({ d, r, k, v, w })).slice(-80) : [] };
}
export const note = (c, p, k, v, w) => { p.hs.push({ d: c.season, r: c.rd, k, v, w }); if (p.hs.length > 80) p.hs.shift(); };
export const focus = (p, k) => { p.fo = p.fo.includes(k) ? p.fo.filter(q => q !== k) : [...p.fo, k].slice(-2); };
// gives a player another name. Goals are counted by name, so the caller moves those lists: see from and to
export function rename(c, team, i, text) {
  const to = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 12), from = i < SIDE ? team.names[i] : c?.bench[i - SIDE]?.n; if (!from || !to || to === from) return null;
  const same = (c ? everyone(c, team) : team.names).find(n => n !== from && n.toLowerCase() === to.toLowerCase()); if (same) return { error: `There is already a player called ${same}.` };
  if (i < SIDE) team.names[i] = to; else c.bench[i - SIDE].n = to; return { from, to };
}
export const retally = (list, from, to) => { if (list && Object.hasOwn(list, from)) { const n = list[from]; delete list[from]; list[to] = (Object.hasOwn(list, to) ? list[to] : 0) + n; } };
// saves from 1.0 counted starts instead of progress
export const modern = p => { if (!p || typeof p !== 'object' || p.xp !== undefined || !Number.isInteger(p.st)) return p; const { st, ...q } = p; return { ...q, xp: Math.min(99, Math.round(st * 100 / (GROW[p.tal - 1] || 8))), g: 0, ap: 0, gl: 0 }; };
// gives a career from before transfers everything it needs
export function upgrade(c, team, rnd = Math.random) {
  for (const i of [5, 6]) { const others = [...team.names.filter((_, k) => k !== i), ...['bench', 'market'].flatMap(k => (c[k] || []).map(p => p.n)), c.youth?.n]; if (others.includes(team.names[i])) team.names[i] = ['Lazar', 'Uros', 'Nemanja', 'Mihajlo', 'Relja', 'Danilo'].find(n => !others.includes(n)) || team.names[i]; }
  c.coins ??= 6 + c.div * 8; c.meta ??= META.map(m => ({ ...m })); c.bench ??= []; c.meta = c.meta.map((m, i) => complete(m, team.skills[i])); c.bench = c.bench.map(p => complete(p)); if (c.youth === undefined) c.youth = person(rnd, [...team.names], { youth: true, gk: false }); if (!c.market) refresh(c, team, rnd); c.obj ??= pick(c, rnd); return c; }
export const starter = (c, team, i) => ({ n: team.names[i], s: team.skills[i], look: team.looks[i], ...c.meta[i] });
export function swap(c, team, i, b) { const out = starter(c, team, i), p = c.bench[b]; if (!p) return false; team.names[i] = p.n; team.skills[i] = p.s; team.looks[i] = p.look; c.meta[i] = metaOf(p); c.bench[b] = out; return true; }
export function move(c, team, i, j) { for (const a of [team.names, team.skills, team.looks, c.meta]) [a[i], a[j]] = [a[j], a[i]]; }
export function buy(c, k) { const p = c.market[k]; if (!p || price(p) > c.coins || c.bench.length >= BENCH) return false; c.coins -= price(p); c.market.splice(k, 1); c.bench.push(p); return true; }
export function sell(c, b) { const p = c.bench[b]; if (!p) return false; c.coins += sale(p); c.bench.splice(b, 1); return true; }
export function signYouth(c) { if (!c.youth || c.bench.length >= BENCH) return false; c.bench.push(c.youth); c.youth = null; return true; }
// a field player in goal, or no real keeper: his goalkeeping counts for less
export const inPlace = (p, slot) => slot === 0 && p.gk === false ? [p.s[0], p.s[1], p.s[2], Math.max(1, p.s[3] - 3)] : p.s;
export const matchSkills = (c, team) => team.skills.map((s, i) => i === 0 && c && !c.meta[0].gk ? [s[0], s[1], s[2], Math.max(1, s[3] - 3)] : s);
// progress from one match, in percent of a skill point: minutes count for everyone, goals speed it up, a clean sheet helps keeper and back
export const pace = p => p.age < YOUNG ? 100 / GROW[p.tal - 1] : p.age < 29 ? 6 : p.age < OLD ? 4 : 2;
export const gain = (p, share, goals, clean = false) => share <= 0 ? 0 : Math.max(1, Math.round(pace(p) * (Math.min(1, share) + Math.min(4, goals) * .25 + (clean ? .25 : 0))));
// crew: who played. i below SIDE starter, else reserve, share of the match, goals, slot he played in
export function progress(c, team, crew, clean, rnd = Math.random) {
  const better = []; for (const w of crew) { const p = w.i < SIDE ? c.meta[w.i] : c.bench[w.i - SIDE], s = w.i < SIDE ? team.skills[w.i] : p?.s; if (!p || w.share <= 0) continue; w.gain = gain(p, w.share, w.goals, clean && (w.back ?? (w.slot ?? w.i) < 2) && w.share > .5); p.ap++; p.mi += Math.round(Math.min(1, w.share) * 100); p.lg = [...p.lg, w.gain].slice(-6); p.gl += w.goals; p.g += w.goals; p.xp += w.gain;
    if (p.xp >= 100) { const b = improve({ n: w.i < SIDE ? team.names[w.i] : p.n, s, gk: p.gk, g: p.g, fo: p.fo }, rnd); p.xp = b ? p.xp - 100 : 99; if (b) { p.g = 0; better.push(b); note(c, p, b.k, b.v, 0); } } } return better;
}
// the skills he works on come first; without a choice the weaker ones do, and scorers tend to get better at shooting
export const aims = p => { const can = [0, 1, 2, 3].filter(k => p.s[k] < 10 && !(p.gk && k === 2)), f = can.filter(k => p.fo?.includes(k)); return f.length ? f : can; };
const improve = (p, rnd) => { const can = aims(p), k = p.g >= 2 && can.includes(2) && rnd() < .55 ? 2 : can.sort((a, b) => p.s[b] + rnd() * 5 - p.s[a] - rnd() * 5)[0]; if (k === undefined) return null; p.s[k]++; return { n: p.n, k, v: p.s[k] }; };
// after a league match: coins, and progress for everyone who played. Call after career.play.
export function afterMatch(c, team, us, them, rnd = Math.random, crew = null) {
  const coins = (us > them ? 2 : us === them ? 1 : 0) + (us > them && c.div ? 1 : 0); c.coins += coins; const better = [];
better.push(...progress(c, team, crew || team.names.map((_, i) => ({ i, share: 1, goals: 0 })), them === 0, rnd)); if (c.rd % 2 === 0) refresh(c, team, rnd); return { coins, better };
}
// between seasons: prize money, everyone a year older, veterans lose a little, one new youth player
export function afterSeason(c, team, pos, rnd = Math.random) {
  const prize = ([14, 10, 7, 4][pos - 1] || 2) + c.div * 2, slower = []; c.coins += prize;
  const year = (m, p) => { m.age++; if (m.age >= OLD) for (let q = m.age >= 35 ? 2 : 1; q > 0; q--) { const k = [0, 0, 1, 2, 3][int(rnd, 5)]; if (p.s[k] > 1) { p.s[k]--; note(c, m, k, p.s[k], 2); slower.push({ n: p.n, k, v: p.s[k] }); } } };
  c.meta.forEach((m, i) => year(m, { n: team.names[i], s: team.skills[i] })); c.bench.forEach(p => year(p, p)); c.youth = null; c.youth = person(rnd, everyone(c, team), { youth: true }); refresh(c, team, rnd); c.obj = pick(c, rnd); return { prize, slower, youth: c.youth };
}
