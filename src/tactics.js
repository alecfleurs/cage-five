// Formation and instructions. at: where the four field players stand, forward / sideways in metres, own goal at -23, left is -z.
export const SHAPES = [
  { name: '1-2-1', about: 'One back, two wide, one striker. Good all round.', at: [[-11, 0], [-1, -8], [-1, 8], [8, 0]] },
  { name: '2-2', about: 'Two backs, two strikers. Solid and direct, thin in midfield.', at: [[-10, 5], [-10, -5], [6, 6], [6, -6]] },
  { name: '2-1-1', about: 'Two backs behind a midfielder. Hard to break down.', at: [[-11, 5], [-11, -5], [-1, 0], [8, 0]] },
  { name: '1-1-2', about: 'Two strikers up front. Many chances, open at the back.', at: [[-11, 0], [6, -6], [-2, 0], [6, 6]] },
  { name: '3-1', about: 'Three backs and one striker. For holding a lead.', at: [[-13, 0], [-9, -8], [-9, 8], [6, 0]] },
];
export const PLAN = {
  press: { label: 'Without the ball', opts: ['Drop back', 'Balanced', 'Press high'], about: ['Everyone falls back behind the ball and guards the goal.', 'One player presses, the others each take a rival.', 'Two players hunt the ball. You win it earlier, but tire faster and leave space behind.'] },
  build: { label: 'After winning it', opts: ['Keep the ball', 'Balanced', 'Counterattack'], about: ['Teammates come close and offer short passes.', 'One or two runners go early.', 'Two players sprint forward the moment you win the ball.'] },
  width: { label: 'Width', opts: ['Narrow', 'Normal', 'Wide'], about: ['Close together, short passes.', 'Normal distances.', 'Stretches the rival, longer passes.'] },
};
export const DUTIES = ['Stays back', 'Balanced', 'Goes forward'];
export const XR = [-16, 11], ZR = 10;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const line = x => x < -5.5 ? 0 : x < 3.5 ? 1 : 2;                 // back, midfield, front
export const spot = ([x, z]) => { const s = z < -3 ? 'Left ' : z > 3 ? 'Right ' : '', w = s && line(x) === 1 ? 'wing' : ['back', 'midfield', 'striker'][line(x)]; return s ? s + w : w[0].toUpperCase() + w.slice(1); };
export const places = tac => ['Keeper', ...tac.at.map(spot)];
export const shapeOf = tac => SHAPES.findIndex(s => s.at.every((p, i) => p[0] === tac.at[i][0] && p[1] === tac.at[i][1]));
export const make = (i = 0, o = {}) => ({ at: SHAPES[i].at.map(p => [...p]), duty: [1, 1, 1, 1], press: 1, build: 1, width: 1, ...o });
export const place = (tac, k, x, z) => { tac.at[k] = [clamp(Math.round(x), ...XR), clamp(Math.round(z), -ZR, ZR)]; };
export function cleanTac(t) {
  const d = make(), ok = v => [0, 1, 2].includes(v), four = f => a => Array.isArray(a) && a.length === 4 && a.every(f);
  if (four(p => Array.isArray(p) && p.length === 2 && p.every(Number.isInteger) && p[0] >= XR[0] && p[0] <= XR[1] && Math.abs(p[1]) <= ZR)(t?.at)) d.at = t.at.map(p => [...p]);
  if (four(ok)(t?.duty)) d.duty = [...t.duty]; for (const k in PLAN) if (ok(t?.[k])) d[k] = t[k]; return d;
}
export const say = tac => { const i = shapeOf(tac); return [i < 0 ? 'Own formation' : SHAPES[i].name, ...['press', 'build'].filter(k => tac[k] !== 1).map(k => PLAN[k].opts[tac[k]].toLowerCase())].join(', '); };
