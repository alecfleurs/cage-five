import * as THREE from 'three';
import { Match, STYLES, SPOT, HL, HW, GW, GH, R, NET } from './sim.js';

import { SHIRTS, SHORTS, ROLES, DEFAULT, RIVALS, kits, inkOn, cleanTeam } from './teams.js';
import * as Cup from './cup.js';

const $ = i => document.getElementById(i), hyp = Math.hypot, clamp = THREE.MathUtils.clamp;
const stage = $('stage'), US = 0xff5a3c, THEM = 0xffd23f;
const cfg = { level: 1, mins: 3, mute: 0, help: 0, style: 1, cam: 1, pens: 1, replay: 1, team: null, cup: null, won: [0, 0, 0] };
try { Object.assign(cfg, JSON.parse(localStorage.getItem('cage5') || '{}')); } catch {}
cfg.team = cleanTeam(cfg.team); if (!Cup.validCup(cfg.cup)) cfg.cup = null; if (!Array.isArray(cfg.won)) cfg.won = [0, 0, 0];
const save = () => { try { localStorage.setItem('cage5', JSON.stringify(cfg)); } catch {} };

// ---------- scene ----------
const ren = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' });
ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1b1430); scene.fog = new THREE.Fog(0x1b1430, 55, 95);
const cam = new THREE.PerspectiveCamera(34, 2, .5, 140);
scene.add(new THREE.HemisphereLight(0xe8e4ff, 0x3b4a3a, 1.5));
const sun = new THREE.DirectionalLight(0xfff0d6, 2.3); sun.position.set(-14, 30, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 1024);
Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 19, bottom: -19, near: 5, far: 70 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; scene.add(sun);
const mat = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
const box = (w, h, d, m, x, y, z, sh) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = !!sh; scene.add(b); return b; };

{ // pitch
  const S = 40, c = document.createElement('canvas'); c.width = HL * 2 * S; c.height = HW * 2 * S; const g = c.getContext('2d');
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#2b8f5b' : '#32a067'; g.fillRect(i * c.width / 12, 0, c.width / 12 + 1, c.height); }
  g.translate(c.width / 2, c.height / 2); g.scale(S, S); g.strokeStyle = '#f4fff6'; g.lineWidth = .11;
  g.strokeRect(-HL + .1, -HW + .1, HL * 2 - .2, HW * 2 - .2); g.beginPath(); g.moveTo(0, -HW); g.lineTo(0, HW); g.stroke();
  g.beginPath(); g.arc(0, 0, 3.6, 0, 7); g.stroke(); g.fillStyle = '#f4fff6'; g.beginPath(); g.arc(0, 0, .16, 0, 7); g.fill();
  for (const s of [-1, 1]) { g.beginPath(); g.arc(s * HL, 0, 7, 0, 7); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(HL * 2, HW * 2), new THREE.MeshLambertMaterial({ map: t })); p.rotation.x = -Math.PI / 2; p.receiveShadow = true; scene.add(p);
  const o = new THREE.Mesh(new THREE.PlaneGeometry(160, 120), mat(0x35265a)); o.rotation.x = -Math.PI / 2; o.position.y = -.05; scene.add(o);
}
const netTex = (nx, ny) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(nx, ny); return t; };
const netMat = (nx, ny, o) => new THREE.MeshBasicMaterial({ map: netTex(nx, ny), transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false });
{ // walls, cage, goals, crowd
  const wall = mat(0x5a3fa0), rail = mat(0xfff7ea);
  box(HL * 2 + .6, 1, .3, wall, 0, .5, -HW - .15, true); box(HL * 2 + .6, .07, .34, rail, 0, 1.03, -HW - .15);
  box(HL * 2 + .6, .35, .3, wall, 0, .17, HW + .15);
  const len = HW - GW / 2;
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) { box(.3, 1, len, wall, s * (HL + .15), .5, q * (GW / 2 + len / 2), true); box(.34, .07, len, rail, s * (HL + .15), 1.03, q * (GW / 2 + len / 2)); }
    const post = new THREE.CylinderGeometry(.07, .07, GH, 10), white = mat(0xffffff);
    for (const q of [-1, 1]) { const m = new THREE.Mesh(post, white); m.position.set(s * HL, GH / 2, q * GW / 2); m.castShadow = true; scene.add(m); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, GW + .14, 10), white); bar.rotation.x = Math.PI / 2; bar.position.set(s * HL, GH, 0); bar.castShadow = true; scene.add(bar);
    const pl = (w, h, nx, ny, x, y, z, rx, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), netMat(nx, ny, .55)); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); scene.add(m); };
    pl(GW, GH, 18, 8, s * (HL + NET), GH / 2, 0, 0, Math.PI / 2); pl(NET, GW, 5, 18, s * (HL + NET / 2), GH, 0, -Math.PI / 2, 0);
    for (const q of [-1, 1]) pl(NET, GH, 5, 8, s * (HL + NET / 2), GH / 2, q * GW / 2, 0, 0);
    const cage = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, 3.4), netMat(48, 6, .13)); cage.rotation.y = Math.PI / 2; cage.position.set(s * (HL + .2), 2.9, 0); scene.add(cage);
  }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(HL * 2, 3.4), netMat(80, 6, .13)); back.position.set(0, 2.8, -HW - .2); scene.add(back);
  for (let x = -HL; x <= HL; x += 5.75) box(.12, 4.6, .12, rail, x, 2.3, -HW - .25);
  for (let i = 0; i < 6; i++) box(66, .9, 1.3, mat(i % 2 ? 0x4a3680 : 0x412f72), 0, .3 + i * .75, -HW - 2.4 - i * 1.3);
}
for (const s of [-1, 1]) for (let i = 0; i < 5; i++) box(1.3, .9, HW * 2, mat(i % 2 ? 0x4a3680 : 0x412f72), s * (HL + 4.2 + i * 1.3), .3 + i * .75, 0);
const fans = []; let tints;
const crowd = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.27, .5, 2, 6), new THREE.MeshLambertMaterial(), 700), seats = [];
{ const cs = [US, THEM, 0xfff7ea, 0x7d63c9, 0x3ab0a2, 0xe0568a].map(c => new THREE.Color(c));
  tints = cs; for (let i = 0; i < 700; i++) { const r = i % 6, j = i - 420, e = j % 5, f = Math.floor(j / 5) % 28; if (j >= 0) seats.push([(j < 140 ? -1 : 1) * (HL + 4.2 + e * 1.3), 1.25 + e * .75, (f - 13.5) * .98 + Math.random() * .3, Math.random() * 6]); else seats.push([(Math.floor(i / 6) - 34.5) * .92 + Math.random() * .3, 1.25 + r * .75, -HW - 2.4 - r * 1.3, Math.random() * 6]); fans.push(Math.floor(Math.random() ** 1.4 * 6)); crowd.setColorAt(i, cs[fans[i]]); }
  scene.add(crowd); }
