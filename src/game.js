import * as THREE from 'three';
import { Match, HL, HW, GW, GH, R, NET } from './sim.js';

const $ = i => document.getElementById(i), hyp = Math.hypot, clamp = THREE.MathUtils.clamp;
const stage = $('stage'), US = 0xff5a3c, THEM = 0xffd23f;
const cfg = { level: 1, mins: 3, mute: 0, help: 0 };
try { Object.assign(cfg, JSON.parse(localStorage.getItem('cage5') || '{}')); } catch {}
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
const crowd = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.27, .5, 2, 6), new THREE.MeshLambertMaterial(), 420), seats = [];
{ const cs = [US, THEM, 0xfff7ea, 0x7d63c9, 0x3ab0a2, 0xe0568a].map(c => new THREE.Color(c));
  for (let i = 0; i < 420; i++) { const r = i % 6; seats.push([(Math.floor(i / 6) - 34.5) * .92 + Math.random() * .3, 1.25 + r * .75, -HW - 2.4 - r * 1.3, Math.random() * 6]); crowd.setColorAt(i, cs[Math.floor(Math.random() ** 1.4 * 6)]); }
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
  scene.add(root); return { root, tilt, legs, arms, ph: i, fall: 0 };
}
const men = Array.from({ length: 10 }, (_, i) => makePlayer(i));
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
  const w = innerWidth, h = innerHeight; turned = h > w; W = turned ? h : w; H = turned ? w : h;
  stage.style.width = W + 'px'; stage.style.height = H + 'px'; stage.classList.toggle('turn', turned);
  stage.style.transform = turned ? `translate(${w}px,0) rotate(90deg)` : ''; 
  ren.setPixelRatio(Math.min(devicePixelRatio || 1, quality)); ren.setSize(W, H); cam.aspect = W / H; cam.updateProjectionMatrix(); rects = null; restStick();
}
const pt = e => turned ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY];
let quality = 2, rects = null;

