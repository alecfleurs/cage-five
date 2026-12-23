// Transfers, reserves and youth. The five starters live in the team (names, skills, looks); age, talent and the rest live in the career.
// A player: n name, s skills, age, tal talent 1-3, gk keeper, st matches started since he last improved, look appearance.
export const BENCH = 3, LIST = 5, GROW = [8, 6, 4], YOUNG = 23, OLD = 32;
const FIRST = ['Milan', 'Goran', 'Dusan', 'Petar', 'Ilija', 'Tomas', 'Jakub', 'Marek', 'Andrei', 'Radu', 'Emre', 'Kerem', 'Yusuf', 'Karim', 'Amine', 'Moussa', 'Kwame', 'Jamal', 'Andre', 'Rafa', 'Diego', 'Santi', 'Bruno', 'Caio', 'Enzo', 'Marco', 'Luca', 'Theo', 'Hugo', 'Oscar', 'Elias', 'Anton', 'Mika', 'Aleksi', 'Noah', 'Ben', 'Owen', 'Declan', 'Kenji', 'Haru', 'Minho', 'Ravi', 'Arjun', 'Samir', 'Omar', 'Zoran', 'Bojan', 'Vedran', 'Ivo', 'Matej'];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, int = (rnd, n) => Math.floor(rnd() * n), SHAPE = { gk: [0, 1, -1.5, 2.6], back: [0, 0, -1.3, 2], wing: [1.8, .8, -.3, -1.4], striker: [.6, -.3, 2.2, -1.8] };
export const kind = p => { if (p.gk) return 'Keeper'; const [a, b, c, d] = p.s; return d >= Math.max(a, b, c) ? 'Back' : c >= Math.max(a, b) ? 'Striker' : 'Wing'; };
export const worth = p => { const q = p.s.reduce((a, v, k) => a + (p.gk && k === 2 ? 0 : Math.max(0, v - 3) ** 2), 0) / 3; return Math.max(1, Math.round(q * (p.age < 29 ? 1 : p.age < OLD ? .75 : .4) + (p.age < YOUNG ? p.tal * 2 : 0))); };
export const price = p => Math.ceil(worth(p) * 1.25), sale = p => Math.max(1, Math.floor(worth(p) * .7));
export function person(rnd, taken, { base = 5, youth = false, gk } = {}) {
  const free = FIRST.filter(n => !taken.includes(n)), n = free.length ? free[int(rnd, free.length)] : 'New ' + int(rnd, 99), keeper = gk ?? rnd() < .2, sh = SHAPE[keeper ? 'gk' : ['back', 'wing', 'wing', 'striker'][int(rnd, 4)]];
  const age = youth ? 16 + int(rnd, 2) : 18 + int(rnd, 16), b = youth ? 4 : base + (rnd() - .5) * 2.4 - (age < 21 ? .8 : 0); return { n, s: sh.map(d => clamp(Math.round(b + d * (youth ? .7 : 1) + (rnd() - .5) * 1.4), 1, 10)), age, tal: youth ? 2 + (rnd() < .45 ? 1 : 0) : 1 + int(rnd, 3), gk: keeper, st: 0, look: 10 + int(rnd, 990) };
}
const everyone = (c, team) => [...team.names, ...c.bench.map(p => p.n), ...(c.market || []).map(p => p.n), ...(c.youth ? [c.youth.n] : [])];
export function refresh(c, team, rnd = Math.random) { c.market = []; for (let i = 0; i < LIST; i++) c.market.push(person(rnd, everyone(c, team), { base: 5.1 + c.div * .9 + Math.min(.8, c.season * .1) + i * .22, gk: i === 0 ? true : i > 2 ? false : undefined })); }
const META = [[26, true], [24, false], [21, false], [22, false], [25, false]].map(([age, gk]) => ({ age, tal: 2, gk, st: 0 }));
// gives a career from before transfers everything it needs
export function upgrade(c, team, rnd = Math.random) { c.coins ??= 6 + c.div * 8; c.meta ??= META.map(m => ({ ...m })); c.bench ??= []; if (c.youth === undefined) c.youth = person(rnd, [...team.names], { youth: true, gk: false }); if (!c.market) refresh(c, team, rnd); return c; }
export const starter = (c, team, i) => ({ n: team.names[i], s: team.skills[i], look: team.looks[i], ...c.meta[i] });
export function swap(c, team, i, b) { const out = starter(c, team, i), p = c.bench[b]; if (!p) return false; team.names[i] = p.n; team.skills[i] = p.s; team.looks[i] = p.look; c.meta[i] = { age: p.age, tal: p.tal, gk: p.gk, st: p.st }; c.bench[b] = out; return true; }
export function move(c, team, i, j) { for (const a of [team.names, team.skills, team.looks, c.meta]) [a[i], a[j]] = [a[j], a[i]]; }
export function buy(c, k) { const p = c.market[k]; if (!p || price(p) > c.coins || c.bench.length >= BENCH) return false; c.coins -= price(p); c.market.splice(k, 1); c.bench.push(p); return true; }
export function sell(c, b) { const p = c.bench[b]; if (!p) return false; c.coins += sale(p); c.bench.splice(b, 1); return true; }
export function signYouth(c) { if (!c.youth || c.bench.length >= BENCH) return false; c.bench.push(c.youth); c.youth = null; return true; }
// a field player in goal, or no real keeper: his goalkeeping counts for less
export const matchSkills = (c, team) => team.skills.map((s, i) => i === 0 && c && !c.meta[0].gk ? [s[0], s[1], s[2], Math.max(1, s[3] - 3)] : s);
const improve = (p, rnd) => { const k = [0, 1, 2, 3].filter(k => p.s[k] < 10 && !(p.gk && k === 2)).sort((a, b) => p.s[b] + rnd() * 5 - p.s[a] - rnd() * 5)[0]; if (k === undefined) return null; p.s[k]++; return { n: p.n, k, v: p.s[k] }; };
// after a league match: coins, and the young ones who played may get better. Call after career.play.
export function afterMatch(c, team, us, them, rnd = Math.random) {
  const coins = (us > them ? 2 : us === them ? 1 : 0) + (us > them && c.div ? 1 : 0); c.coins += coins; const better = [];
  c.meta.forEach((m, i) => { if (m.age >= YOUNG) return; m.st++; if (m.st >= GROW[m.tal - 1]) { m.st = 0; const g = improve({ n: team.names[i], s: team.skills[i], gk: m.gk }, rnd); if (g) better.push(g); } }); if (c.rd % 2 === 0) refresh(c, team, rnd); return { coins, better };
}
// between seasons: prize money, everyone a year older, veterans lose a little, one new youth player
export function afterSeason(c, team, pos, rnd = Math.random) {
  const prize = ([14, 10, 7, 4][pos - 1] || 2) + c.div * 2, slower = []; c.coins += prize;
  const year = (m, p) => { m.age++; if (m.age >= OLD) for (let q = m.age >= 35 ? 2 : 1; q > 0; q--) { const k = [0, 0, 1, 2, 3][int(rnd, 5)]; if (p.s[k] > 1) { p.s[k]--; slower.push({ n: p.n, k, v: p.s[k] }); } } };
  c.meta.forEach((m, i) => year(m, { n: team.names[i], s: team.skills[i] })); c.bench.forEach(p => year(p, p)); c.youth = null; c.youth = person(rnd, everyone(c, team), { youth: true }); refresh(c, team, rnd); return { prize, slower, youth: c.youth };
}