const M4 = new THREE.Matrix4(); let hype = 0;
const cheer = t => seats.forEach((s, i) => { M4.makeTranslation(s[0], s[1] + Math.abs(Math.sin(t * 7 + s[3])) * hype * .5, s[2]); crowd.setMatrixAt(i, M4); }) || (crowd.instanceMatrix.needsUpdate = true);
cheer(0);

// ---------- players ----------
const G = { body: new THREE.CapsuleGeometry(.25, .42, 4, 10), head: new THREE.SphereGeometry(.17, 14, 10), hair: new THREE.SphereGeometry(.18, 12, 8, 0, 7, 0, 1.5), leg: new THREE.BoxGeometry(.16, .74, .17), arm: new THREE.BoxGeometry(.11, .54, .12), hip: new THREE.CylinderGeometry(.25, .27, .26, 10), shoe: new THREE.BoxGeometry(.28, .1, .17) };
G.leg.translate(0, -.37, 0); G.arm.translate(0, -.24, 0); G.shoe.translate(.05, -.75, 0);
const SK = [0xf0c8a0, 0xc98d5e, 0x8a5a38, 0xe2b088], HR = [0x2a1a12, 0x5b3a1c, 0x14100f, 0xc58b3a];
function makePlayer(i) {
  const t = i > 4, gk = i % 5 === 0, kit = mat(gk ? (t ? 0x39c2d7 : 0xb8f04a) : t ? THEM : US), sh = mat(t ? 0x2b2350 : 0xffffff), skin = mat(SK[i * 7 % 4]);
  const root = new THREE.Group(), tilt = new THREE.Group(); root.add(tilt); const add = (g, m, x, y, z) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = true; tilt.add(q); return q; };
  add(G.body, kit, 0, 1.18, 0); add(G.hip, sh, 0, .84, 0); add(G.head, skin, .02, 1.74, 0); add(G.hair, mat(HR[i * 3 % 4]), -.02, 1.76, 0);
  const legs = [-1, 1].map(s => { const l = add(G.leg, skin, 0, .8, s * .13), b = new THREE.Mesh(G.shoe, mat(0x15101f)); l.add(b); return l; });
  const arms = [-1, 1].map(s => { const a = add(G.arm, kit, 0, 1.4, s * .32); a.rotation.x = -s * .22; return a; });
  scene.add(root); return { kit, sh, root, tilt, legs, arms, ph: i, fall: 0 };
}
const men = Array.from({ length: 10 }, (_, i) => makePlayer(i));
let rival = RIVALS[4], worn = kits(cfg.team, rival);
const squad = t => t ? rival : cfg.team, nameOf = p => squad(p.team).names[p.role];
function dress(r = rival) {                            // put both teams in their kits, everywhere they show
  rival = r; worn = kits(cfg.team, r); const css = document.documentElement.style;
  men.forEach((m, i) => { const w = worn[i > 4 ? 1 : 0]; m.kit.color.set(i % 5 ? w.shirt : w.gk); m.sh.color.set(w.shorts); });
  worn.forEach((w, i) => { css.setProperty('--k' + i, w.shirt); css.setProperty('--i' + i, inkOn(w.shirt)); tints[i].set(w.shirt); });
  opp.material.color.set(worn[1].shirt); fans.forEach((f, i) => { if (f < 2) crowd.setColorAt(i, tints[f]); }); crowd.instanceColor.needsUpdate = true;
  $('nA').textContent = cfg.team.name; $('nB').textContent = r.name;
}
const bc = document.createElement('canvas'); bc.width = 128; bc.height = 64; { const g = bc.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#1b1430'; for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { g.beginPath(); g.arc(i * 25.6 + (j % 2) * 12.8 + 6, j * 22 + 10, 6, 0, 7); g.fill(); } }
const ball = new THREE.Mesh(new THREE.SphereGeometry(R * 1.7, 20, 14), new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(bc), emissive: 0x333333 })); ball.castShadow = true; scene.add(ball);
const flat = (g, c, o = 1) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 1; scene.add(m); return m; };
const ring = flat(new THREE.RingGeometry(.48, .62, 28), 0xffffff), next = flat(new THREE.RingGeometry(.5, .57, 28), 0xffffff, .55), opp = flat(new THREE.RingGeometry(.48, .56, 28), THEM, .8);
const tri = new THREE.Shape(); tri.moveTo(.75, -.2); tri.lineTo(1.08, 0); tri.lineTo(.75, .2); const arrow = flat(new THREE.ShapeGeometry(tri), 0xffffff);
const bars = [0x1b1430, 0xffffff].map((c, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: c, depthTest: false })); s.renderOrder = 5 + i; scene.add(s); return s; });
const TR = 14, trail = Array.from({ length: TR }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(R, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .32 * (1 - i / TR), depthWrite: false })); m.visible = false; scene.add(m); return m; }), tp = [];

// ---------- layout: the stage always plays sideways, also when the phone is upright ----------
let W = 0, H = 0, turned = false;
function resize() {
  if (/INPUT/.test(document.activeElement?.tagName) && W) return;
  const w = innerWidth, h = innerHeight; turned = h > w; W = turned ? h : w; H = turned ? w : h;
  stage.style.width = W + 'px'; stage.style.height = H + 'px'; stage.classList.toggle('turn', turned);
  stage.style.transform = turned ? `translate(${w}px,0) rotate(90deg)` : ''; 
  ren.setPixelRatio(Math.min(devicePixelRatio || 1, quality)); ren.setSize(W, H); cam.aspect = W / H; cam.updateProjectionMatrix(); rects = null; restStick();
}
const pt = e => turned ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY];
let quality = 2, rects = null;

