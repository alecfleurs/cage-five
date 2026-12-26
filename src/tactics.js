// Formation and instructions, for five or seven a side. at: where the field players stand, forward / sideways in metres, own goal at -23, left is -z.
export const SHAPES = [
  { name: '1-2-1', about: 'One back, two wide, one striker. Good all round.', at: [[-11, 0], [-1, -8], [-1, 8], [8, 0]] },
  { name: '2-2', about: 'Two backs, two strikers. Solid and direct, thin in midfield.', at: [[-10, 5], [-10, -5], [6, 6], [6, -6]] },
  { name: '2-1-1', about: 'Two backs behind a midfielder. Hard to break down.', at: [[-11, 5], [-11, -5], [-1, 0], [8, 0]] },
  { name: '1-1-2', about: 'Two strikers up front. Many chances, open at the back.', at: [[-11, 0], [6, -6], [-2, 0], [6, 6]] },
  { name: '3-1', about: 'Three backs and one striker. For holding a lead.', at: [[-13, 0], [-9, -8], [-9, 8], [6, 0]] },
];
// seven a side: the first four places are the same men as in the five, so a team can switch between the two
const SEVEN = [
  { name: '2-3-1', about: 'Two backs, three across midfield, one striker. Good all round.', at: [[-14, 5], [-2, -11], [-2, 11], [11, 0], [-14, -5], [-4, 0]] },
  { name: '3-2-1', about: 'A line of three at the back. Solid, and the two midfielders have to run a lot.', at: [[-15, 0], [-2, -6], [-2, 6], [11, 0], [-13, -10], [-13, 10]] },
  { name: '2-2-2', about: 'Two of everything. Direct, with company for the striker.', at: [[-14, 5], [-2, -9], [-2, 9], [10, 5], [-14, -5], [10, -5]] },
  { name: '2-1-2-1', about: 'One midfielder guards the backs, two play high and wide.', at: [[-15, 5], [2, -10], [2, 10], [12, 0], [-15, -5], [-7, 0]] },
  { name: '3-1-2', about: 'Three backs and two strikers for the counterattack. Thin in midfield.', at: [[-15, 0], [10, -6], [-3, 0], [10, 6], [-13, -10], [-13, 10]] },
];
export const shapes = n => n === 7 ? SEVEN : SHAPES;
export const PLAN = {
  press: { label: 'Without the ball', opts: ['Drop back', 'Balanced', 'Press high'], about: ['Everyone falls back behind the ball and guards the goal.', 'One player presses, the others each take a rival.', 'Two players hunt the ball. You win it earlier, but tire faster and leave space behind.'] },
  build: { label: 'After winning it', opts: ['Keep the ball', 'Balanced', 'Counterattack'], about: ['Teammates come close and offer short passes.', 'One or two runners go early.', 'Two players sprint forward the moment you win the ball.'] },
  width: { label: 'Width', opts: ['Narrow', 'Normal', 'Wide'], about: ['Close together, short passes.', 'Normal distances.', 'Stretches the rival, longer passes.'] },
};
export const DUTIES = ['Stays back', 'Balanced', 'Goes forward'];
const XR = { 5: [-16, 11], 7: [-20, 14] }, ZR = { 5: 10, 7: 13 }, sizeOf = tac => tac.at.length + 1;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const line = (x, n = 5) => x < (n > 5 ? -8 : -5.5) ? 0 : x < (n > 5 ? 5 : 3.5) ? 1 : 2;                 // back, midfield, front
export const spot = ([x, z], n = 5) => { const s = z < -3 ? 'Left ' : z > 3 ? 'Right ' : '', w = s && line(x, n) === 1 ? 'wing' : ['back', 'midfield', 'striker'][line(x, n)]; return s ? s + w : w[0].toUpperCase() + w.slice(1); };
export const places = tac => ['Keeper', ...tac.at.map(p => spot(p, sizeOf(tac)))];
export const shapeOf = tac => shapes(sizeOf(tac)).findIndex(s => s.at.every((p, i) => p[0] === tac.at[i][0] && p[1] === tac.at[i][1]));
export const make = (i = 0, o = {}, n = 5) => ({ at: shapes(n)[i].at.map(p => [...p]), duty: Array(n - 1).fill(1), press: 1, build: 1, width: 1, ...o });
export const place = (tac, k, x, z) => { const n = sizeOf(tac); tac.at[k] = [clamp(Math.round(x), ...XR[n]), clamp(Math.round(z), -ZR[n], ZR[n])]; };
export function cleanTac(t, n = 5) {
  const d = make(0, {}, n), ok = v => [0, 1, 2].includes(v), four = f => a => Array.isArray(a) && a.length === n - 1 && a.every(f);
  if (four(p => Array.isArray(p) && p.length === 2 && p.every(Number.isInteger) && p[0] >= XR[n][0] && p[0] <= XR[n][1] && Math.abs(p[1]) <= ZR[n])(t?.at)) d.at = t.at.map(p => [...p]);
  if (four(ok)(t?.duty)) d.duty = [...t.duty]; for (const k in PLAN) if (ok(t?.[k])) d[k] = t[k]; return d;
}
export const say = tac => { const i = shapeOf(tac); return [i < 0 ? 'Own formation' : shapes(sizeOf(tac))[i].name, ...['press', 'build'].filter(k => tac[k] !== 1).map(k => PLAN[k].opts[tac[k]].toLowerCase())].join(', '); };
