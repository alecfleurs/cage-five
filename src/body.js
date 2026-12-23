// The player's body: one smooth skin over 15 bones, plus a painted texture for kit, number, face and boots.
import * as THREE from 'three';
import { J } from './pose.js';
const TX = 512, REG = { shirt: [0, 0, 512, 200], shorts: [0, 204, 250, 56], sleeve: [256, 204, 250, 56], sock: [0, 264, 250, 56], skin: [256, 264, 120, 56], boot: [384, 264, 120, 56], hair: [0, 324, 120, 52], fore: [128, 324, 120, 52], hand: [256, 324, 120, 52], face: [0, 380, 256, 130] };
const BONES = [[-1, 0, .93, 0], [0, 0, 1.06, 0], [1, 0, 1.24, 0], [2, 0, 1.48, 0], [3, .01, 1.55, 0], [0, 0, .93, .095], [5, 0, .5, .1], [6, 0, .09, .1], [0, 0, .93, -.095], [8, 0, .5, -.1], [9, 0, .09, -.1], [2, 0, 1.42, .185], [11, 0, 1.145, .2], [2, 0, 1.42, -.185], [13, 0, 1.145, -.2]];
const SEG = 14;
class Skin {
  constructor() { this.p = []; this.uv = []; this.si = []; this.sw = []; this.ix = []; this.seams = []; }
  vert(x, y, z, u, v, w, reg) { const r = REG[reg]; this.p.push(x, y, z); this.uv.push((r[0] + 2 + clamp01(u) * (r[2] - 4)) / TX, 1 - (r[1] + 2 + clamp01(v) * (r[3] - 4)) / TX); for (let i = 0; i < 4; i++) { this.si.push(w[i]?.[0] ?? 0); this.sw.push(w[i]?.[1] ?? 0); } return this.p.length / 3 - 1; }
  // rings: {c: centre, a: radius along x (or y for the boot), b: radius along z, w: bone weights, sq: squareness}
  loft(rings, reg, { axis = 'y', caps = [1, 1], shape, vr = [0, 1] } = {}) {
    const start = this.ix.length, first = this.p.length / 3, n = rings.length;
    rings.forEach((r, i) => { const s0 = this.p.length / 3; for (let j = 0; j <= SEG; j++) { const u = j / SEG, th = (u * 2 - .5) * Math.PI, c = Math.cos(th), s = Math.sin(th), e = 2 / (r.sq || 2), ca = Math.sign(c) * Math.abs(c) ** e, sa = Math.sign(s) * Math.abs(s) ** e; let o = axis === 'y' ? [r.c[0] + ca * r.a, r.c[1], r.c[2] + sa * r.b] : [r.c[0], r.c[1] + ca * r.a, r.c[2] + sa * r.b]; if (shape) o = shape(o, r, th); this.vert(...o, 1 - u, vr[0] + (vr[1] - vr[0]) * i / (n - 1), r.w, reg); } this.seams.push([s0, s0 + SEG]); });
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < SEG; j++) { const a = first + i * (SEG + 1) + j, b = a + SEG + 1; this.ix.push(a, b, a + 1, a + 1, b, b + 1); }
    for (const e of [0, 1]) if (caps[e]) { const i = e ? n - 1 : 0, r = rings[i], m = this.vert(...r.c, .5, vr[e], r.w, reg), s = first + i * (SEG + 1); for (let j = 0; j < SEG; j++) e ? this.ix.push(m, s + j + 1, s + j) : this.ix.push(m, s + j, s + j + 1); }
    this.face(start);
  }
  ball(rows, cols, fn, w, reg) { const start = this.ix.length, first = this.p.length / 3; for (let i = 0; i <= rows; i++) { const s0 = this.p.length / 3; for (let j = 0; j <= cols; j++) { const ph = i / rows * Math.PI, th = (j / cols * 2 - .5) * Math.PI, d = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)]; this.vert(...fn(d), 1 - j / cols, i / rows, w, reg); } this.seams.push([s0, s0 + cols]); } for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = first + i * (cols + 1) + j, b = a + cols + 1; this.ix.push(a, b, a + 1, a + 1, b, b + 1); } this.face(start); }
  face(start) { let v = 0; const P = this.p, c = [0, 0, 0], n = this.ix.length - start; for (let i = start; i < this.ix.length; i++) for (let k = 0; k < 3; k++) c[k] += P[this.ix[i] * 3 + k] / n; for (let i = start; i < this.ix.length; i += 3) { const [a, b, d] = [0, 1, 2].map(k => [0, 1, 2].map(q => P[this.ix[i + k] * 3 + q] - c[q])); v += a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) + a[2] * (b[0] * d[1] - b[1] * d[0]); } if (v < 0) for (let i = start; i < this.ix.length; i += 3) { const t = this.ix[i + 1]; this.ix[i + 1] = this.ix[i + 2]; this.ix[i + 2] = t; } }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); g.setIndex(this.ix); g.computeVertexNormals(); const N = g.attributes.normal; for (const [a, b] of this.seams) { const v = new THREE.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); } return g; }
}
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, sm = (a, b, v) => { v = clamp01((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const headAt = d => {                                  // a skull with a jaw, brow and nose rather than a ball
  const [x, y, z] = d, jaw = sm(.05, .95, -y); let X = x * (x < 0 ? .108 : .1), Y = y * .13, Z = z * (.083 - jaw * .026);
  if (x > 0) { X += .017 * Math.exp(-((z / .17) ** 2) - ((y + .16) / .15) ** 2) + .006 * Math.exp(-((z / .3) ** 2) - ((y + .42) / .1) ** 2) + jaw * .016 * x - .0045 * Math.exp(-(((Math.abs(z) - .33) / .17) ** 2) - ((y - .06) / .12) ** 2); } else X *= 1 - jaw * .35;
  return [X + .012, Y + 1.665, Z];
};
const cache = {};
function geometry(hair) {
  if (cache[hair]) return cache[hair]; const s = new Skin(), W = (...a) => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };
  s.loft([[.858, .131, .188, W(0, 1), 0], [.9, .127, .182, W(0, 1), 0], [.95, .118, .17, W(0, 1), 0], [1.03, .108, .155, W(0, .5, 1, .5), 0], [1.12, .11, .158, W(1, .7, 2, .3), .004], [1.21, .119, .172, W(1, .3, 2, .7), .008], [1.3, .125, .186, W(2, 1), .01], [1.37, .119, .189, W(2, 1), .004], [1.425, .1, .172, W(2, 1), -.004], [1.465, .076, .122, W(2, 1), -.006], [1.495, .058, .068, W(2, .6, 3, .4), 0], [1.505, .05, .056, W(2, .4, 3, .6), 0]].map(([y, a, b, w, x]) => ({ c: [x, y, 0], a, b, w, sq: 2.5 })).reverse(), 'shirt', { caps: [0, 1] });
  s.loft([[1.455, .055, .056], [1.5, .05, .052], [1.56, .05, .05], [1.6, .052, .05]].map(([y, a, b], i) => ({ c: [i * .004, y, 0], a, b, w: W(3, i > 2 ? .4 : .9, 4, i > 2 ? .6 : .1) })).reverse(), 'skin');
  s.ball(22, 32, headAt, W(4, 1), 'face');
  for (const k of [-1, 1]) s.ball(5, 8, d => [d[0] * .02 + .002, 1.66 + d[1] * .032, k * .084 + d[2] * .011], W(4, 1), 'skin');
  if (hair !== 'none') s.ball(16, 24, d => { const [x, y, z] = d, line = x > 0 ? .5 - .75 * Math.min(1, Math.abs(z) * 1.15) ** 3 : -.28 - (hair === 'long' ? .5 : 0), m = sm(line - .1, line + .12, y), rough = hair === 'curly' ? .035 * (Math.sin(x * 19) + Math.sin(y * 23 + 2) + Math.sin(z * 21 + 4)) : hair === 'short' ? .02 * Math.sin(z * 26 + x * 9) : 0, th = { short: 1.1, curly: 1.25, long: 1.12, quiff: 1.09 + .2 * Math.max(0, x) * Math.max(0, y) }[hair] + rough, q = headAt(d), f = .86 + (th - .86) * m; return [(q[0] - .01) * f + .01, (q[1] - 1.665) * f + 1.665 - (hair === 'long' && x < 0 ? .05 * Math.max(0, -y) : 0), q[2] * f]; }, W(4, 1), 'hair');
  if (hair === 'long') s.ball(6, 8, d => [-.135 + d[0] * .035, 1.7 + d[1] * .04, d[2] * .035], W(4, 1), 'hair');
  s.loft([[.965, .1, .15, 0], [.9, .112, .165, 0], [.85, .112, .16, 0], [.815, .08, .07, 0], [.8, .05, .03, 0]].map(([y, a, b, x]) => ({ c: [x, y, 0], a, b, w: W(0, 1), sq: 2.4 })), 'shorts', { vr: [0, .5] });
  for (const k of [1, -1]) {
    const T = k > 0 ? 5 : 8, S = T + 1, F = T + 2, A = k > 0 ? 11 : 13, E = A + 1, z = k * .097;
    s.loft([[.9, .104, .07, .3], [.83, .115, .092, .6], [.75, .113, .095, .85], [.67, .111, .097, .95], [.6, .114, .1, 1], [.597, .1, .088, 1]].map(([y, a, b, q]) => ({ c: [0, y, z], a, b, w: W(0, 1 - q, T, q) })), 'shorts');
    s.loft([[.72, .08, .076, 1, .008], [.64, .076, .072, 1, .008], [.57, .066, .063, .95, .005], [.53, .059, .057, .75, .004], [.5, .058, .055, .5, .006], [.47, .054, .053, .25, .002], [.43, .053, .052, .05, -.004]].map(([y, a, b, q, x]) => ({ c: [x, y, k * .1], a, b, w: W(T, q, S, 1 - q) })), 'skin');
    s.loft([[.452, .057, .056, 0, -.002], [.44, .058, .057, 0, -.004], [.38, .062, .058, 0, -.014], [.32, .06, .055, 0, -.014], [.24, .048, .045, 0, -.008], [.16, .04, .037, 0, -.002], [.1, .04, .036, .4, 0], [.07, .042, .036, .8, .002]].map(([y, a, b, q, x]) => ({ c: [x, y, k * .1], a, b, w: W(S, 1 - q, F, q) })), 'sock');
    s.loft([[-.078, .05, .018, .016], [-.068, .055, .042, .033], [-.03, .06, .05, .039], [.02, .056, .05, .042], [.08, .042, .036, .047], [.13, .034, .028, .046], [.17, .028, .022, .036], [.19, .024, .012, .018]].map(([x, y, a, b]) => ({ c: [x, y - .006, k * .102], a, b, w: W(F, 1), sq: 2.6 })), 'boot', { axis: 'x', shape: (o) => [o[0], Math.max(.002, o[1]), o[2]] });
    s.loft([[1.455, .045, .03, .12, .3], [1.43, .064, .05, .165, .6], [1.395, .067, .057, .19, .85], [1.33, .064, .058, .202, 1], [1.26, .064, .06, .207, 1], [1.215, .066, .062, .21, 1], [1.212, .05, .048, .21, 1]].map(([y, a, b, x, q]) => ({ c: [0, y, k * x], a, b, w: W(2, 1 - q, A, q) })), 'sleeve');
    s.loft([[1.27, .047, .045, 1], [1.2, .045, .043, .95], [1.165, .042, .04, .7], [1.145, .041, .039, .5], [1.12, .042, .04, .25], [1.07, .042, .038, 0], [1, .036, .032, 0], [.93, .028, .024, 0], [.905, .026, .022, 0]].map(([y, a, b, q], i) => ({ c: [i > 4 ? .004 : 0, y, k * (.208 + i * .0008)], a, b, w: W(A, q, E, 1 - q) })), 'fore');
    s.loft([[.915, .026, .02], [.89, .035, .021], [.855, .042, .02], [.82, .038, .018], [.785, .028, .014], [.765, .014, .008]].map(([y, a, b]) => ({ c: [.008, y, k * .216], a, b, w: W(E, 1) })), 'hand');
    s.ball(4, 6, d => [.045 + d[0] * .012, .868 + d[1] * .032, k * .21 + d[2] * .011], W(E, 1), 'hand');
  }
  return cache[hair] = s.build();
}

const SKIN = ['#f0c4a0', '#d9a077', '#a86f48', '#6f4529', '#e8b48e'], HAIR = ['#2a1a12', '#4d2f18', '#120e0d', '#b98645', '#6b3a1e'], CUT = ['short', 'curly', 'quiff', 'none', 'long'];
const shade = (h, k) => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return '#' + c.map(v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k).toString(16).padStart(2, '0')).join(''); };
const light = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return c[0] * .3 + c[1] * .59 + c[2] * .11 > 140; };
export class Body {
  constructor(i) {
    this.i = i; this.setLook(i);
    this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = TX; this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.bones = BONES.map(() => new THREE.Bone()); BONES.forEach(([p, x, y, z], j) => { const o = p < 0 ? [0, 0, 0, 0] : BONES[p]; this.bones[j].position.set(x - o[1], y - o[2], z - o[3]); if (p >= 0) this.bones[p].add(this.bones[j]); });
    this.mesh = new THREE.SkinnedMesh(geometry(this.cut), new THREE.MeshStandardMaterial({ map: this.tex, roughness: .72, metalness: 0, envMapIntensity: .8 })); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.add(this.bones[0]);
    this.mesh.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(this.bones)); this.root = new THREE.Group(); this.root.scale.setScalar([1.07, 1.05, 1.02, 1.03, 1.06][i % 5]); this.root.add(this.mesh);
  }
  // 0-9 are the original ten men, higher numbers give every signing his own skin, hair and beard
  setLook(l) {
    if (l === this.l) return; this.l = l; const d = (n, m) => Math.floor(l / n) % m;
    if (l < 10) { this.skin = SKIN[[0, 2, 4, 1, 3, 4, 3, 0, 1, 2][l]]; this.hair = HAIR[[1, 2, 0, 3, 2, 0, 2, 3, 4, 1][l]]; this.cut = CUT[[0, 3, 1, 4, 2, 1, 2, 0, 3, 4][l]]; this.beard = [0, 1, 0, 1, 0, 1, 0, 0, 1, 0][l]; }
    else { this.skin = SKIN[l % 5]; this.hair = HAIR[l % 5 === 2 || l % 5 === 3 ? [0, 2, 2, 0, 2][d(5, 5)] : d(5, 5)]; this.cut = CUT[d(25, 5)]; this.beard = d(125, 3) === 0 ? 1 : 0; }
    if (this.mesh) this.mesh.geometry = geometry(this.cut);
  }
  paint({ shirt, shorts, gk }, num) {
    const g = this.cv.getContext('2d'), keep = this.i % 5 === 0, top = keep ? gk : shirt, trim = keep ? '#1b1b22' : shorts === shirt ? (light(shirt) ? '#1b1b22' : '#ffffff') : shorts, box = (r, c) => { g.fillStyle = c; g.fillRect(REG[r][0] - 4, REG[r][1] - 2, REG[r][2] + 8, REG[r][3] + 4); }; g.fillStyle = shorts; g.fillRect(0, 0, TX, TX);
    box('shirt', top); const S = REG.shirt; let q = g.createLinearGradient(0, 0, 0, S[3]); q.addColorStop(0, 'rgba(255,255,255,.1)'); q.addColorStop(.5, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.16)'); g.fillStyle = q; g.fillRect(...S);
    for (const x of [0, 256, 512]) { q = g.createLinearGradient(x - 34, 0, x + 34, 0); q.addColorStop(0, trim + '00'); q.addColorStop(.42, trim + '00'); q.addColorStop(.43, trim); q.addColorStop(.57, trim); q.addColorStop(.58, trim + '00'); g.fillStyle = q; g.fillRect(x - 34, 60, 68, S[3] - 60); }      // side panels
    let sd = this.i * 97 + 13; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 40; i++) { const side = [0, 256, 512][i % 3], x = side + (rnd() - .5) * 130, y = 80 + rnd() * 110, d = rnd() < .5; g.strokeStyle = d ? 'rgba(0,0,0,.035)' : 'rgba(255,255,255,.035)'; g.lineWidth = 5 + rnd() * 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14, y + (rnd() - .5) * 26, x + 20 + rnd() * 24, y + (rnd() - .5) * 34); g.stroke(); }      // folds
    g.fillStyle = trim; g.fillRect(0, 0, 512, 13); g.fillStyle = light(top) ? '#1b1430' : '#fff7ea'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 104px "Barlow Condensed","Arial Narrow",sans-serif'; g.fillText(num, 128, 112); g.font = '800 34px "Barlow Condensed","Arial Narrow",sans-serif'; g.fillText(num, 412, 84);
    box('shorts', keep ? '#1b1b22' : shorts); { const r = REG.shorts, b = keep ? '#1b1b22' : shorts; q = g.createLinearGradient(0, r[1], 0, r[1] + r[3]); q.addColorStop(0, shade(b, -.12)); q.addColorStop(1, shade(b, .06)); g.fillStyle = q; g.fillRect(...r); g.fillStyle = keep ? gk : light(shorts) === light(shirt) ? shade(shorts, light(shorts) ? -.3 : .4) : shirt; g.fillRect(r[0], r[1] + r[3] - 7, r[2], 5); }
    box('sleeve', top); g.fillStyle = trim; g.fillRect(REG.sleeve[0], REG.sleeve[1] + 42, REG.sleeve[2], 9);
    box('sock', keep ? '#1b1b22' : shirt); g.fillStyle = keep ? gk : trim; g.fillRect(0, REG.sock[1], 250, 12); g.fillStyle = shade(keep ? '#1b1b22' : shirt, -.25); g.fillRect(0, REG.sock[1] + 44, 250, 12);
    box('skin', this.skin); box('fore', keep ? top : this.skin); box('hand', keep ? '#f4f1ea' : this.skin); box('boot', ['#17131f', '#f5f2ec', '#ff4d2e', '#17131f', '#c9ff3b'][this.i % 5]); { const r = REG.boot; g.fillStyle = 'rgba(255,255,255,.85)'; for (const x of [18, 80]) { g.save(); g.translate(r[0] + x, r[1] + 26); g.rotate(.5); g.fillRect(-2, -10, 4, 20); g.fillRect(6, -10, 4, 20); g.restore(); } }
    box('hair', this.hair); { const r = REG.hair; for (let i = 0; i < 60; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.14)'; g.fillRect(r[0] + rnd() * r[2], r[1], 2, r[3]); } }
    // face: centre of the front sits at three quarters of the strip
    const [fx, fy, fw, fh] = REG.face, cx = fx + fw * .75, Y = d => fy + fh * d; g.save(); g.beginPath(); g.rect(fx, fy, fw, fh); g.clip(); g.fillStyle = this.skin; g.fillRect(fx, fy, fw, fh);
    q = g.createRadialGradient(cx, Y(.6), 6, cx, Y(.6), 60); q.addColorStop(0, 'rgba(210,90,70,.16)'); q.addColorStop(1, 'rgba(210,90,70,0)'); g.fillStyle = q; g.fillRect(fx, fy, fw, fh);
    if (this.cut === 'none') { q = g.createLinearGradient(0, fy, 0, Y(.42)); q.addColorStop(0, this.hair + 'cc'); q.addColorStop(.8, this.hair + 'aa'); q.addColorStop(1, this.hair + '00'); g.fillStyle = q; g.fillRect(fx, fy, fw, fh * .42); }
    if (this.beard) { g.fillStyle = this.hair + '99'; g.beginPath(); g.ellipse(cx, Y(.74), 34, 22, 0, 0, 7); g.fill(); g.fillStyle = this.skin; g.beginPath(); g.ellipse(cx, Y(.6), 27, 13, 0, 0, 7); g.fill(); }
    for (const s of [-1, 1]) { const ex = cx + s * 13.5, ey = Y(.478), dk = shade(this.skin, -.32);
      q = g.createRadialGradient(ex, ey, 1, ex, ey, 10); q.addColorStop(0, dk + 'aa'); q.addColorStop(1, dk + '00'); g.fillStyle = q; g.fillRect(ex - 11, ey - 10, 22, 20);
      g.fillStyle = '#ece6dc'; g.beginPath(); g.ellipse(ex, ey, 4.4, 2.1, 0, 0, 7); g.fill(); g.fillStyle = '#2b1a12'; g.beginPath(); g.arc(ex, ey - .2, 2.1, 0, 7); g.fill();
      g.strokeStyle = shade(this.skin, -.7); g.lineWidth = 1.5; g.beginPath(); g.moveTo(ex - 5, ey + .3); g.quadraticCurveTo(ex, ey - 3.6, ex + 5, ey + .3); g.stroke();
      g.strokeStyle = this.hair + 'dd'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(ex - s * 5.5, Y(.427)); g.quadraticCurveTo(ex + s * 2, Y(.405), ex + s * 7, Y(.432)); g.stroke(); }
    { const lip = shade(this.skin, -.38); g.strokeStyle = lip; g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx - 7.5, Y(.645)); g.quadraticCurveTo(cx, Y(.652), cx + 7.5, Y(.645)); g.stroke(); g.strokeStyle = 'rgba(170,70,60,.35)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(cx - 5, Y(.665)); g.quadraticCurveTo(cx, Y(.676), cx + 5, Y(.665)); g.stroke(); g.fillStyle = shade(this.skin, -.45) + '99'; g.fillRect(cx - 4, Y(.588), 2.4, 1.6); g.fillRect(cx + 1.6, Y(.588), 2.4, 1.6); } g.restore();
    this.tex.needsUpdate = true;
  }
  apply(p) {
    const b = this.bones, r = (i, x, y, z) => b[i].rotation.set(x, y, z, 'YXZ');
    b[0].position.y = .93 + p[J.y]; r(0, p[J.roll], -p[J.yaw], -p[J.lean]); r(1, p[J.sRoll] * .5, -p[J.sYaw] * .4, -p[J.sLean] * .5); r(2, p[J.sRoll] * .5, -p[J.sYaw] * .6, -p[J.sLean] * .5);
    r(3, 0, -p[J.hYaw] * .4, p[J.hPitch] * .4 + (p[J.lean] + p[J.sLean]) * .35); r(4, 0, -p[J.hYaw] * .6, p[J.hPitch] * .6 + (p[J.lean] + p[J.sLean]) * .35);
    r(5, -p[J.rOut], -p[J.rTwist], p[J.rHip]); r(6, 0, 0, -p[J.rKnee]); r(7, 0, 0, p[J.rAnkle]); r(8, p[J.lOut], p[J.lTwist], p[J.lHip]); r(9, 0, 0, -p[J.lKnee]); r(10, 0, 0, p[J.lAnkle]);
    r(11, -p[J.rArmOut], 0, p[J.rArm]); r(12, 0, 0, p[J.rElbow]); r(13, p[J.lArmOut], 0, p[J.lArm]); r(14, 0, 0, p[J.lElbow]);
  }
}