// ---------- input ----------
const keys = {}, held = { bS: null, bP: null, bR: null, bK: null }; let stick = null;
const restStick = () => { for (const i of ['base', 'knob']) { $(i).style.left = 104 + 'px'; $(i).style.top = H - 96 + 'px'; } };
const zones = () => rects ||= ['bS', 'bP', 'bR', 'bK'].filter(i => $(i).offsetWidth).map(i => { const e = $(i); return [i, e.offsetLeft + e.offsetWidth / 2, e.offsetTop + e.offsetHeight / 2, e.offsetWidth / 2]; });
const press = (i, id) => { held[i] = id; $(i).classList.toggle('on', id !== null); };
stage.addEventListener('pointerdown', e => {
  if (rp && !e.target.closest('button')) { rp.skip = true; return; }
  if (state !== 'play' || e.target.closest('button')) return; e.preventDefault(); const [x, y] = pt(e);
  if (e.pointerType === 'mouse' && e.button) return;
  if (x < W * .48) { stick = { id: e.pointerId, ox: x, oy: y, x: 0, y: 0 }; $('base').style.left = $('knob').style.left = x + 'px'; $('base').style.top = $('knob').style.top = y + 'px'; return; }
  let b = null, bd = 1e9; for (const [i, cx, cy, r] of zones()) { const d = hyp(x - cx, y - cy) - r; if (d < bd) { bd = d; b = i; } }
  if (bd < 34) { press(b, e.pointerId); try { navigator.vibrate?.(8); } catch {} }
});
addEventListener('pointermove', e => {
  if (!stick || e.pointerId !== stick.id) return; const [x, y] = pt(e); let dx = x - stick.ox, dy = y - stick.oy; const d = hyp(dx, dy), m = 48;
  if (d > m * 1.35) { const k = (d - m * 1.35) / d; stick.ox += dx * k; stick.oy += dy * k; dx = x - stick.ox; dy = y - stick.oy; }
  const q = Math.min(1, m / (hyp(dx, dy) || 1)); stick.x = dx * q / m; stick.y = dy * q / m;
  $('base').style.left = stick.ox + 'px'; $('base').style.top = stick.oy + 'px'; $('knob').style.left = stick.ox + dx * q + 'px'; $('knob').style.top = stick.oy + dy * q + 'px';
});
const lift = e => { if (stick && e.pointerId === stick.id) { stick = null; restStick(); } for (const i in held) if (held[i] === e.pointerId) press(i, null); };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
const clearInput = () => { stick = null; restStick(); for (const i in held) press(i, null); for (const k in keys) keys[k] = 0; };
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (rp && !e.repeat) rp.skip = true; keys[e.code] = 1; if (state === 'play' && /Arrow|Space/.test(e.code)) e.preventDefault(); if (e.code === 'KeyP' && !e.repeat) state === 'play' ? pause() : state === 'pause' && resume(); });
addEventListener('keyup', e => { keys[e.code] = 0; });
function input() {
  let x = (keys.ArrowRight || keys.KeyD || 0) - (keys.ArrowLeft || keys.KeyA || 0), z = (keys.ArrowDown || keys.KeyS || 0) - (keys.ArrowUp || keys.KeyW || 0); const m = hyp(x, z); if (m > 1) { x /= m; z /= m; }
  if (stick) { const d = hyp(stick.x, stick.y); if (d > .15) { const k = Math.min(1, (d - .15) / .55) / d; x = stick.x * k; z = stick.y * k; } }
  return { x, z, sprint: held.bR !== null || !!(keys.ShiftLeft || keys.ShiftRight), pass: held.bP !== null || !!keys.KeyJ, shoot: held.bS !== null || !!keys.KeyK, skill: held.bK !== null || !!keys.KeyL };
}

// ---------- sound ----------
let ac, out, crowdGain, noise;
function audio() {
  if (!ac) { try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 650; f.Q.value = .6; crowdGain = ac.createGain(); crowdGain.gain.value = 0; s.connect(f).connect(crowdGain).connect(out); s.start();
  } catch { ac = null; return; } }
  ac.resume?.(); out.gain.value = cfg.mute ? 0 : .8;
}
function tone(f0, f1, t, v, type = 'sine', at = 0) { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + t); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.001, n + t); o.connect(g).connect(out); o.start(n); o.stop(n + t); }
function hiss(f, t, v) { if (!ac) return; const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(), n = ac.currentTime; s.buffer = noise; q.type = 'lowpass'; q.frequency.value = f; g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.001, n + t); s.connect(q).connect(g).connect(out); s.start(n, Math.random() * 2); s.stop(n + t); }
const whistle = n => { for (let i = 0; i < n; i++) tone(2350, 2250, i === n - 1 ? .5 : .16, .14, 'square', i * .24); };
const swell = v => { hype = Math.max(hype, v); };

