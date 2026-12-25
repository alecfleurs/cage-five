// Everything the game remembers, checked field by field. Used when the game starts and when a backup file is loaded.
import { cleanTeam } from './teams.js'; import * as Cup from './cup.js'; import * as Car from './career.js'; import { cleanTac } from './tactics.js'; import { BENCH, LIST, modern, complete } from './market.js'; import { okObjectives } from './objectives.js';
export const DEFAULTS = { level: 1, mins: 3, mute: 0, help: 0, style: 1, cam: 1, pens: 1, replay: 1, gfx: 1, weather: 0, sets: 1, size: 1, hand: 0, curl: 1, tap: 1 };
const ALLOWED = { level: [0, 1, 2], mins: [2, 3, 5], mute: [0, 1], help: null, style: [0, 1, 2], cam: [0, 1, 2], pens: [0, 1], replay: [0, 1], gfx: [0, 1], weather: [0, 1, 2, 3, 4], sets: [0, 1], size: [0, 1, 2], hand: [0, 1], curl: [0, 1, 2, 3], tap: [0, 1, 2] };
const whole = (v, max = 1e6) => Number.isInteger(v) && v >= 0 && v <= max, num = (v, d = 0) => whole(v) ? v : d, team = v => whole(v, 7), arr = (v, n, f) => Array.isArray(v) && v.length === n && v.every(f);
const tally = o => Object.fromEntries(Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {}).filter(([k, v]) => k.length <= 12 && k !== '__proto__' && whole(v)).slice(0, 200));
const okCar = c => Car.validCareer(c) && whole(c.level, 2) && whole(c.div, 2) && whole(c.rd, Car.ROUNDS) && whole(c.season) && whole(c.points) && c.fx.every(r => arr(r, 4, p => arr(p, 2, team)) && new Set(r.flat()).size === 8) && c.tab.every(t => arr(t, 7, v => whole(v))) && Array.isArray(c.last) && c.last.every(m => arr(m, 4, v => whole(v)) && team(m[0]) && team(m[1])) && c.hist.every(h => h && whole(h.season) && whole(h.div, 2) && whole(h.pos, 8));
const okCup = c => Cup.validCup(c) && whole(c.level, 2) && whole(c.round, 3) && c.r.every((r, i) => arr(r, 8 >> i, team)) && c.r[0].includes(0) && c.res.length === c.round && c.res.every((r, i) => arr(r, 4 >> i, s => Array.isArray(s) && (s.length === 2 || s.length === 4) && s.every(v => whole(v)))) && Number.isInteger(c.out) && c.out >= -1 && c.out < 3 && Number.isInteger(c.champ) && c.champ >= -1 && c.champ < 8 && (c.champ >= 0) === (c.round === 3) && (c.champ >= 0 || c.r[c.round].includes(0));
// transfers: a broken part is dropped and made again, the career itself survives
const okMan = p => !!p && typeof p.n === 'string' && p.n.length > 0 && p.n.length <= 12 && arr(p.s, 4, v => whole(v, 10) && v > 0) && okMeta(p) && whole(p.look, 999), okMeta = m => !!m && whole(m.age, 60) && whole(m.tal, 3) && m.tal > 0 && typeof m.gk === 'boolean' && whole(m.xp, 99) && whole(m.g) && whole(m.ap) && whole(m.gl);
const men = (v, max) => Array.isArray(v) && v.length <= max && v.every(okMan);
function career(c, t) { const o = { ...c, goals: tally(c.goals) }; for (const k of ['meta', 'bench', 'market']) if (Array.isArray(o[k])) o[k] = o[k].map((p, i) => complete(modern(p), k === 'meta' ? t.skills[i] : p?.s)); o.youth = complete(modern(o.youth)); if (o.youth === undefined) delete o.youth; if (o.obj !== undefined && !okObjectives(o.obj)) delete o.obj; if (!whole(o.coins)) delete o.coins; if (!arr(o.meta, 5, okMeta)) delete o.meta; if (!men(o.bench, BENCH)) delete o.bench; if (!men(o.market, LIST)) delete o.market; if ('youth' in o && o.youth !== null && !okMan(o.youth)) delete o.youth; return o; }
export function clean(raw) {
  const s = raw && typeof raw === 'object' ? raw : {}, o = { ...DEFAULTS }; for (const k in ALLOWED) if (ALLOWED[k] ? ALLOWED[k].includes(s[k]) : whole(s[k], 99)) o[k] = s[k];
  o.team = cleanTeam(s.team); o.won = arr(s.won, 3, v => whole(v)) ? s.won : [0, 0, 0]; o.car = okCar(s.car) ? career(s.car, o.team) : null; o.tac = cleanTac(s.tac); o.cup = okCup(s.cup) ? { ...s.cup, goals: tally(s.cup.goals) } : null;
  const r = s.rec || {}; o.rec = { big: arr(r.big?.slice?.(0, 2), 2, v => whole(v)) && typeof r.big[2] === 'string' ? [r.big[0], r.big[1], r.big[2].slice(0, 12)] : null, scorers: tally(r.scorers) }; for (const k of ['p', 'w', 'd', 'l', 'gf', 'ga', 'streak', 'best', 'hat']) o.rec[k] = num(r[k]);
  // trophies: older saves only counted them
  const okT = t => !!t && (t.k === 'cup' || t.k === 'league') && whole(t.x, 2) && typeof t.team === 'string' && t.team.length <= 12 && whole(t.season) && (t.date === '' || /^\d{4}-\d\d-\d\d$/.test(t.date));
  o.trophies = Array.isArray(s.trophies) ? s.trophies.filter(okT).slice(-500) : [...o.won.flatMap((n, x) => Array.from({ length: Math.min(n, 99) }, () => ({ k: 'cup', x, team: o.team.name, season: 0, date: '' }))), ...(o.car ? o.car.hist.filter(h => h.pos === 1).map(h => ({ k: 'league', x: h.div, team: o.team.name, season: h.season, date: '' })) : [])];
  o.pads = {}; for (const k of ['bS', 'bP', 'bR', 'bK']) { const p = s.pads?.[k]; if (Array.isArray(p) && p.length === 2 && p.every(v => typeof v === 'number' && v >= 0 && v <= 1)) o.pads[k] = p; }
  o.saved = typeof s.saved === 'string' && /^\d{4}-\d\d-\d\d$/.test(s.saved) ? s.saved : ''; return o;
}
export const pack = (cfg, date) => JSON.stringify({ game: 'cage-five', format: 1, date, data: cfg });
// returns the data and what was in the file, or an explanation
export function unpack(text) {
  let j; try { j = JSON.parse(text); } catch { return { error: 'This is not a Cage Five backup, or the file is damaged.' }; }
  if (j?.game !== 'cage-five' || !j.data || typeof j.data !== 'object') return { error: 'This is not a Cage Five backup.' }; if (j.format > 1) return { error: 'This backup comes from a newer version of the game. Update the game first.' };
  const data = clean(j.data), lost = [j.data.car && !data.car && 'career', j.data.cup && !data.cup && 'cup'].filter(Boolean); return { data, date: typeof j.date === 'string' ? j.date.slice(0, 10) : '', lost };
}
export const summary = c => [c.team.name, c.car ? `season ${c.car.season} in the ${Car.DIVS[c.car.div]}, match ${Math.min(c.car.rd + 1, 14)}` : 'no career', `${c.rec.p} match${c.rec.p === 1 ? '' : 'es'} played`].join(', ');
