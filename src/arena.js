// The stadium: light, sky, grass with reflections, goals with moving nets, LED boards and the crowd.
import * as THREE from 'three';
import { HL, HW, GW, GH, R, NET } from './sim.js';
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const tex = (c, o = {}) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return Object.assign(t, o); };
const std = (color, rough = .8, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...o });

// one stadium per pitch size, built for the size set in sim.js; share holds what all stadiums have in common
export function buildArena(ren, scene, crowdTints, share) {
  const root = new THREE.Group(), A = { time: share.time, hype: share.hype, noMirror: share.noMirror, root }, add = m => (root.add(m), m), ex = (HL - 23) * 2, ez = HW - 14.5; scene.add(root);
  const box = (w, h, d, m, x, y, z, sh) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = !!sh; b.receiveShadow = true; return add(b); };
  ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.05; ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;

  // night sky and the light it throws on everything
  const skyMap = c => tex(canvas(8, 256, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); c.forEach(([a, k]) => q.addColorStop(a, k)); g.fillStyle = q; g.fillRect(0, 0, w, h); })), skies = { night: skyMap([[0, '#070918'], [.36, '#141a3c'], [.49, '#3a3568'], [.52, '#1a1732'], [1, '#0c0b18']]), day: skyMap([[0, '#2f7fd0'], [.34, '#6fb2ea'], [.49, '#cfe6f5'], [.52, '#9db4a4'], [1, '#6f8a78']]), grey: skyMap([[0, '#10141f'], [.36, '#232a38'], [.49, '#454c5c'], [.52, '#22262f'], [1, '#12141a']]) };
  const sky = add(new THREE.Mesh(new THREE.SphereGeometry(120, 24, 14), new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, map: skies.night }))); sky.renderOrder = -1;
  scene.fog = new THREE.Fog(0x1a1a36, 60, 125);
  const env = (dome, floor, power, tint) => { const s = new THREE.Scene(), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(...tint).multiplyScalar(power) }); s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 10), new THREE.MeshBasicMaterial({ color: dome, side: THREE.BackSide }))); const f = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshBasicMaterial({ color: floor })); f.rotation.x = -Math.PI / 2; f.position.y = -2; s.add(f);
    for (const [x, z] of [[-26, -22], [26, -22], [-26, 22], [26, 22]]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(11, 7), glow); l.position.set(x, 21, z); l.lookAt(0, 0, 0); s.add(l); }
    const pm = new THREE.PMREMGenerator(ren), t = pm.fromScene(s, .02).texture; pm.dispose(); return t; }, envs = share.envs ||= { night: env(0x232a4e, 0x1d5a34, 16, [1, .96, .87]) }; scene.environment = envs.night;
  const hemi = add(new THREE.HemisphereLight(0xc9d4ff, 0x2c5a38, .55)), haze = [];
  const sun = add(new THREE.DirectionalLight(0xfff3e0, 2.5)); sun.position.set(-15, 30, 13); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -HL - 4, right: HL + 4, top: HW + 4.5, bottom: -HW - 4.5, near: 5, far: 70 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .025; sun.shadow.radius = 3; A.sun = sun;
  const rim = add(new THREE.DirectionalLight(0xa9c4ff, 1.1)); rim.position.set(18, 16, -22);

  // grass
  const S = 44, px = HL * 2 * S, pz = HW * 2 * S, map = tex(canvas(px, pz, (g, w, h) => {
    for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#2a7a3a' : '#38913f'; g.fillRect(i * w / 12, 0, w / 12 + 1, h); }
    for (let i = 0; i < 26000; i++) { const v = Math.random(); g.fillStyle = v < .5 ? `rgba(10,50,16,${.1 + v * .2})` : `rgba(170,215,110,${(v - .5) * .24})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 2 + Math.random() * 5); }
    for (const [x, r, a] of [[-HL + 1.5, 3.6, .2], [HL - 1.5, 3.6, .2], [0, 2.6, .1]]) for (let i = 0; i < 260; i++) { const t = Math.random() * 7, d = Math.sqrt(Math.random()) * r; g.fillStyle = `rgba(122,104,58,${a * Math.random()})`; g.beginPath(); g.arc((x + Math.cos(t) * d * .6 + HL) * S, (Math.sin(t) * d + HW) * S, 4 + Math.random() * 12, 0, 7); g.fill(); }      // worn patches
    g.translate(w / 2, h / 2); g.scale(S, S); g.strokeStyle = 'rgba(246,255,246,.93)'; g.lineWidth = .11; g.strokeRect(-HL + .1, -HW + .1, HL * 2 - .2, HW * 2 - .2); g.beginPath(); g.moveTo(0, -HW); g.lineTo(0, HW); g.stroke(); g.beginPath(); g.arc(0, 0, 3.6, 0, 7); g.stroke(); g.fillStyle = '#f6fff6'; g.beginPath(); g.arc(0, 0, .16, 0, 7); g.fill();
    for (const s of [-1, 1]) { g.beginPath(); g.arc(s * HL, 0, 7, 0, 7); g.stroke(); g.beginPath(); g.arc(s * (HL - 7), 0, .13, 0, 7); g.fill(); }
  }));
  const N = 128, hgt = new Float32Array(N * N).map(() => Math.random()), nd = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (i, j) => hgt[((y + j + N) % N) * N + (x + i + N) % N] + .5 * hgt[((y + j * 2 + N) % N) * N + (x + i + N) % N], k = (y * N + x) * 4; nd[k] = 128 + (a(-1, 0) - a(1, 0)) * 62; nd[k + 1] = 128 + (a(0, -1) - a(0, 1)) * 40; nd[k + 2] = 225; nd[k + 3] = 255; }
  const nrm = new THREE.DataTexture(nd, N, N); nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping; nrm.repeat.set(26, 17); nrm.magFilter = THREE.LinearFilter; nrm.minFilter = THREE.LinearMipmapLinearFilter; nrm.generateMipmaps = true; nrm.anisotropy = 4; nrm.needsUpdate = true;
  const U = { uMirror: { value: null }, uMat: { value: new THREE.Matrix4() }, uWet: { value: 0 }, uSnow: { value: 0 } }, grass = new THREE.MeshStandardMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(.7, .7), roughness: .82, envMapIntensity: .55 });
  grass.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uMat; varying vec4 vMir; varying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wpM = modelMatrix * vec4(transformed, 1.); vWp = wpM.xyz; vMir = uMat * wpM;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMirror; uniform float uWet, uSnow; varying vec4 vMir; varying vec3 vWp;\nfloat hs(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);} float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}')
      .replace('#include <map_fragment>', `#include <map_fragment>
      if (uSnow > 0.) { float ln = smoothstep(.3, .55, diffuseColor.r), sn = .35 + .65 * smoothstep(.12, .5, ns(vWp.xz * .8) * .55 + ns(vWp.xz * 4.3) * .45 + .1); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .77, .86), sn * uSnow * (1. - ln)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.85, .13, .03), ln * uSnow); }      // snow with red lines`)
      .replace('#include <opaque_fragment>', `if (uWet > 0.) {
        vec3 V = normalize(cameraPosition - vWp); float fr = pow(1. - clamp(V.y, 0., 1.), 2.6), damp = .55 + .75 * ns(vWp.xz * .32 + 7.);      // wetter in some places than in others
        vec2 uv = vMir.xy / vMir.w, j = (normal.xy - normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz).xy) * .035; vec3 c = vec3(0.); float tw = 0.;
        for (int i = 0; i < 6; i++) { float k = float(i) / 5. - .5; vec2 q = uv + j * (.6 + abs(k)) + vec2(0., k * .045); float w = 1. - abs(k); c += min(texture2D(uMirror, q).rgb, vec3(.8)) * w; tw += w; }      // smeared upwards, like light on wet grass
        outgoingLight = mix(outgoingLight, c / tw, clamp((.025 + .36 * fr) * damp * uWet, 0., .62)); }
      #include <opaque_fragment>`);
  };
  const pitch = add(new THREE.Mesh(new THREE.PlaneGeometry(HL * 2, HW * 2), grass)); pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true;
  const outer = add(new THREE.Mesh(new THREE.PlaneGeometry(240, 240), std(0x23233a, .9))); outer.rotation.x = -Math.PI / 2; outer.position.y = -.05; outer.receiveShadow = true; A.noMirror.push(pitch, outer);

  // boards with running LED text
  const led = canvas(2048, 64, () => {}), ledT = tex(led, { wrapS: THREE.RepeatWrapping }), dark = std(0x1d1c30, .5), rail = std(0xdfe3ee, .35, { metalness: .6 });
  const board = (w, x, z, ry, hgt2 = .92) => { const t = ledT.clone(); t.repeat.set(w / 29, 1); t.needsUpdate = true; const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, hgt2), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.15, 1.15, 1.15) }))); m.position.set(x, hgt2 / 2 + .03, z); m.rotation.y = ry; (A.boards ||= []).push(t); return m; };
  A.text = (a, b, ca, cb, ia, ib) => { const g = led.getContext('2d'), it = [[a, ca, ia], ['Kick Off', '#0d1030', '#fff7ea'], [b, cb, ib], ['No way out', '#0d1030', '#ffd23f']], w = 512; g.textAlign = 'center'; g.textBaseline = 'middle'; it.forEach(([s, c, i], k) => { g.fillStyle = c; g.fillRect(k * w, 0, w, 64); g.fillStyle = i; g.font = '800 46px "Barlow Condensed","Arial Narrow",sans-serif'; g.fillText(s, k * w + w / 2, 35, w - 40); }); g.fillStyle = 'rgba(0,0,0,.16)'; for (let x = 0; x < 2048; x += 4) g.fillRect(x, 0, 1, 64); for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 2048, 1); ledT.needsUpdate = true; for (const t of A.boards) t.needsUpdate = true; };
  box(HL * 2 + .6, 1, .3, dark, 0, .5, -HW - .17, true); box(HL * 2 + .6, .06, .36, rail, 0, 1.03, -HW - .15); board(HL * 2, 0, -HW - .01, 0); box(HL * 2 + .6, .35, .3, dark, 0, .17, HW + .15);
  const len = HW - GW / 2; A.nets = [];
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) { const z = q * (GW / 2 + len / 2); box(.3, 1, len, dark, s * (HL + .17), .5, z, true); box(.36, .06, len, rail, s * (HL + .15), 1.03, z); board(len, s * (HL + .01), z, -s * Math.PI / 2); }
    const post = new THREE.CylinderGeometry(.06, .06, GH, 16), white = std(0xffffff, .25, { envMapIntensity: 1.3 });
    for (const q of [-1, 1]) { const m = add(new THREE.Mesh(post, white)); m.position.set(s * HL, GH / 2, q * GW / 2); m.castShadow = true; const b = add(new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, GH, 8), rail)); b.position.set(s * (HL + NET), GH / 2, q * GW / 2); }
    const bar = add(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, GW + .12, 16), white)); bar.rotation.x = Math.PI / 2; bar.position.set(s * HL, GH, 0); bar.castShadow = true;
    // one net: a sheet of string over top, back and sides that gives when the ball hits it
    const line = [], cell = .2, seg = (a, b) => { const n = Math.ceil(a.distanceTo(b) / .2); for (let i = 0; i < n; i++) line.push(a.clone().lerp(b, i / n), a.clone().lerp(b, (i + 1) / n)); }, v = (x, y, z) => new THREE.Vector3(s * (HL + x), y, z);
    for (let z = -GW / 2; z <= GW / 2 + .01; z += cell) { seg(v(NET, 0, z), v(NET, GH, z)); seg(v(0, GH, z), v(NET, GH, z)); } for (let y = 0; y <= GH + .01; y += cell) { seg(v(NET, y, -GW / 2), v(NET, y, GW / 2)); for (const q of [-1, 1]) seg(v(0, y, q * GW / 2), v(NET, y, q * GW / 2)); } for (let x = 0; x <= NET + .01; x += cell) { seg(v(x, GH, -GW / 2), v(x, GH, GW / 2)); for (const q of [-1, 1]) seg(v(x, 0, q * GW / 2), v(x, GH, q * GW / 2)); }
    const g = new THREE.BufferGeometry().setFromPoints(line), rest = g.attributes.position.array.slice(), m = add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .42 }))); m.frustumCulled = false; A.nets.push({ s, g, rest, push: 0, vel: 0, y: 1, z: 0 });
  }
  // cage mesh, steel posts, terraces
  const wire = (w, h, nx, ny) => { const t = tex(canvas(64, 64, g => { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke(); }), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); t.repeat.set(nx, ny); return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: 0xaab4d8, transparent: true, opacity: .1, side: THREE.DoubleSide, depthWrite: false })); };
  { const b = add(wire(HL * 2, 3.4, 110, 8)); b.position.set(0, 2.8, -HW - .2); for (const s of [-1, 1]) { const c = add(wire(HW * 2, 3.4, 70, 8)); c.rotation.y = Math.PI / 2; c.position.set(s * (HL + .25), 2.8, 0); } for (let x = -HL; x <= HL; x += 5.75) box(.09, 4.6, .09, rail, x, 2.3, -HW - .25); }
  const step = [std(0x2c2b4a, .85), std(0x25243f, .85)]; for (let i = 0; i < 8; i++) box(74 + ex, .9, 1.3, step[i % 2], 0, .3 + i * .75, -HW - 2.4 - i * 1.3); box(74 + ex, 4, .4, std(0x17172b, .9), 0, 8, -HW - 13.2);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) box(1.3, .9, HW * 2 + 6, step[i % 2], s * (HL + 4.2 + i * 1.3), .3 + i * .75, -2);
  for (let i = 0; i < 6; i++) box(66 + ex, .9, 1.3, step[i % 2], 0, .3 + i * .75, HW + 5.6 + i * 1.3);
  // floodlights
  const lamp = tex(canvas(256, 160, (g, w, h) => { g.fillStyle = '#10121e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const q = g.createRadialGradient(22 + i * 42, 20 + j * 40, 2, 22 + i * 42, 20 + j * 40, 20); q.addColorStop(0, '#fff'); q.addColorStop(.6, '#fff4d8'); q.addColorStop(1, '#3a3a44'); g.fillStyle = q; g.beginPath(); g.arc(22 + i * 42, 20 + j * 40, 18, 0, 7); g.fill(); } })), halo = tex(canvas(128, 128, g => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,246,222,.9)'); q.addColorStop(.18, 'rgba(255,240,210,.34)'); q.addColorStop(.5, 'rgba(200,210,255,.08)'); q.addColorStop(1, 'rgba(200,210,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }));
  for (const [x, z] of [[-30 - ex / 2, -29 - ez], [30 + ex / 2, -29 - ez], [-10, -31 - ez], [10, -31 - ez]]) { box(.5, 17, .5, std(0x3a3d52, .5, { metalness: .5 }), x, 8.5, z); const l = add(new THREE.Mesh(new THREE.PlaneGeometry(5.4, 3.4), new THREE.MeshBasicMaterial({ map: lamp, color: new THREE.Color(3, 2.9, 2.7) }))); l.position.set(x, 18, z); l.lookAt(0, 2, 0); const h = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))); h.position.set(x * .985, 18, z * .985); h.scale.setScalar(17); haze.push(h); A.lamps = l.material; (A.lampList ||= []).push(l.material); }

  // crowd: people with heads and arms, bouncing in the graphics chip so the phone's processor stays free
  const seats = [], na = 84 + Math.round(ex / .82), nb = 74 + Math.round(ex / .86), nc = 34 + Math.round(ez * 2 / .86); for (let r = 0; r < 8; r++) for (let i = 0; i < na; i++) seats.push([(i - (na - 1) / 2) * .82, r * .75 + .75, -HW - 2.4 - r * 1.3, 0]); for (const s of [-1, 1]) for (let e = 0; e < 6; e++) for (let f = 0; f < nc; f++) seats.push([s * (HL + 4.2 + e * 1.3), e * .75 + .75, (f - 20 - (nc - 34) / 2) * .86, -s * Math.PI / 2]);
  for (let r = 0; r < 6; r++) for (let i = 0; i < nb; i++) seats.push([(i - (nb - 1) / 2) * .86, r * .75 + .75, HW + 5.6 + r * 1.3, Math.PI]);
  const block = s => s[3] === 0 ? 0 : s[3] === Math.PI ? 3 : s[3] < 0 ? 2 : 1, skin = [0xf0c4a0, 0xd9a077, 0xa86f48, 0x6f4529].map(c => new THREE.Color(c)), hairs = [0x2a1a12, 0x120e0d, 0x6b3a1e, 0x8a8178, 0xb98645].map(c => new THREE.Color(c));
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), tilt = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), Zx = new THREE.Vector3(0, 0, 1), P = new THREE.Vector3(), SC = new THREE.Vector3(), O = new THREE.Vector3(), dull = new THREE.Color(), any = n => Math.floor(Math.random() * n);
  const bounce = m => { m.onBeforeCompile = sh => { sh.uniforms.uT = A.time; sh.uniforms.uH = A.hype; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uH; attribute float aPh;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += abs(sin(uT * 7. + aPh)) * min(uH, 1.6) * .3 + sin(uT * 1.3 + aPh * 3.) * .012;'); }; return m; }, cloth = bounce(std(0xffffff, .9, { envMapIntensity: .5 }));
  const blocks = [0, 1, 2, 3].map(k => {
    const who = seats.filter(s => block(s) === k && Math.random() < .9).map(s => ({ s, up: Math.random() < .25, size: .92 + Math.random() * .16, off: (Math.random() - .5) * .22, yaw: (Math.random() - .5) * .5, tone: any(4), pick: Math.floor(Math.random() ** 1.5 * 6), dim: .62 + Math.random() * .34 })), ph = new Float32Array(who.length).map(() => Math.random() * 6.3);
    const part = (geo, y, side = 0) => { geo.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1)); const c = new THREE.InstancedMesh(geo, cloth, who.length); who.forEach((w, i) => { const s = w.s, ends = Math.abs(Math.abs(s[3]) - Math.PI / 2) < .1; Q.setFromAxisAngle(Y, s[3] + w.yaw); P.set(s[0] + (ends ? 0 : w.off), s[1] + (side && w.up ? 1.13 : y) * w.size, s[2] + (ends ? w.off : 0)); if (side) { P.add(O.set(side * (w.up ? .31 : .235), 0, .05).applyQuaternion(Q)); Q.multiply(tilt.setFromAxisAngle(Zx, w.up ? -side * .45 : side * .12)); } M4.compose(P, Q, SC.setScalar(w.size)); c.setMatrixAt(i, M4); }); c.computeBoundingSphere(); c.boundingSphere.radius += 1; return add(c); };
    const body = part(new THREE.CapsuleGeometry(.2, .42, 2, 7), .55), head = part(new THREE.SphereGeometry(.145, 8, 6), 1.12), hair = part(new THREE.SphereGeometry(.156, 8, 4, 0, 7, 0, 1.45), 1.15), arms = [-1, 1].map(q => part(new THREE.CapsuleGeometry(.055, .46, 1, 5), .56, q));
    who.forEach((w, i) => { head.setColorAt(i, skin[w.tone]); hair.setColorAt(i, hairs[any(5)]); }); A.noMirror.push(hair, ...arms);
    return () => { who.forEach((w, i) => { dull.copy(crowdTints[w.pick]).multiplyScalar(w.dim); body.setColorAt(i, dull); for (const a of arms) a.setColorAt(i, w.up ? skin[w.tone] : dull); }); for (const m of [body, ...arms]) m.instanceColor.needsUpdate = true; };
  });
  A.fans = () => blocks.forEach(f => f());

  // mirror image of the scene for the wet grass
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }), mc = new THREE.PerspectiveCamera(), dir = new THREE.Vector3(), tgt = new THREE.Vector3(), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1); U.uMirror.value = rt.texture; A.wet = false;
  A.size = (w, h) => { const k = A.half || .5; rt.setSize(Math.max(4, Math.round(w * k)), Math.max(4, Math.round(h * k))); };
  A.mirror = cam => {
    U.uWet.value = A.wet ? A.gloss : 0; if (!A.wet) return; cam.updateMatrixWorld(); cam.getWorldDirection(dir); mc.position.set(cam.position.x, -cam.position.y, cam.position.z); mc.up.set(0, -1, 0); mc.lookAt(tgt.set(mc.position.x + dir.x, mc.position.y - dir.y, mc.position.z + dir.z)); mc.projectionMatrix.copy(cam.projectionMatrix); mc.projectionMatrixInverse.copy(cam.projectionMatrixInverse); mc.updateMatrixWorld(); mc.matrixWorldInverse.copy(mc.matrixWorld).invert(); U.uMat.value.multiplyMatrices(bias, mc.projectionMatrix).multiply(mc.matrixWorldInverse);
    const was = A.noMirror.map(o => o.visible), sh = ren.shadowMap.autoUpdate, tm = ren.toneMapping; A.noMirror.forEach(o => o.visible = false); ren.shadowMap.autoUpdate = false; ren.toneMapping = THREE.NoToneMapping; ren.setRenderTarget(rt); ren.clear(); ren.render(scene, mc); ren.setRenderTarget(null); ren.toneMapping = tm; ren.shadowMap.autoUpdate = sh; A.noMirror.forEach((o, i) => o.visible = was[i]);
  };
  // rain and snow, moved by the graphics chip
  const fall = (n, snow) => { const p = [], o = []; for (let i = 0; i < n; i++) { const x = (Math.random() - .5) * 64, y = Math.random() * 20, z = (Math.random() - .5) * 52; p.push(x, y, z); o.push(0); if (!snow) { p.push(x, y, z); o.push(1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aO', new THREE.Float32BufferAttribute(o, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: A.time }, vertexShader: snow ? 'uniform float uT; attribute float aO; void main(){ vec3 p = position; p.y = mod(p.y - uT * 2.1, 20.); p.x += sin(uT * .8 + position.z) * .7; vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(95. / -v.z, 1.5, 9.); }' : 'uniform float uT; attribute float aO; void main(){ vec3 p = position; p.y = mod(p.y - uT * 24., 20.) + aO * .55; p.x += aO * .07; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }', fragmentShader: snow ? 'void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(1., 1., 1., smoothstep(.5, .2, d) * .85); }' : 'void main(){ gl_FragColor = vec4(.8, .87, 1., .2); }' });
    const q = add(snow ? new THREE.Points(g, m) : new THREE.LineSegments(g, m)); q.frustumCulled = false; q.visible = false; A.noMirror.push(q); return q; }, rain = fall(1500, false), snow = fall(1300, true);
  A.gloss = 1;
  A.weather = w => {                                  // clear (night), day, rain or snow
    const day = w === 'day', wet = w === 'rain', sn = w === 'snow'; if (day && !envs.day) envs.day = env(0x9cc8ee, 0x4a7a4a, 5, [1, .97, .9]);
    sky.material.map = day ? skies.day : wet || sn ? skies.grey : skies.night; scene.environment = day ? envs.day : envs.night; scene.fog.color.set(day ? 0xb9d2e4 : wet || sn ? 0x2a303c : 0x1a1a36); scene.fog.near = wet || sn ? 40 : 60;
    hemi.intensity = day ? 1.15 : sn ? .8 : .55; hemi.color.set(day ? 0xdcecff : 0xc9d4ff); sun.intensity = day ? 3.1 : wet ? 1.9 : sn ? 1.7 : 2.5; sun.color.set(day ? 0xfff0d2 : 0xfff3e0); rim.intensity = day ? .3 : 1.1; ren.toneMappingExposure = day ? .9 : 1.05;
    haze.forEach(h => h.visible = !day); A.lampList.forEach(m => m.color.setScalar(day ? .55 : 3)); A.gloss = day ? .3 : wet ? 1.7 : sn ? .25 : 1; U.uSnow.value = sn ? 1 : 0; rain.visible = wet; snow.visible = sn; A.ball?.material.color.set(sn ? 0xff8a2a : 0xffffff);
  };
  // moving parts: LED text and the nets
  A.tick = (dt, b) => {
    for (const t of A.boards) t.offset.x = (t.offset.x + dt * .035) % 1;
    for (const n of A.nets) { const inside = b.x * n.s > HL + NET - .45 && b.y < GH && Math.abs(b.z) < GW / 2; if (inside && Math.abs(b.vx) > 1 || inside && n.push < .1) { n.vel = Math.max(n.vel, Math.min(6, Math.abs(b.vx) * .35 + .6)); n.y = b.y; n.z = b.z; }
      if (Math.abs(n.push) < .002 && Math.abs(n.vel) < .02) { if (n.push) { n.g.attributes.position.array.set(n.rest); n.g.attributes.position.needsUpdate = true; n.push = n.vel = 0; } continue; }
      n.vel += (-n.push * 70 - n.vel * 5) * dt; n.push += n.vel * dt; const p = n.g.attributes.position.array; for (let i = 0; i < p.length; i += 3) { const x = n.rest[i], y = n.rest[i + 1], z = n.rest[i + 2], w = Math.exp(-((y - n.y) ** 2 + (z - n.z) ** 2) / .55) * Math.min(1, Math.abs(Math.abs(x) - HL) / NET) * Math.min(1, y * 2); p[i] = x + n.s * n.push * w; } n.g.attributes.position.needsUpdate = true; }
  };
  return A;
}

export function makeBall() {                            // white with black pentagons and fine seams
  const f = (1 + Math.sqrt(5)) / 2, V = []; for (const a of [-1, 1]) for (const b of [-f, f]) V.push([0, a, b], [a, b, 0], [b, 0, a]); const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, pent = V.map(norm), hex = []; for (const a of [-1, 1]) for (const b of [-1, 1]) { for (const c of [-1, 1]) hex.push(norm([a, b, c])); hex.push(norm([0, a / f, b * f]), norm([a / f, b * f, 0]), norm([a * f, 0, b / f])); }
  const c = canvas(512, 256, (g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ph = (y + .5) / h * Math.PI, th = x / w * Math.PI * 2, d = [-Math.cos(th) * Math.sin(ph), Math.cos(ph), Math.sin(th) * Math.sin(ph)], q = v => v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; let p = -1, a = -1, b = -1; for (const v of pent) p = Math.max(p, q(v)); for (const v of hex) { const k = q(v); if (k > a) { b = a; a = k; } else if (k > b) b = k; } const black = p > .938, seam = Math.abs(p - .938) < .006 || (!black && a - b < .012), v = black ? 26 : seam ? 150 : 248, i = (y * w + x) * 4; im.data[i] = v; im.data[i + 1] = v; im.data[i + 2] = black ? 34 : v; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); });
  const m = new THREE.Mesh(new THREE.SphereGeometry(R * 1.25, 28, 20), new THREE.MeshStandardMaterial({ map: tex(c), roughness: .32, envMapIntensity: 1.2, emissive: 0xffffff, emissiveIntensity: .06 })); m.castShadow = true; return m;
}