// ---------- flow ----------
let state = 'menu', M = new Match({ human: false, length: 1e9, seed: Date.now() }), acc = 0, prev = 0, tm = 0, msgT = 0, shake = 0;
const VIEW = 12, CLIP = 200; let buf = [], clips = [], rp = null, celebrate = 0;
let tie = null, posing = false;                         // tie: the cup match being played
const show = id => { posing = id === 'team'; for (const i of ['menu', 'paused', 'over', 'help', 'cup', 'team']) $(i).classList.toggle('hide', i !== id); $('hud').classList.toggle('hide', state === 'menu' || state === 'over'); };
const say = (a, b = '', t = 1.6, small = 0) => { const m = $('msg'); m.classList.toggle('sm', !!small); m.textContent = a; if (b) { const s = document.createElement('small'); s.textContent = b; m.append(s); } m.classList.add('on'); msgT = t; };
let lock; const wake = async on => { try { if (on) lock = await navigator.wakeLock?.request('screen'); else lock?.release(); } catch {} };
function start(kind) {
  audio(); if (cfg.help !== 2) { cfg.help = 2; save(); after = () => start(kind); return show('help'); }
  if (matchMedia('(pointer:coarse)').matches && !document.fullscreenElement) document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  const so = kind === 'shootout', c = kind === 'cup' && cfg.cup && !Cup.over(cfg.cup) ? cfg.cup : null; tie = c;
  if (c) dress(RIVALS[Cup.opponent(c)]); else { const o = RIVALS.filter(t => t && t !== rival); dress(o[Math.floor(Math.random() * o.length)]); }
  M = new Match({ level: c ? Cup.strength(c) : cfg.level, rival: rival.style, length: cfg.mins * 60, seed: Date.now(), style: cfg.style, pens: !!c || !!cfg.pens, shootout: so }); M.tally = [];
  clearInput(); state = 'play'; acc = 0; tp.length = 0; buf = []; clips = []; rp = null; lastMode = ''; hudKey = ''; show(''); rects = null; hud(true); wake(1);
  $('quit').textContent = c ? 'Leave (replay this match later)' : 'Quit match';
  so ? say('Shootout', `v ${rival.name}, five kicks each`, 1.6) : say(c ? Cup.ROUNDS[c.round] : 'Kick off', `${cfg.team.name} v ${rival.name}. You attack to the right`, 1.6);
}
let after = null;
function pause() { if (state !== 'play') return; state = 'pause'; clearInput(); show('paused'); wake(0); }
function resume() { audio(); state = 'play'; show(''); wake(1); }
function menu(to) { state = 'menu'; tie = null; $('cupgo').textContent = cfg.cup && !Cup.over(cfg.cup) ? 'Continue cup' : 'Cup'; rp = null; buf = []; $('rep').classList.add('hide'); M = new Match({ human: false, length: 1e9, seed: Date.now() }); tp.length = 0; $('msg').classList.remove('on'); show(typeof to === 'string' ? to : 'menu'); wake(0); }
function over() {
  state = 'over'; const pk = M.so ? M.so.kicks.map(k => k.reduce((x, y) => x + y, 0)) : [0, 0], [a, b] = M.score.map((v, i) => v + pk[i]), [p, q] = M.stats, only = M.time < 1, all = p.poss + q.poss || 1; $('res').textContent = `${a > b ? 'You win' : a < b ? 'You lose' : 'Draw'} ${only ? pk.join('-') : M.score.join('-')}${M.so && !only ? ` (${pk.join('-')} on penalties)` : ''}`;
  $('goals').classList.toggle('hide', !clips.length); $('goals').textContent = clips.length === 1 ? 'Watch the goal' : 'Watch goals';
  const rows = [['', cfg.team.name, rival.name], ['Shots', p.shots, q.shots], ['On target', p.onTarget, q.onTarget], ['Possession', Math.round(p.poss / all * 100) + '%', Math.round(q.poss / all * 100) + '%'], ['Passes completed', ...[p, q].map(s => Math.round(s.passOk / (s.passes || 1) * 100) + '%')], ['Tackles won', p.tackles, q.tackles], ['Fouls', p.fouls, q.fouls]];
  $('stats').classList.toggle('hide', only); $('stats').replaceChildren(...rows.map(r => { const t = document.createElement('tr'); r.forEach(c => t.insertCell().textContent = c); return t; })); show('over'); wake(0); clearInput();
  $('again').textContent = tie ? 'Continue' : 'Play again';
  if (tie) { for (const r of M.tally) { const n = cfg.team.names[r]; tie.goals[n] = (tie.goals[n] || 0) + 1; } if (Cup.finish(tie, M.so ? [...M.score, ...pk] : [...M.score]) && Cup.over(tie)) cfg.won[tie.level]++; save(); tie = null; $('again').dataset.cup = 1; } else delete $('again').dataset.cup;
}

// ---------- cup ----------
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
let sure = 0;
function cupScreen() {
  if (!cfg.cup) { cfg.cup = Cup.newCup(cfg.level); save(); } const c = cfg.cup, done = Cup.over(c), won = done && c.champ === 0, team = i => i ? RIVALS[i] : cfg.team, lv = ['Easy', 'Normal', 'Hard'][c.level]; sure = 0;
  $('cupt').textContent = won ? 'You won the cup!' : done ? `Out in the ${Cup.ROUNDS[c.out].toLowerCase()}` : `${Cup.ROUNDS[c.round]} v ${team(Cup.opponent(c)).name}`;
  const top = Object.entries(c.goals).sort((a, b) => b[1] - a[1])[0];
  $('cups').textContent = [`${lv} cup`, done && !won && `${team(c.champ).name} won it`, top && `Your top scorer: ${top[0]}, ${top[1]}`, cfg.won[c.level] && `${lv} cups won: ${cfg.won[c.level]}`].filter(Boolean).join('  ·  ');
  $('trophy').classList.toggle('hide', !won); $('bracket').replaceChildren(...[0, 1, 2].map(r => {
    const col = el('div', 'col'); col.append(el('span', 'rd', Cup.ROUNDS[r]));
    const box = el('div', 'ties'); for (let k = 0; k < 4 >> r; k++) { const t = el('div', 'tie'), s = c.res[r]?.[k]; for (const h of [0, 1]) { const id = c.r[r]?.[k * 2 + h], l = el('div', id === undefined ? 'tbd' : (id === 0 ? 'me ' : '') + (s ? (Cup.winner(s) === h ? 'w' : 'l') : '')), d = el('i'); if (id !== undefined) d.style.background = team(id).shirt; l.append(d, el('span', '', id === undefined ? 'To be decided' : team(id).name), el('b', '', s ? s[h] + (s.length > 2 ? ` (${s[2 + h]})` : '') : '')); t.append(l); } box.append(t); }
    col.append(box); return col; }));
  $('cupplay').classList.toggle('hide', done); $('cupnew').textContent = done ? 'New cup' : 'Start over'; $('cupnew').className = done ? 'go' : 'o';
  $('conf').replaceChildren(...(won ? Array.from({ length: 60 }, (_, i) => { const p = el('i'); p.style.cssText = `left:${Math.random() * 100}%;background:${[worn[0].shirt, '#ffd23f', '#fff7ea', '#3ab0a2'][i % 4]};animation-delay:${-Math.random() * 5}s;animation-duration:${3 + Math.random() * 3}s`; return p; }) : []));
  if (won) { swell(1.6); } show('cup');
}
$('cupgo').onclick = () => { audio(); cupScreen(); }; $('cupplay').onclick = () => start('cup'); $('cupback').onclick = () => menu();
$('cupnew').onclick = () => { if (!Cup.over(cfg.cup) && cfg.cup.round && !sure) { sure = 1; $('cupnew').textContent = 'Tap again to scrap this cup'; return; } cfg.cup = Cup.newCup(cfg.level); save(); cupScreen(); };

