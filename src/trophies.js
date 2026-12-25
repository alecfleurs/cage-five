// Trophies as 3D objects: three cups and three league trophies, each with its own shape and metal, plus confetti.
import * as THREE from 'three';
export const KINDS = [{ k: 'league', x: 0, name: 'Street League' }, { k: 'league', x: 1, name: 'City League' }, { k: 'league', x: 2, name: 'National League' }, { k: 'cup', x: 0, name: 'Easy Cup' }, { k: 'cup', x: 1, name: 'Normal Cup' }, { k: 'cup', x: 2, name: 'Hard Cup' }];
const METAL = [0xc27a43, 0xd6dbe4, 0xf2b630], lathe = (p, m) => new THREE.Mesh(new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), 40), m);
export function makeTrophy(k, x, empty = false) {
  const g = new THREE.Group(), m = empty ? new THREE.MeshStandardMaterial({ color: 0x2a2546, roughness: .9 }) : new THREE.MeshStandardMaterial({ color: METAL[x], metalness: .82, roughness: .24, envMapIntensity: 1.7, emissive: METAL[x], emissiveIntensity: .22, side: THREE.DoubleSide }), base = new THREE.MeshStandardMaterial({ color: empty ? 0x221d3a : 0x1b1622, roughness: .45 }), add = (o, px = 0, y = 0, z = 0) => { o.position.set(px, y, z); o.castShadow = true; g.add(o); return o; };
  add(new THREE.Mesh(new THREE.CylinderGeometry(.17, .19, .12, 32), base), 0, .06);
  if (k === 'cup') {                                  // a bowl with two handles, wider and taller for the harder cups
    const h = [.42, .5, .58][x], w = [.17, .2, .22][x]; add(lathe([[.001, 0], [.12, 0], [.1, .03], [.035, .07], [.03, .15], [.055, .18], [w * .8, .24], [w, .34], [w * .96, h - .04], [w * 1.06, h], [w * .98, h], [w * .88, h - .05], [w * .85, .34], [.001, .22]], m), 0, .12);
    for (const s of [-1, 1]) { const t = add(new THREE.Mesh(new THREE.TorusGeometry([.085, .1, .12][x], .016, 12, 28, Math.PI * 1.25), m), s * w * 1.02, h - .02); t.rotation.z = s > 0 ? -Math.PI * .62 : Math.PI * .37; }
    if (x === 2) { add(lathe([[w * .98, 0], [w * .6, .05], [.05, .08], [.02, .11], [.001, .11]], m), 0, .12 + h); add(new THREE.Mesh(new THREE.SphereGeometry(.035, 20, 14), m), 0, h + .26); }
  } else {                                            // a column carrying a ball: one ring, two rings, three columns
    const h = [.34, .42, .4][x], b = [.1, .115, .15][x]; if (x < 2) { add(lathe([[.001, 0], [.1, 0], [.07, .04], [.032, .1], [.026, h * .6], [.05, h - .02], [.07, h], [.001, h]], m), 0, .12); for (let i = 0; i <= x; i++) { const r = add(new THREE.Mesh(new THREE.TorusGeometry(b * 1.42, .011, 10, 48), m), 0, .12 + h + b * .9); r.rotation.set(1.2, i ? 1.1 : -.5, 0); } }
    else for (let i = 0; i < 3; i++) { const a = i * 2.094, c = new THREE.CatmullRomCurve3([[.12, 0], [.05, .2], [.13, .4]].map(([r, y], j) => new THREE.Vector3(Math.cos(a + j * .5) * r, y, Math.sin(a + j * .5) * r))); add(new THREE.Mesh(new THREE.TubeGeometry(c, 24, .02, 12), m), 0, .12); }
    const s = add(new THREE.Mesh(new THREE.IcosahedronGeometry(b, x === 2 ? 2 : 1), m.clone()), 0, .12 + h + b * .9); s.material.flatShading = true;
  }
  return g;
}
export function makeConfetti(time) {
  const n = 420, p = [], c = [], o = [], col = [0xff5a3c, 0xffd23f, 0xfff7ea, 0x3ab0a2, 0x7d63c9].map(v => new THREE.Color(v)); for (let i = 0; i < n; i++) { p.push((Math.random() - .5) * 12, Math.random() * 7, (Math.random() - .5) * 7); const q = col[i % 5]; c.push(q.r, q.g, q.b); o.push(Math.random() * 6.3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aO', new THREE.Float32BufferAttribute(o, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: time }, vertexShader: 'uniform float uT; attribute float aO; attribute vec3 color; varying vec3 vC; varying float vA; void main(){ vec3 p = position; p.y = mod(p.y - uT * (.9 + .5 * fract(aO)), 7.); p.x += sin(uT * 1.6 + aO) * .35; vC = color; vA = uT * 5. + aO; vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = 90. / -v.z; }', fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 q = gl_PointCoord - .5; float c = cos(vA), s = sin(vA); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y); if (abs(q.x) > .32 || abs(q.y) > .32 * abs(sin(vA * .7)) + .05) discard; gl_FragColor = vec4(vC, 1.);\n#include <colorspace_fragment>\n}' })); m.frustumCulled = false; return m;
}