// ---------- input ----------
const keys = {}, held = { bS: null, bP: null, bR: null }; let stick = null;
const restStick = () => { for (const i of ['base', 'knob']) { $(i).style.left = 104 + 'px'; $(i).style.top = H - 96 + 'px'; } };
const zones = () => rects ||= ['bS', 'bP', 'bR'].map(i => { const e = $(i); return [i, e.offsetLeft + e.offsetWidth / 2, e.offsetTop + e.offsetHeight / 2, e.offsetWidth / 2]; });
const press = (i, id) => { held[i] = id; $(i).classList.toggle('on', id !== null); };
stage.addEventListener('pointerdown', e => {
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
addEventListener('keydown', e => { keys[e.code] = 1; if (state === 'play' && /Arrow|Space/.test(e.code)) e.preventDefault(); if (e.code === 'KeyP' && !e.repeat) state === 'play' ? pause() : state === 'pause' && resume(); });
addEventListener('keyup', e => { keys[e.code] = 0; });
function input() {
  let x = (keys.ArrowRight || keys.KeyD || 0) - (keys.ArrowLeft || keys.KeyA || 0), z = (keys.ArrowDown || keys.KeyS || 0) - (keys.ArrowUp || keys.KeyW || 0); const m = hyp(x, z); if (m > 1) { x /= m; z /= m; }
  if (stick) { const d = hyp(stick.x, stick.y); if (d > .15) { const k = Math.min(1, (d - .15) / .55) / d; x = stick.x * k; z = stick.y * k; } }
  return { x, z, sprint: held.bR !== null || !!(keys.ShiftLeft || keys.ShiftRight), pass: held.bP !== null || !!keys.KeyJ, shoot: held.bS !== null || !!keys.KeyK };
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
const show = id => { for (const i of ['menu', 'paused', 'over', 'help']) $(i).classList.toggle('hide', i !== id); $('hud').classList.toggle('hide', state === 'menu' || state === 'over'); };
const say = (a, b = '', t = 1.6, small = 0) => { const m = $('msg'); m.classList.toggle('sm', !!small); m.textContent = a; if (b) { const s = document.createElement('small'); s.textContent = b; m.append(s); } m.classList.add('on'); msgT = t; };
let lock; const wake = async on => { try { if (on) lock = await navigator.wakeLock?.request('screen'); else lock?.release(); } catch {} };
function start() {
  audio(); if (!cfg.help) { cfg.help = 1; save(); after = start; return show('help'); }
  if (matchMedia('(pointer:coarse)').matches && !document.fullscreenElement) document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  M = new Match({ level: cfg.level, length: cfg.mins * 60, seed: Date.now() }); clearInput(); state = 'play'; acc = 0; tp.length = 0; show(''); rects = null; hud(true); say('Kick off', 'You attack to the right', 1.3); wake(1);
}
let after = null;
function pause() { if (state !== 'play') return; state = 'pause'; clearInput(); show('paused'); wake(0); }
function resume() { audio(); state = 'play'; show(''); wake(1); }
function menu() { state = 'menu'; M = new Match({ human: false, length: 1e9, seed: Date.now() }); tp.length = 0; $('msg').classList.remove('on'); show('menu'); wake(0); }
function over() {
  state = 'over'; const [a, b] = M.score, [p, q] = M.stats, all = p.poss + q.poss || 1; $('res').textContent = `${a > b ? 'You win' : a < b ? 'You lose' : 'Draw'} ${a}-${b}`;
  const rows = [['', 'Kites', 'Owls'], ['Shots', p.shots, q.shots], ['On target', p.onTarget, q.onTarget], ['Possession', Math.round(p.poss / all * 100) + '%', Math.round(q.poss / all * 100) + '%'], ['Passes completed', ...[p, q].map(s => Math.round(s.passOk / (s.passes || 1) * 100) + '%')], ['Tackles won', p.tackles, q.tackles]];
  $('stats').replaceChildren(...rows.map(r => { const t = document.createElement('tr'); r.forEach(c => t.insertCell().textContent = c); return t; })); show('over'); wake(0); clearInput();
}
$('play').onclick = $('again').onclick = start; $('pause').onclick = pause; $('resume').onclick = resume; $('quit').onclick = $('back').onclick = menu;
$('how').onclick = () => { after = null; show('help'); }; $('helpok').onclick = () => { cfg.help = 1; save(); const f = after; after = null; f ? f() : show('menu'); };
document.querySelectorAll('.row[data-k]').forEach(r => { const k = r.dataset.k, sync = () => r.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === +cfg[k])); r.onclick = e => { const b = e.target.closest('button'); if (!b) return; cfg[k] = +b.dataset.v; save(); sync(); audio(); }; sync(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); ac?.suspend?.(); } else if (state !== 'pause') ac?.resume?.(); });

function events() {
  for (const e of M.ev) {
    if (state === 'menu') continue; const mine = e.p && e.p === M.ctrl;
    if (e.type === 'kick') { tone(170, 60, .09, .5); hiss(1500, .04, .2); }
    else if (e.type === 'shot') { tone(150, 42, .16, .9); hiss(2400, .07, .45); swell(.45); if (mine) try { navigator.vibrate?.(22); } catch {} }
    else if (e.type === 'wall') { if (e.v > 3) hiss(500, .16, Math.min(.6, e.v * .03)); }
    else if (e.type === 'post') { tone(980, 900, .5, .35, 'triangle'); swell(.8); if (M.phase === 'play') say('Woodwork!', '', .9, 1); }
    else if (e.type === 'slide') hiss(1100, .22, .16);
    else if (e.type === 'tackle') hiss(700, .09, .5);
    else if (e.type === 'save') { hiss(500, .12, .5); swell(.7); if (M.phase === 'play' && M.shot) say(e.p.team ? 'Saved' : 'Great save', '', .8, 1); }
    else if (e.type === 'whistle') whistle(1);
    else if (e.type === 'goal') { whistle(2); swell(1.6); shake = .5; const own = e.p.team !== e.team; say(e.team ? 'Owls score' : 'Goal!', own ? 'Own goal' : `${M.score[0]}-${M.score[1]}`, 2.8); try { navigator.vibrate?.(e.team ? 60 : [60, 50, 140]); } catch {} }
    else if (e.type === 'end') { whistle(3); setTimeout(() => state === 'play' && M.phase === 'over' && over(), 1500); say('Full time', '', 1.6); }
  }
  M.ev.length = 0;
}