// ---------- team editor ----------
function editor() {
  const swatch = (id, list, key) => $(id).replaceChildren(...list.map(c => { const b = el('button', 'sw'); b.style.background = c; b.setAttribute('aria-label', `${key} ${c}`); b.setAttribute('aria-pressed', cfg.team[key] === c); b.onclick = () => { cfg.team[key] = c; save(); dress(); editor(); }; return b; }));
  swatch('shirts', SHIRTS, 'shirt'); swatch('shorts', SHORTS, 'shorts');
  if (!$('names').children.length) $('names').append(...ROLES.map((r, i) => { const l = el('label', '', r), n = el('input'); n.id = 'pn' + i; n.maxLength = 12; n.autocomplete = 'off'; n.spellcheck = false; l.append(n); return l; }));
  const wire = (e, get, set) => { e.value = get(); e.oninput = () => { if (e.value.trim()) { set(e.value); save(); $('nA').textContent = cfg.team.name; } }; e.onblur = () => { cfg.team = cleanTeam(cfg.team); save(); e.value = get(); setTimeout(() => { if (!/INPUT/.test(document.activeElement?.tagName)) $('team').classList.remove('typing'); resize(); }, 350); }; e.onfocus = () => { $('team').classList.add('typing'); setTimeout(() => e.scrollIntoView({ block: 'start', behavior: 'smooth' }), 250); }; e.onkeydown = k => { if (k.key === 'Enter') e.blur(); }; };
  wire($('tname'), () => cfg.team.name, v => cfg.team.name = v); ROLES.forEach((_, i) => wire($('pn' + i), () => cfg.team.names[i], v => cfg.team.names[i] = v));
}
$('teamgo').onclick = () => { editor(); show('team'); }; $('teamok').onclick = () => { document.activeElement?.blur?.(); menu(); }; $('teamreset').onclick = () => { cfg.team = cleanTeam(DEFAULT); save(); dress(); editor(); };
$('play').onclick = () => start('friendly'); $('again').onclick = () => { if ($('again').dataset.cup) { menu('cup'); cupScreen(); } else start(M.time < 1 ? 'shootout' : 'friendly'); }; $('shootout').onclick = () => start('shootout');
$('goals').onclick = () => { reel = clips.slice(); nextClip(); }; $('sty').onclick = () => { cfg.style = (cfg.style + 1) % 3; save(); syncAll(); setStyle(); say(STYLES[cfg.style].name, '', 1, 1); }; $('pause').onclick = pause; $('resume').onclick = resume; $('quit').onclick = $('back').onclick = () => menu();
$('how').onclick = () => { after = null; show('help'); }; $('helpok').onclick = () => { cfg.help = 2; save(); const f = after; after = null; f ? f() : show('menu'); };
const syncs = [], syncAll = () => syncs.forEach(f => f()), setStyle = () => { $('sty').textContent = STYLES[cfg.style].name; if (M.human) M.style[0] = cfg.style; };
document.querySelectorAll('.row[data-k]').forEach(r => { const k = r.dataset.k, sync = () => r.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === +cfg[k])); r.onclick = e => { const b = e.target.closest('button'); if (!b) return; cfg[k] = +b.dataset.v; save(); syncAll(); setStyle(); audio(); }; syncs.push(sync); sync(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); ac?.suspend?.(); } else if (state !== 'pause') ac?.resume?.(); });

// ---------- replays: the last seconds are recorded as plain numbers and played back through the same drawing code ----------
let reel = [];
function record() {
  const f = new Float32Array(10 * VIEW + 7); M.P.forEach((p, i) => f.set([p.x, p.z, p.face, p.vx, p.vz, p.kick, p.slide, p.down, p.dive, p.dvz, p.skill, p.trip], i * VIEW));
  f.set([M.b.x, M.b.y, M.b.z, M.b.vx, M.b.vz, M.owner ? M.owner.id : -1, M.pen ? 1 : 0], 10 * VIEW); buf.push(f); if (buf.length > 420) buf.shift();
}
function view(clip, t) {
  const i = Math.min(clip.f.length - 2, Math.floor(t)), a = clip.f[i], b = clip.f[i + 1], o = 10 * VIEW;
  const P = M.P.map((p, k) => { const j = k * VIEW; return { id: k, team: p.team, role: p.role, dir: p.dir, px: a[j], pz: a[j + 1], x: b[j], z: b[j + 1], face: b[j + 2], vx: b[j + 3], vz: b[j + 4], kick: b[j + 5], slide: b[j + 6], down: b[j + 7], dive: b[j + 8], dvz: b[j + 9], skill: b[j + 10], trip: b[j + 11], stam: 1 }; });
  return { P, b: { px: a[o], py: a[o + 1], pz: a[o + 2], x: b[o], y: b[o + 1], z: b[o + 2], vx: b[o + 3], vz: b[o + 4] }, owner: P[b[o + 5]] || null, phase: 'replay', scorer: null, score: M.score };
}
function play(clip, done) { rp = { clip, t: 0, skip: false, done, cam: clip.cam }; tp.length = 0; lastMode = ''; $('msg').classList.remove('on'); $('hud').classList.add('hide'); $('rep').classList.remove('hide'); }
function endReplay() { const d = rp.done; rp = null; lastMode = ''; tp.length = 0; $('rep').classList.add('hide'); if (state === 'play') $('hud').classList.remove('hide'); clearInput(); d?.(); }
function nextClip() { const c = reel.shift(); if (!c) return show('over'); show(''); play({ ...c, cam: (c.cam + 1) % 3 }, nextClip); }
function runReplay(dt) {
  const c = rp.clip, near = rp.t > c.goal - 55; rp.t += dt * 60 * (near ? .42 : 1);     // slow motion for the finish
  if (rp.skip || rp.t >= c.f.length - 2) { if (rp.skip) reel = []; return endReplay(); }
  draw(dt, rp.t % 1, view(c, rp.t));
}

