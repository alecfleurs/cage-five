import { make } from './tactics.js';
export const SIDE = 7;                             // players in a team. In a five-a-side friendly the first five play
// All teams and players are invented. str -1..1 nudges how hard a team is, style is how it likes to play (see STYLES in sim.js).
export const SHIRTS = ['#ff5a3c', '#ffd23f', '#2f6bff', '#ffffff', '#c2185b', '#7a3cff', '#1b1b22', '#ff9e2c', '#19b5c9', '#8a1c2b'];
export const SHORTS = ['#ffffff', '#1b1b22', '#2b2350', '#ff5a3c', '#ffd23f', '#2f6bff', '#8a1c2b', '#7a3cff'];
export const COST = v => v < 5 ? 1 : [2, 3, 5, 8, 12][v - 5];                // training points to go from v to v + 1
export const DEFAULT = { name: 'Kites', shirt: '#ff5a3c', shorts: '#ffffff', names: ['Vuk', 'Marko', 'Luka', 'Stefan', 'Nikola', 'Filip', 'Pavle'] };
export const RIVALS = [null,
  { name: 'Storks',  shirt: '#ffffff', alt: '#ff9e2c', shorts: '#8a1c2b', str: -1,  style: 0, tac: make(4, { press: 0 }), tac7: make(1, { press: 0 }, 7), names: ['Bram', 'Joost', 'Daan', 'Pim', 'Sietse', 'Ruben', 'Teun'], skills: [[6,5,4,6],[4,5,4,7],[5,5,4,5],[5,5,4,5],[4,5,6,4],[4,5,4,7],[5,6,4,5]] },
  { name: 'Otters',  shirt: '#19b5c9', alt: '#ffffff', shorts: '#1b1b22', str: -.7, style: 1, tac: make(0), tac7: make(0, {}, 7), names: ['Eoin', 'Callum', 'Rory', 'Finn', 'Dara', 'Cian', 'Oisin'], skills: [[5,5,4,5],[5,5,4,5],[7,6,5,4],[5,7,4,5],[5,5,6,4],[5,5,4,6],[5,6,5,5]] },
  { name: 'Herons',  shirt: '#c2185b', alt: '#ffffff', shorts: '#ffffff', str: -.3, style: 2, tac: make(3, { width: 2 }), tac7: make(4, { width: 2 }, 7), names: ['Paulo', 'Rui', 'Tiago', 'Nuno', 'Davi', 'Vasco', 'Joel'], skills: [[5,5,4,4],[4,5,4,5],[8,5,5,3],[6,6,5,4],[5,5,7,3],[5,5,4,5],[6,6,5,4]] },
  { name: 'Owls',    shirt: '#ffd23f', alt: '#7a3cff', shorts: '#2b2350', str: 0,   style: 1, tac: make(2, { build: 0 }), tac7: make(3, { build: 0 }, 7), names: ['Otto', 'Emil', 'Jonas', 'Felix', 'Kurt', 'Henrik', 'Lars'], skills: [[5,5,4,7],[5,6,4,6],[5,7,5,5],[5,5,5,5],[5,5,6,4],[5,6,4,6],[5,7,4,5]] },
  { name: 'Anvils',  shirt: '#1b1b22', alt: '#ffd23f', shorts: '#ff9e2c', str: .3,  style: 0, tac: make(1, { press: 0, build: 2 }), tac7: make(1, { press: 0, build: 2 }, 7), names: ['Gunnar', 'Sven', 'Leif', 'Axel', 'Nils', 'Bjorn', 'Rolf'], skills: [[4,5,4,8],[4,4,4,9],[5,5,5,6],[5,5,5,6],[5,4,7,5],[4,4,4,8],[5,4,5,7]] },
  { name: 'Lynxes',  shirt: '#7a3cff', alt: '#ffffff', shorts: '#ffd23f', str: .6,  style: 2, tac: make(0, { press: 2, width: 2 }), tac7: make(0, { press: 2, width: 2 }, 7), names: ['Mateo', 'Hugo', 'Iker', 'Pablo', 'Leo', 'Marc', 'Oriol'], skills: [[5,6,4,5],[6,6,4,6],[8,6,6,4],[7,8,5,4],[7,5,7,3],[6,6,4,6],[6,8,5,5]] },
  { name: 'Comets',  shirt: '#2f6bff', alt: '#ffffff', shorts: '#ffffff', str: 1,   style: 2, tac: make(3, { build: 2 }), tac7: make(2, { build: 2 }, 7), names: ['Kofi', 'Ade', 'Yaw', 'Sami', 'Zuri', 'Tau', 'Jabari'], skills: [[5,6,4,7],[6,6,5,7],[8,6,6,5],[7,7,6,5],[7,6,9,4],[7,6,4,7],[7,8,6,6]] },
];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const apart = (a, b) => { const [p, q] = [rgb(a), rgb(b)]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
export const inkOn = h => { const [r, g, b] = rgb(h); return r * .3 + g * .59 + b * .11 > 125 ? '#1b1430' : '#fff7ea'; };
// what both sides wear: the rival changes shirt when the two look alike, and keepers get the colours that stand out most
export function kits(us, rival) {
  const shirt = apart(us.shirt, rival.shirt) < 170 && apart(us.shirt, rival.alt) > apart(us.shirt, rival.shirt) ? rival.alt : rival.shirt, left = ['#b8f04a', '#39c2d7', '#ff8ad0', '#8d8d99', '#ffb000'];
  const pick = () => left.splice(left.map(c => Math.min(apart(c, us.shirt), apart(c, shirt))).reduce((m, v, i, a) => v > a[m] ? i : m, 0), 1)[0];
  return [{ shirt: us.shirt, shorts: us.shorts, gk: pick() }, { shirt, shorts: rival.shorts, gk: pick() }];
}
export function cleanTeam(t) {
  const hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d, txt = (v, d) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 12) || d;
  // the sixth and seventh man join a team from before seven a side a little below its level
  const five = [].concat(...(Array.isArray(t?.skills) ? t.skills.slice(0, 5).filter(Array.isArray) : [])).filter(v => v >= 1 && v <= 10), avg = five.length === 20 ? five.reduce((a, b) => a + b, 0) / 20 : 5, base = Math.max(5, Math.round(avg) - 1), grown = avg > 5.2;
  return { name: txt(t?.name, DEFAULT.name), shirt: hex(t?.shirt, DEFAULT.shirt), shorts: hex(t?.shorts, DEFAULT.shorts), names: DEFAULT.names.map((d, i) => txt(t?.names?.[i], d)), skills: DEFAULT.names.map((_, i) => [0, 1, 2, 3].map(k => { const v = Math.round(+t?.skills?.[i]?.[k]); return v >= 1 && v <= 10 ? v : i > 4 ? Math.min(10, base + (grown ? [[0, 0, -1, 1], [0, 1, 0, 0]][i - 5][k] : 0)) : 5; })), looks: DEFAULT.names.map((_, i) => { const v = t?.looks?.[i]; return Number.isInteger(v) && v >= 0 && v < 1000 ? v : i > 4 ? [47, 231][i - 5] : i; }) };
}

// the player a team should be watched for, and what he is good at
export const star = t => { let b = [0, 0, 0]; t.skills.forEach((p, i) => p.forEach((v, k) => { if (v > b[0]) b = [v, i, k]; })); return b[0] > 6 ? { name: t.names[b[1]], what: b[1] === 0 && b[2] === 3 ? 'goalkeeping' : ['pace', 'passing', 'shooting', 'defending'][b[2]], value: b[0] } : null; };