// ---------- drawing ----------
const look = new THREE.Vector3(), want = new THREE.Vector3(), at = new THREE.Vector3(0, 0, 0), rg = $('radar').getContext('2d'); let hudKey = '', btnKey = '';
function hud(force) {
  const left = Math.max(0, Math.ceil(M.length - M.time)), k = M.score + '|' + left; if (k !== hudKey || force) { hudKey = k; $('sc').textContent = M.score.join(' - '); $('clock').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); }
  const att = M.owner ? M.owner.team === 0 : M.last === 0; if (att !== btnKey) { btnKey = att; $('bP').textContent = att ? 'Pass' : 'Switch'; $('bS').textContent = att ? 'Shoot' : 'Tackle'; }
  rg.clearRect(0, 0, 264, 168); rg.fillStyle = 'rgba(27,20,48,.6)'; rg.fillRect(0, 0, 264, 168); rg.strokeStyle = 'rgba(255,247,234,.5)'; rg.lineWidth = 2; rg.strokeRect(1, 1, 262, 166); rg.beginPath(); rg.moveTo(132, 0); rg.lineTo(132, 168); rg.stroke();
  const X = x => 132 + x / HL * 124, Y = z => 84 + z / HW * 76, dot = (x, z, r, c) => { rg.fillStyle = c; rg.beginPath(); rg.arc(X(x), Y(z), r, 0, 7); rg.fill(); };
  for (const p of M.P) { if (p === M.ctrl) dot(p.x, p.z, 10, '#fff'); dot(p.x, p.z, 7, p.team ? '#ffd23f' : '#ff5a3c'); } dot(M.b.x, M.b.z, 5, '#fff');
}
function draw(dt, a) {
  const L = (p, q) => p + (q - p) * a, b = M.b;
  M.P.forEach((p, i) => {
    const m = men[i], x = L(p.px, p.x), z = L(p.pz, p.z), v = hyp(p.vx, p.vz); m.root.position.set(x, 0, z); m.root.rotation.y = -p.face;
    m.ph += v * dt * 2.15; let sw = Math.sin(m.ph) * Math.min(1, v / 5) * .95, lean = -Math.min(.22, v * .028), roll = 0, y = Math.abs(Math.cos(m.ph)) * Math.min(1, v / 6) * .06, l0 = sw, l1 = -sw, a0 = -sw * .8, a1 = sw * .8;
    if (p.kick > 0) { l1 = 1.25 - Math.abs(p.kick - .16) * 6; a0 = .7; }
    if (p.slide > 0) { lean = 1.12; y = -.12; l0 = .35; l1 = .1; a0 = a1 = -1; }
    else if (p.down > .02 && p.dive <= 0) { lean = Math.min(1.1, p.down * 3.4) * (p.role ? 1 : 0); y = -.12 * lean; }
    if (p.role === 0) { a0 = a1 = M.owner === p ? 1.3 : .5; if (p.dive > 0 || p.down > 0) { const f = p.dive > 0 ? Math.min(1, (.55 - p.dive) * 7) : Math.min(1, p.down * 4); roll = f * 1.35 * Math.sign(p.dvz || 1) * p.dir; y = f * (p.dive > 0 ? .35 : .05); a0 = a1 = 2.9; } }
    if (M.phase === 'goal' && p.team === M.scorer.team) { a0 = a1 = 2.8; y += Math.abs(Math.sin(tm * 8 + i)) * .25; }
    const k = Math.min(1, dt * 22), T = m.tilt; T.rotation.z += (lean - T.rotation.z) * k; T.rotation.x += (roll - T.rotation.x) * k; T.position.y += (y - T.position.y) * k;
    m.legs[0].rotation.z = l0; m.legs[1].rotation.z = l1; m.arms[0].rotation.z = a0; m.arms[1].rotation.z = a1;
  });
  const bx = L(b.px, b.x), by = L(b.py, b.y), bz = L(b.pz, b.z); const d = hyp(bx - ball.position.x, bz - ball.position.z);
  if (d > 1e-4 && d < 3) { const ax = new THREE.Vector3(bz - ball.position.z, 0, -(bx - ball.position.x)).normalize(); ball.rotateOnWorldAxis(ax, d / R * .7); }
  ball.position.set(bx, by + R * .7, bz);
  if (hyp(b.vx, b.vz) > 14 && !M.owner) tp.unshift([bx, by, bz]); else tp.pop(); tp.length = Math.min(tp.length, TR); trail.forEach((t, i) => { t.visible = !!tp[i]; if (tp[i]) { t.position.set(...tp[i]); t.scale.setScalar(1 - i / TR); } });
  const c = state === 'menu' ? null : M.ctrl; ring.visible = arrow.visible = !!c; bars.forEach(s => s.visible = !!c && M.phase !== 'goal');
  const o = M.owner; opp.visible = !!o && o.team === 1 && state !== 'menu'; if (opp.visible) opp.position.set(L(o.px, o.x), .03, L(o.pz, o.z));
  let nm = null; const inp = c ? input() : null;
  if (c) {
    const x = L(c.px, c.x), z = L(c.pz, c.z); ring.position.set(x, .035, z); arrow.position.set(x, .035, z); arrow.rotation.z = -c.face;
    const ch = M.charge, f = ch || c.stam, w = ch ? 1.3 : .9; bars[0].position.set(x, 2.25, z); bars[0].scale.set(w + .08, .2, 1); bars[1].position.set(x, 2.25, z); bars[1].center.set(.5 / Math.max(f, .02), .5); bars[1].scale.set(w * Math.max(f, .02), .12, 1); bars[1].material.color.set(ch > .92 ? 0xff2e2e : ch ? 0xff9b3c : c.stam < .25 ? 0xff7a6a : 0x8ff0c0);
    if (M.owner === c) { const m = hyp(inp.x, inp.z); nm = m > .25 ? M.pickMate(c, inp.x / m, inp.z / m) : M.pickMate(c, Math.cos(c.face), Math.sin(c.face)); }
  }
  next.visible = !!nm; if (nm) next.position.set(L(nm.px, nm.x), .03, L(nm.pz, nm.z));
  // TV camera
  const s = Math.min(1, dt * 3.2), lead = M.phase === 'play' ? clamp(b.vx * .22, -3, 3) : 0; want.set(clamp(bx + lead, -15.5, 15.5), 0, clamp(bz * .55, -6, 6)); at.lerp(want, s);
  shake = Math.max(0, shake - dt); const q = shake * .5; cam.position.set(at.x * .93 + (Math.random() - .5) * q, 15.5 + (Math.random() - .5) * q, at.z * .72 + 25); look.set(at.x, 0, at.z + .6); cam.lookAt(look);
  if (hype > .02) cheer(tm); hype = Math.max(0, hype - dt * .5); if (crowdGain) crowdGain.gain.setTargetAtTime(state === 'play' ? .035 + hype * .16 : .012, ac.currentTime, .12);
  ren.render(scene, cam);
}
let slow = 0, n = 0;
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - prev) / 1000, dt = Math.min(.05, raw || .016); prev = t; if (window.__c5.stop) return;
  if (state !== 'pause') { tm += dt; acc += dt; const i = state === 'play' ? input() : undefined; while (acc >= 1 / 60) { acc -= 1 / 60; M.step(1 / 60, i); events(); } }
  if (msgT > 0 && state !== 'pause' && (msgT -= dt) <= 0) $('msg').classList.remove('on');
  if (state === 'play' && raw < .2) { slow += raw; if (++n === 90) { if (slow / n > 1 / 45 && quality > 1) { quality = Math.max(1, quality - .35); resize(); } slow = n = 0; } }   // drop resolution if the phone struggles
  if (state !== 'menu') hud(); draw(dt, acc * 60);
}
addEventListener('resize', resize); window.__c5 = { get M() { return M; }, draw, hud, events, start, over, input, set state(s) { state = s; }, get state() { return state; } };
resize(); $('load').remove(); requestAnimationFrame(frame);