function events() {
  for (const e of M.ev) {
    if (state === 'menu') continue; const mine = e.p && e.p === M.ctrl;
    if (e.type === 'kick') { tone(170, 60, .09, .5); hiss(1500, .04, .2); }
    else if (e.type === 'shot') { tone(150, 42, .16, .9); hiss(2400, .07, .45); swell(.45); if (mine) try { navigator.vibrate?.(22); } catch {} }
    else if (e.type === 'wall') { if (e.v > 3) hiss(500, .16, Math.min(.6, e.v * .03)); }
    else if (e.type === 'post') { tone(980, 900, .5, .35, 'triangle'); swell(.8); if (M.phase === 'play') say('Woodwork!', '', .9, 1); }
    else if (e.type === 'slide') hiss(1100, .22, .16);
    else if (e.type === 'skill') { hiss(1800, .1, .2); if (e.ok) { swell(.65); if (mine) { say('Past him!', '', .7, 1); try { navigator.vibrate?.(18); } catch {} } } }
    else if (e.type === 'onetwo') { try { navigator.vibrate?.([10, 40, 10]); } catch {} }
    else if (e.type === 'tackle') hiss(700, .09, .5);
    else if (e.type === 'save') { hiss(500, .12, .5); swell(.7); if (M.phase === 'play' && M.shot) say(e.p.team ? 'Saved' : 'Great save', '', .8, 1); }
    else if (e.type === 'whistle') whistle(1);
    else if (e.type === 'goal') { whistle(2); swell(1.6); shake = .5; const own = e.p.team !== e.team; celebrate = 0; pend = cfg.replay ? 1 : 0; if (!e.team && !own) M.tally.push(e.p.role); say(e.team ? `${rival.name} score` : 'Goal!', own ? 'Own goal' : nameOf(e.p), 2.8); try { navigator.vibrate?.(e.team ? 60 : [60, 50, 140]); } catch {} }
    else if (e.type === 'foul') { whistle(1); swell(.6); say(e.pen ? 'Penalty!' : 'Foul', e.pen ? (e.p.team ? 'You take it' : `${rival.name} take it`) : '', 1.4, !e.pen); }
    else if (e.type === 'pen') { clearInput(); $('hint').textContent = e.team ? 'Push left or right to dive as he kicks. He opens his body towards his corner.' : 'Push left or right to aim, hold Shoot for power, release'; }
    else if (e.type === 'penres') { const g = e.res === 'goal'; swell(g ? 1.4 : .9); if (g) hiss(500, .3, .3); say(g ? 'Goal!' : e.res === 'save' ? (e.team ? 'You saved it!' : 'Saved') : 'Missed', '', 1.3); try { navigator.vibrate?.(40); } catch {} }
    else if (e.type === 'end') { whistle(3); setTimeout(() => state === 'play' && M.phase === 'over' && over(), 1700); say(M.so ? (M.so.win ? `${rival.name} win` : 'You win!') : 'Full time', '', 1.7); }
  }
  M.ev.length = 0;
}

// ---------- drawing ----------
const look = new THREE.Vector3(), want = new THREE.Vector3(), at = new THREE.Vector3(0, 0, 0), rg = $('radar').getContext('2d'); let hudKey = '', btnKey = '', lastMode = '', pend = 0, fov = 34;
function hud(force) {
  const left = Math.max(0, Math.ceil(M.length - M.time)), k = M.score + '|' + left; if (k !== hudKey || force) { hudKey = k; $('sc').textContent = M.score.join(' - '); $('clock').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); }
  const pn = M.pen, party = M.phase === 'goal'; $('touch').classList.toggle('hide', party); $('touch').classList.toggle('pen', !!pn); $('hint').classList.toggle('hide', !pn || pn.st === 'done' || pn.st === 'fly'); $('radar').classList.toggle('hide', !!pn || party); $('sty').classList.toggle('hide', !!pn || party); $('msg').classList.toggle('up', party); $('bS').classList.toggle('hide', !!pn && pn.team === 1);
  const kk = M.so ? JSON.stringify(M.so.kicks) : ''; if ($('pk').dataset.k !== kk) { $('pk').dataset.k = kk; $('pk').replaceChildren(...(M.so ? M.so.kicks.map((l, t) => { const d = document.createElement('div'), n = Math.max(5, M.so.kicks[0].length, M.so.kicks[1].length); for (let i = Math.max(0, n - 8); i < n; i++) { const s = document.createElement('i'); s.className = l[i] === undefined ? '' : l[i] ? 'in' : 'out'; d.append(s); } d.className = t ? 'b' : 'a'; return d; }) : [])); }
  if (M.so) $('clock').textContent = 'Pens';
  const who = M.ctrl && !party && state !== 'menu' ? nameOf(M.ctrl) : ''; if ($('who').textContent !== who) $('who').textContent = who;
  const att = pn ? pn.team === 0 : M.owner ? M.owner.team === 0 : M.last === 0; if (att !== btnKey) { btnKey = att; $('bP').textContent = att ? 'Pass' : 'Switch'; $('bS').textContent = att ? 'Shoot' : 'Tackle'; }
  const hide = !!pn || !att, lp = M.lastPass, two = !!M.oneTwo || !!(lp && M.time - lp.t < .5 && !M.owner); if ($('bK').classList.contains('hide') !== hide) { $('bK').classList.toggle('hide', hide); if (hide) press('bK', null); rects = null; }
  $('bP').classList.toggle('two', two); if (att && !pn) { const l = two ? 'One-two' : 'Pass'; if ($('bP').textContent !== l) $('bP').textContent = l; }
  rg.clearRect(0, 0, 264, 168); rg.fillStyle = 'rgba(27,20,48,.6)'; rg.fillRect(0, 0, 264, 168); rg.strokeStyle = 'rgba(255,247,234,.5)'; rg.lineWidth = 2; rg.strokeRect(1, 1, 262, 166); rg.beginPath(); rg.moveTo(132, 0); rg.lineTo(132, 168); rg.stroke();
  const X = x => 132 + x / HL * 124, Y = z => 84 + z / HW * 76, dot = (x, z, r, c) => { rg.fillStyle = c; rg.beginPath(); rg.arc(X(x), Y(z), r, 0, 7); rg.fill(); if (r === 7) { rg.strokeStyle = 'rgba(255,247,234,.75)'; rg.lineWidth = 1.5; rg.stroke(); } };
  for (const p of M.P) { if (p === M.ctrl) dot(p.x, p.z, 10, '#fff'); dot(p.x, p.z, 7, worn[p.team].shirt); } dot(M.b.x, M.b.z, 5, '#fff');
}
function draw(dt, a, V = M) {
  const L = (p, q) => p + (q - p) * a, b = V.b, rep = V !== M;
  V.P.forEach((p, i) => {
    const m = men[i], x = L(p.px, p.x), z = L(p.pz, p.z), v = hyp(p.vx, p.vz); m.root.position.set(x, 0, z); m.root.rotation.y = -p.face;
    m.ph += v * dt * 2.15; let sw = Math.sin(m.ph) * Math.min(1, v / 5) * .95, lean = -Math.min(.22, v * .028), roll = 0, y = Math.abs(Math.cos(m.ph)) * Math.min(1, v / 6) * .06, l0 = sw, l1 = -sw, a0 = -sw * .8, a1 = sw * .8;
    if (p.kick > 0) { l1 = 1.25 - Math.abs(p.kick - .16) * 6; a0 = .7; }
    if (p.slide > 0) { lean = 1.12; y = -.12; l0 = .35; l1 = .1; a0 = a1 = -1; }
    else if (p.down > .02 && p.dive <= 0) { lean = Math.min(1.1, p.down * 3.4) * (p.role ? 1 : 0); y = -.12 * lean; }
    if (p.skill > 0) { const s = Math.sin(p.skill * 34); l0 = s * 1.1; l1 = -s * 1.1; a0 = 1; a1 = -1; roll = s * .28; }      // quick feet
    else if (p.trip > 0 && p.down <= 0) { lean = Math.min(.55, p.trip * 1.6); roll = Math.sin(p.trip * 16) * .3; a0 = 1.5; a1 = 1.2; l0 = .5; l1 = -.5; }
    if (p.role === 0) { a0 = a1 = V.owner === p ? 1.3 : .5; if (p.dive > 0 || p.down > 0) { const f = p.dive > 0 ? Math.min(1, (.55 - p.dive) * 7) : Math.min(1, p.down * 4); roll = f * 1.35 * Math.sign(p.dvz || 1) * p.dir; y = f * (p.dive > 0 ? .35 : .05); a0 = a1 = 2.9; } }
    if (V.phase === 'goal' && p.team === V.scorer.team) { a0 = a1 = 2.8; y += Math.abs(Math.sin(tm * 8 + i)) * .25; }
    const k = Math.min(1, dt * 22), T = m.tilt; T.rotation.z += (lean - T.rotation.z) * k; T.rotation.x += (roll - T.rotation.x) * k; T.position.y += (y - T.position.y) * k;
    m.legs[0].rotation.z = l0; m.legs[1].rotation.z = l1; m.arms[0].rotation.z = a0; m.arms[1].rotation.z = a1;
  });
  const bx = L(b.px, b.x), by = L(b.py, b.y), bz = L(b.pz, b.z); const d = hyp(bx - ball.position.x, bz - ball.position.z);
  if (d > 1e-4 && d < 3) { const ax = new THREE.Vector3(bz - ball.position.z, 0, -(bx - ball.position.x)).normalize(); ball.rotateOnWorldAxis(ax, d / R * .7); }
  ball.position.set(bx, by + R * .7, bz);
  if (hyp(b.vx, b.vz) > 14 && !V.owner) tp.unshift([bx, by, bz]); else tp.pop(); tp.length = Math.min(tp.length, TR); trail.forEach((t, i) => { t.visible = !!tp[i]; if (tp[i]) { t.position.set(...tp[i]); t.scale.setScalar(1 - i / TR); } });
  const c = state !== 'play' && state !== 'pause' || rep || V.phase === 'goal' || V.phase === 'over' ? null : M.ctrl; ring.visible = arrow.visible = !!c; bars.forEach(s => s.visible = !!c && !(M.pen && !M.charge));
  const o = V.owner; opp.visible = !!o && o.team === 1 && !!c; if (opp.visible) opp.position.set(L(o.px, o.x), .03, L(o.pz, o.z));
  let nm = null; const inp = c ? input() : null;
  if (c) {
    const x = L(c.px, c.x), z = L(c.pz, c.z); ring.position.set(x, .035, z); arrow.position.set(x, .035, z); arrow.rotation.z = -c.face;
    const ch = M.charge, f = ch || c.stam, w = ch ? 1.3 : .9; bars[0].position.set(x, 2.25, z); bars[0].scale.set(w + .08, .2, 1); bars[1].position.set(x, 2.25, z); bars[1].center.set(.5 / Math.max(f, .02), .5); bars[1].scale.set(w * Math.max(f, .02), .12, 1); bars[1].material.color.set(ch > .92 ? 0xff2e2e : ch ? 0xff9b3c : c.stam < .25 ? 0xff7a6a : 0x8ff0c0);
    if (M.owner === c) { const m = hyp(inp.x, inp.z); nm = m > .25 ? M.pickMate(c, inp.x / m, inp.z / m) : M.pickMate(c, Math.cos(c.face), Math.sin(c.face)); }
  }
  if (M.pen) arrow.visible = M.pen.team === 0; if (arrow.visible && M.pen && M.pen.st === 'aim') arrow.rotation.z = -Math.atan2(clamp(inp.x, -1, 1) * .5, 1);
  next.visible = !!nm; if (nm) next.position.set(L(nm.px, nm.x), .03, L(nm.pz, nm.z));
  // cameras
  const mode = posing ? 'pose' : rep ? 'rep' + rp.cam : V.phase === 'pen' ? 'pen' + M.pen.team + M.pen.st.replace(/run|fly|done/, 'aim') : V.phase === 'goal' && celebrate > .7 ? 'hero' : 'tv', cut = mode !== lastMode; lastMode = mode;
  let f = 34; const px = cam.position;
  if (mode === 'pose') { const a = W / H, d = 5.6 / (Math.tan(.279) * a) + 1.5; px.set(-1.7, 1.75, d); look.set(-1.7, 1.02, 0); f = 32; }
  else if (mode === 'tv') {
    const z = [.7, 1, 1.28][cfg.cam], end = clamp((Math.abs(bx) - 9) / 9, 0, 1), lead = V.phase === 'play' ? clamp(b.vx * .22, -3, 3) : 0, lim = [19, 15.5, 12][cfg.cam];
    f = 34 - end * 5; want.set(clamp(bx + lead, -lim, lim), 0, clamp(bz * [.8, .55, .4][cfg.cam], -8, 8)); cut ? at.copy(want) : at.lerp(want, Math.min(1, dt * 3.2));
    shake = Math.max(0, shake - dt); const q = shake * .5; px.set(at.x * .93 + (Math.random() - .5) * q, 15.5 * z + (Math.random() - .5) * q, at.z * .72 + 25 * z); look.set(at.x, 0, at.z + .6);
  } else if (mode === 'hero') {                        // close on the scorer
    const w = V.scorer, x = L(w.px, w.x), z = L(w.pz, w.z); want.set(x + 1.5 * w.dir, 1.7, z + 7.5); cut ? px.copy(want) : px.lerp(want, Math.min(1, dt * 4)); look.set(x, 2, z); f = 34;
  } else if (mode.startsWith('pen')) {                 // behind the taker
    const d = M.pen.dir; px.set(d * (HL - SPOT - 6.8), 2.9, d * 1.5); look.set(d * HL, .95, 0); f = 38 - Math.min(1, M.pen.st === 'aim' ? 0 : 1) * 4;
  } else {
    const s = rp.clip.side, near = clamp((rp.t - rp.clip.goal + 90) / 60, 0, 1);
    if (rp.cam === 0) { px.set(s * (HL + 3.4), 3.6, 4.6); want.set(bx, .7, bz); f = 46 - near * 12; }                       // behind the net
    else if (rp.cam === 1) { want.set(bx, .7, bz); const q = new THREE.Vector3(clamp(bx - s * 3, -20, 20), 3.4 - near, HW + 3.5); cut ? px.copy(q) : px.lerp(q, Math.min(1, dt * 2.5)); f = 36 - near * 14; }   // touchline zoom
    else { want.set(bx + s * 2, .8, bz * .8); const q = new THREE.Vector3(bx - s * 8, 3.4, bz + (bz > 0 ? -2.5 : 2.5)); if (cut) px.copy(q); else if (rp.t < rp.clip.goal - 25) px.lerp(q, Math.min(1, dt * 4)); f = 42 - near * 6; }                       // chasing the attack
    cut ? look.copy(want) : look.lerp(want, Math.min(1, dt * 9));
  }
  fov = cut ? f : fov + (f - fov) * Math.min(1, dt * 3); if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.lookAt(look);
  if (hype > .02) cheer(tm); hype = Math.max(0, hype - dt * .5); if (crowdGain) crowdGain.gain.setTargetAtTime(state === 'play' ? .035 + hype * .16 : .012, ac.currentTime, .12);
  ren.render(scene, cam);
}
function replayGoal() {                                // the clip runs from about 2.7 s before the goal until just after it
  const from = buf.length - Math.round(celebrate * 60), s = Math.max(0, from - CLIP), clip = { f: buf.slice(s, from + 40), goal: from - s, side: M.conceder ? 1 : -1, cam: clips.length % 3 };
  if (clip.f.length < 60) return; clips.push(clip); play(clip, () => { M.pt = Math.min(M.pt, .1); });
}
function pose() {                                      // the squad lines up beside the editor
  M.P.forEach((p, i) => { const on = i < 5; p.x = p.px = on ? [2, 0, 1, 3, 4][i] * .95 : 0; p.z = p.pz = on ? 0 : -40; p.face = Math.PI / 2 + (on ? Math.sin(tm * .9 + i * .3) * .5 : 0); p.vx = p.vz = 0; p.kick = p.slide = p.down = p.dive = p.skill = p.trip = 0; });
  M.owner = null; Object.assign(M.b, { x: 1.9, px: 1.9, z: 1.1, pz: 1.1, y: R, py: R, vx: 0, vy: 0, vz: 0 });
}
let slow = 0, n = 0;
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - prev) / 1000, dt = Math.min(.05, raw || .016); prev = t; if (window.__c5.stop) return;
  if (rp && state !== 'pause') { tm += dt; acc = 0; return runReplay(dt); }
  if (posing) { tm += dt; pose(); return draw(dt, 1); }
  if (state !== 'pause') { tm += dt; acc += dt; const i = state === 'play' ? input() : undefined; while (acc >= 1 / 60) { acc -= 1 / 60; M.step(1 / 60, i); if (state === 'play') record(); events(); } }
  if (state === 'play' && M.phase === 'goal') { celebrate += dt; if (pend && celebrate > 2.3) { pend = 0; replayGoal(); } }
  if (msgT > 0 && state !== 'pause' && (msgT -= dt) <= 0) $('msg').classList.remove('on');
  if (state === 'play' && raw < .2) { slow += raw; if (++n === 90) { if (slow / n > 1 / 45 && quality > 1) { quality = Math.max(1, quality - .35); resize(); } slow = n = 0; } }   // drop resolution if the phone struggles
  if (state !== 'menu') hud(); draw(dt, acc * 60);
}
addEventListener('resize', resize); window.__c5 = { cfg, save, cupScreen, Cup, get tie() { return tie; }, get rp() { return rp; }, runReplay, replayGoal, record, set celebrate(v) { celebrate = v; }, clearInput, get M() { return M; }, draw, hud, events, start, over, input, set state(s) { state = s; }, get state() { return state; } };
dress(RIVALS[1 + Math.floor(Math.random() * 7)]); menu(); setStyle(); resize(); $('load').remove(); requestAnimationFrame(frame);
