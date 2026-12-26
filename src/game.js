import * as THREE from 'three';
import { Match, STYLES, SPOT, HL, HW, GW, GH, R, NET, PITCH, setPitch } from './sim.js';

import { SHIRTS, SHORTS, SIDE, DEFAULT, RIVALS, kits, inkOn, cleanTeam, star, COST } from './teams.js';
import * as Cup from './cup.js';
import { buildArena, makeBall } from './arena.js';
import { Body } from './body.js';
import * as Car from './career.js';
import * as Mk from './market.js'; import * as Tac from './tactics.js'; import { reveal } from './splash.js';
import { text as goalText, count as countGoals, pick as pickGoals } from './objectives.js';
import { KINDS, makeTrophy, makeConfetti } from './trophies.js';
import { clean, pack, unpack, summary } from './save.js';
import { pad, focusMove, recorder } from './extras.js'; import { makeSound } from './sound.js';
import { newMotion, animate } from './pose.js';

const $ = i => document.getElementById(i), hyp = Math.hypot, clamp = THREE.MathUtils.clamp;
const stage = $('stage'), US = 0xff5a3c, THEM = 0xffd23f;
let stored = null; try { stored = JSON.parse(localStorage.getItem('cage5') || 'null'); } catch {}
const cfg = clean(stored); if (cfg.car) Mk.upgrade(cfg.car, cfg.team);
const fairGoals = () => { const c = cfg.car; if (c && !cfg.sets && c.obj.some(o => o.id === 'dead' && !o.done)) c.obj = c.obj.every(o => !o.v) ? pickGoals(c, Math.random, false) : c.obj.filter(o => o.id !== 'dead' || o.done); };      // no free kick objective with set pieces off
const save = () => { try { localStorage.setItem('cage5', JSON.stringify(cfg)); } catch {} };

// ---------- scene ----------
const ren = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' });
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 2, .3, 260); let hype = 0;
const tints = [US, THEM, 0xf2efe6, 0x4a5a8c, 0x2f6f6a, 0x8c3f55].map(c => new THREE.Color(c)), share = { time: { value: 0 }, hype: { value: 0 }, noMirror: [] }, arenas = {}; let arena, side = 0;
const bodies = Array.from({ length: SIDE * 2 }, (_, i) => { const b = new Body(i); scene.add(b.root); return b; }), men = bodies.map((_, i) => Object.assign(newMotion(i), { id: i }));
let rival = RIVALS[4], worn = kits(cfg.team, rival);
const squad = t => t ? rival : cfg.team, nameOf = p => p.team ? M.rivals?.[p.role] ?? rival.names[p.role] : M.crew?.[M.on[p.role]]?.n ?? cfg.team.names[p.role], SHIRTNO = [1, 4, 7, 11, 9, 5, 8, 12, 14, 17, 19, 21], tacOf = n => n === SIDE ? cfg.tac7 : cfg.tac;
const ball = makeBall(); scene.add(ball);
function setSide(n) {                                  // 7 for career and cups, 5 for a quick friendly: pitch, stadium and number of players
  setPitch(n); if (n === side) return; side = n; if (arena) arena.root.visible = false; const wet = arena?.wet; arena = arenas[n] ||= buildArena(ren, scene, tints, share); arena.root.visible = true; arena.ball = ball; arena.wet = !!wet; if (W) resize(); lastMode = '';
  bodies.forEach((b, i) => { b.root.visible = i < n * 2; });
}
function dress(r = rival, away = false) {                            // put both teams in their kits, everywhere they show
  rival = r; worn = kits(cfg.team, r); const css = document.documentElement.style;
  bodies.forEach((b, i) => { if (i >= side * 2) return; const k = i % side; b.setLook(i < side ? cfg.team.looks[i] : r.looks?.[k] ?? Mk.faceOf(r.names[k])); b.paint(worn[i < side ? 0 : 1], SHIRTNO[k], k === 0); });
  worn.forEach((w, i) => { css.setProperty('--k' + i, w.shirt); css.setProperty('--i' + i, inkOn(w.shirt)); tints[away ? 1 - i : i].set(w.shirt); });
  opp.material.color.set(worn[1].shirt); arena.fans(); arena.text(cfg.team.name, r.name, worn[0].shirt, worn[1].shirt, inkOn(worn[0].shirt), inkOn(worn[1].shirt));
  $('nA').textContent = cfg.team.name; $('nB').textContent = r.name;
}
const flat = (g, c, o = 1) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 1; scene.add(m); share.noMirror.push(m); return m; };
const ring = flat(new THREE.RingGeometry(.48, .62, 28), 0xffffff), next = flat(new THREE.RingGeometry(.5, .57, 28), 0xffffff, .55), opp = flat(new THREE.RingGeometry(.48, .56, 28), THEM, .8), drop = flat(new THREE.RingGeometry(.62, .82, 32), 0xffd23f, .9);
const tri = new THREE.Shape(); tri.moveTo(.75, -.2); tri.lineTo(1.08, 0); tri.lineTo(.75, .2); const arrow = flat(new THREE.ShapeGeometry(tri), 0xffffff);
const bars = [0x1b1430, 0xffffff].map((c, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: c, depthTest: false, toneMapped: false, fog: false })); s.renderOrder = 5 + i; scene.add(s); share.noMirror.push(s); return s; });
const TR = 14, trail = Array.from({ length: TR }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(R, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .32 * (1 - i / TR), depthWrite: false })); m.visible = false; scene.add(m); share.noMirror.push(m); return m; }), tp = [];

// ---------- layout: the stage always plays sideways, also when the phone is upright ----------
let W = 0, H = 0, turned = false;
function resize() {
  if (/INPUT/.test(document.activeElement?.tagName) && W) return;
  const w = innerWidth, h = innerHeight; turned = h > w; W = turned ? h : w; H = turned ? w : h;
  stage.style.width = W + 'px'; stage.style.height = H + 'px'; stage.classList.toggle('turn', turned);
  stage.style.transform = turned ? `translate(${w}px,0) rotate(90deg)` : ''; 
  const pr = Math.min(devicePixelRatio || 1, cfg.gfx ? quality : Math.min(quality, 1.25)); ren.setPixelRatio(pr); ren.setSize(W, H); arena.wet = !!cfg.gfx && mirrorOk; arena.size(W * pr, H * pr); cam.aspect = W / H; cam.updateProjectionMatrix(); placePads(); restStick();
}
const pt = e => turned ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY];
let quality = 2, mirrorOk = true, rects = null;

// ---------- input ----------
const buzz = p => { if (cfg.vib) try { navigator.vibrate?.(p); } catch {} };
const keys = {}, held = { bS: null, bP: null, bR: null, bK: null, bT: null, bC: null }; let stick = null;
let laying = false, drag = null, slideAt = null, slid = false, usePad = false;
const restStick = () => { for (const i of ['base', 'knob']) { $(i).style.left = (cfg.hand ? W - 104 : 104) + 'px'; $(i).style.top = H - 96 + 'px'; } };
// button places: distance from the right and bottom edge, size, letter size. The user can move, resize and mirror them.
const PADS = { bS: [50, 106, 88, 21], bP: [140, 46, 80, 20], bR: [138, 136, 68, 17], bK: [50, 191, 62, 17], bT: [221, 48, 66, 15], bC: [212, 124, 64, 16] };      // bT and bC only show with the ball
function placePads() {
  const k = [.84, 1, 1.2][cfg.size], right = $('safe').offsetLeft, bottom = $('safe').offsetTop;
  for (const id in PADS) { const [x, y, d, f] = PADS[id], own = cfg.pads[id], s = d * k, cx = own ? own[0] * W : cfg.hand ? W - right + x * k : right - x * k, cy = own ? own[1] * H : bottom - y * k, e = $(id).style; e.width = e.height = s + 'px'; e.fontSize = f * k + 'px'; e.right = e.bottom = 'auto'; e.left = clamp(cx, s / 2 + 4, W - s / 2 - 4) - s / 2 + 'px'; e.top = clamp(cy, s / 2 + 4, H - s / 2 - 4) - s / 2 + 'px'; } rects = null;
}
const zones = () => rects ||= Object.keys(PADS).filter(i => $(i).offsetWidth).map(i => { const e = $(i); return [i, e.offsetLeft + e.offsetWidth / 2, e.offsetTop + e.offsetHeight / 2, e.offsetWidth / 2]; });
const press = (i, id) => { held[i] = id; $(i).classList.toggle('on', id !== null); };
stage.addEventListener('click', () => { if (cer) endCeremony(); });      // on click, not on touch: otherwise the same tap also presses the menu button that appears there
stage.addEventListener('pointerdown', e => {
  if (e.target.closest('button,input,video')) return; if (cer) return; if (walk) { walk.t = 99; return; } if (rp) { rp.skip = true; return; }
  if (laying) { const [x, y] = pt(e); for (const [i, cx, cy, q] of zones()) if (hyp(x - cx, y - cy) < q + 6) { drag = { id: e.pointerId, b: i, dx: cx - x, dy: cy - y }; press(i, e.pointerId); return; } return; }
  if (state !== 'play' || e.target.closest('button')) return; e.preventDefault(); const [x, y] = pt(e);
  if (e.pointerType === 'mouse' && e.button) return;
  let b = null, bd = 1e9; for (const [i, cx, cy, r] of zones()) { const d = hyp(x - cx, y - cy) - r; if (d < bd) { bd = d; b = i; } }
  if (bd > 2 && (cfg.hand ? x > W * .52 : x < W * .48)) { stick = { id: e.pointerId, ox: x, oy: y, x: 0, y: 0 }; $('base').style.left = $('knob').style.left = x + 'px'; $('base').style.top = $('knob').style.top = y + 'px'; return; }
  if (bd < 34) { press(b, e.pointerId); if (b === 'bS') { slideAt = [x, y]; slid = false; } buzz(8); }
});
addEventListener('pointermove', e => {
  if (drag && e.pointerId === drag.id) { const [x, y] = pt(e); cfg.pads[drag.b] = [clamp((x + drag.dx) / W, 0, 1), clamp((y + drag.dy) / H, .17, 1)]; placePads(); return; }
  if (held.bS === e.pointerId && slideAt) { const [x, y] = pt(e); if (hyp(x - slideAt[0], y - slideAt[1]) > [20, 30, 48, 1e9][cfg.curl]) slid = true; }
  if (!stick || e.pointerId !== stick.id) return; const [x, y] = pt(e); let dx = x - stick.ox, dy = y - stick.oy; const d = hyp(dx, dy), m = 48;
  if (d > m * 1.35) { const k = (d - m * 1.35) / d; stick.ox += dx * k; stick.oy += dy * k; dx = x - stick.ox; dy = y - stick.oy; }
  const q = Math.min(1, m / (hyp(dx, dy) || 1)); stick.x = dx * q / m; stick.y = dy * q / m;
  $('base').style.left = stick.ox + 'px'; $('base').style.top = stick.oy + 'px'; $('knob').style.left = stick.ox + dx * q + 'px'; $('knob').style.top = stick.oy + dy * q + 'px';
});
const lift = e => { if (drag && e.pointerId === drag.id) { drag = null; save(); } if (stick && e.pointerId === stick.id) { stick = null; restStick(); } for (const i in held) if (held[i] === e.pointerId) press(i, null); };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
const clearInput = () => { stick = null; restStick(); for (const i in held) press(i, null); for (const k in keys) keys[k] = 0; };
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (rp && !e.repeat) rp.skip = true; if (cer && !e.repeat) endCeremony(); if (walk) walk.t = 99; if (state !== 'play' && /^Arrow/.test(e.code)) { e.preventDefault(); focusMove(e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0, e.code === 'ArrowDown' ? 1 : e.code === 'ArrowUp' ? -1 : 0, turned); } keys[e.code] = 1; if (state === 'play' && /Arrow|Space/.test(e.code)) e.preventDefault(); if (e.code === 'KeyP' && !e.repeat) state === 'play' ? pause() : state === 'pause' && resume(); });
addEventListener('keyup', e => { keys[e.code] = 0; });
function input() {
  let x = (keys.ArrowRight || keys.KeyD || 0) - (keys.ArrowLeft || keys.KeyA || 0), z = (keys.ArrowDown || keys.KeyS || 0) - (keys.ArrowUp || keys.KeyW || 0); const m = hyp(x, z); if (m > 1) { x /= m; z /= m; }
  if (stick) { const d = hyp(stick.x, stick.y); if (d > .15) { const k = Math.min(1, (d - .15) / .55) / d; x = stick.x * k; z = stick.y * k; } }
  const r = { x, z, sprint: held.bR !== null || !!(keys.ShiftLeft || keys.ShiftRight), pass: held.bP !== null || !!keys.KeyJ, shoot: held.bS !== null || !!keys.KeyK, skill: held.bK !== null || !!keys.KeyL, through: held.bT !== null || !!keys.KeyU, cross: held.bC !== null || !!keys.KeyH, curl: (held.bS !== null && slid) || !!keys.KeyI }, gp = pad(); if (gp) { for (const k of ['sprint', 'pass', 'shoot', 'skill', 'curl', 'through', 'cross']) r[k] ||= gp[k]; if (hyp(gp.x, gp.z) > .05) { r.x = gp.x; r.z = gp.z; } }
  const fk = M.phase === 'set' && M.set.kind === 'fk' && M.set.team === 0; if (M.half === 2 && !M.pen && !fk) { r.x = -r.x; r.z = -r.z; }      // after the change of ends: see turnOf
  if (fk) { r.z = r.x * M.P[0].dir; r.x = .6; if (Math.abs(r.z) < .2) r.z = 0; }      // behind the ball, left and right mean across the goal
  return r;
}

// ---------- sound ----------
const snd = makeSound(cfg), audio = () => snd.wake(), ding = () => snd.fx('ok', .8), side0 = () => M ? clamp(M.b.x * turnOf(false) / HL, -1, 1) * .5 : 0, hit = (n, v = 1, o = {}) => snd.fx(n, v, { pan: side0(), ...o });      // side0: the ball is heard where it is seen
document.addEventListener('pointerdown', audio, { passive: true }); document.addEventListener('keydown', audio);      // browsers allow sound only after the first touch
document.addEventListener('click', e => { if (e.target.closest('button') && state !== 'play') snd.fx('tap'); });
const fromFar = () => shotAt && M.time - shotAt.t < 1.6 && !shotAt.done, react = n => { if (shotAt) shotAt.done = true; snd.crowd(n); }; let shotAt = null, ranOn = 0;      // the crowd reacts once to every shot
const swell = v => { hype = Math.max(hype, v); };

// ---------- flow ----------
let state = 'menu', M, acc = 0, prev = 0, tm = 0, msgT = 0, shake = 0;
const VIEW = 14, CLIP = 200; let buf = [], clips = [], rp = null, celebrate = 0;
let tie = null, posing = false, walk = null, sky = 'clear', tasks = null, rooming = false, cer = null, glory = null;      // cer: the running ceremony, glory: a trophy just won. tie: the competition this match belongs to, 'cup' or 'season'
const show = id => { posing = id === 'team'; rooming = id === 'room'; laying = id === 'layout'; stage.classList.toggle('lay', laying); if (laying) { for (const i in PADS) $(i).classList.remove('hide'); $('touch').classList.remove('hide', 'pen', 'set'); $('bS').textContent = 'Shoot'; $('bP').textContent = 'Pass'; $('bK').textContent = 'Skill'; rects = null; btnKey = ''; } for (const i of ['menu', 'paused', 'over', 'help', 'cup', 'team', 'settings', 'season', 'squad', 'records', 'video', 'layout', 'backup', 'market', 'room', 'man', 'lineup', 'half']) $(i).classList.toggle('hide', i !== id); $('hud').classList.toggle('hide', !laying && (state === 'menu' || state === 'over')); };
const say = (a, b = '', t = 1.6, small = 0) => { const m = $('msg'); m.classList.toggle('sm', !!small); m.textContent = a; if (b) { const s = document.createElement('small'); s.textContent = b; m.append(s); } m.classList.add('on'); msgT = t; };
let lock; const wake = async on => { try { if (on) lock = await navigator.wakeLock?.request('screen'); else lock?.release(); } catch {} };
function start(kind) {
  audio(); if (cfg.help !== 4) { cfg.help = 4; save(); after = () => start(kind); return show('help'); }
  if (matchMedia('(pointer:coarse)').matches && !document.fullscreenElement) document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  const so = kind === 'shootout', prac = kind === 'practice', c = kind === 'cup' && cfg.cup && !Cup.over(cfg.cup) ? cfg.cup : null, lg = kind === 'season' && cfg.car && !Car.done(cfg.car) ? cfg.car : null, nx = lg && Car.next(lg); tie = c ? 'cup' : lg ? 'season' : null;
  const any = Math.random(); sky = ['', 'clear', 'day', 'rain', 'snow'][cfg.weather] || (prac ? 'day' : any < .45 ? 'clear' : any < .75 ? 'day' : any < .92 ? 'rain' : 'snow'); snd.rain(sky === 'rain');
  const n = c || lg ? SIDE : 5; setSide(n); const kitCheck = () => { if (sky === 'snow' && !cfg.weather && worn.some(w => w.shirt === '#ffffff')) { sky = 'clear'; arena.weather(sky); } };      // no white shirts on snow
  if (c) dress(team(Cup.opponent(c))); else if (lg) dress(team(nx.opp), !nx.home); else { const o = [1, 2, 3, 4, 5, 6, 7].map(team).filter(t => t.name !== rival.name); dress(o[Math.floor(Math.random() * o.length)]); }
  kitCheck(); M = new Match({ size: n, level: c ? Cup.strength(c) : lg ? Car.strength(lg) : prac ? 0 : cfg.level, rival: rival.style, length: prac ? 1e9 : cfg.half * 120, seed: Date.now(), style: cfg.style, pens: !!c || !lg && !!cfg.pens, shootout: so, practice: prac, weather: sky, setPieces: !!cfg.sets, tactics: [tacOf(n), n === SIDE ? rival.tac7 : rival.tac], tap: [.34, .5, .75][cfg.tap], skills: [Mk.matchSkills(cfg.car, cfg.team), lg ? Car.rivalSkills(lg, nx.opp) : rival.skills] }); const st = star({ ...rival, skills: M.P.slice(n).map(p => p.a.map(v => v * 5 + 5)) });
  tasks = prac ? { 'One-two': 0, 'Skill move': 0, 'Through ball': 0, 'Cross': 0, 'Header or volley': 0, 'Curled shot': 0, 'Goal': 0 } : null; showTasks(); M.tally = []; M.rivals = [...rival.names]; M.f = { heads: 0, volleys: 0, curls: 0, sets: 0, tricks: 0, subGoals: 0 }; M.at = 0; M.on = Array.from({ length: n }, (_, i) => i); arena.weather(sky);
  M.crew = [...cfg.team.names.slice(0, so || prac ? n : SIDE).map((n, i) => cfg.car ? Mk.starter(cfg.car, cfg.team, i) : { n, s: cfg.team.skills[i], look: cfg.team.looks[i], gk: i === 0 }), ...(cfg.car && !so && !prac ? cfg.car.bench : [])].map((p, i) => ({ i, n: p.n, s: p.s, look: p.look, gk: p.gk, p, share: 0, goals: 0, fit: 1, slot: i })); $('subgo').classList.toggle('hide', M.crew.length <= M.n);
  clearInput(); state = 'play'; acc = 0; tp.length = 0; buf = []; clips = []; rp = null; lastMode = ''; hudKey = ''; show(''); rects = null; hud(true); wake(1);
  $('quit').textContent = tie ? 'Leave (replay this match later)' : prac ? 'End practice' : 'Quit match';
  so ? say('Shootout', `v ${rival.name}, five kicks each`, 1.6) : say(c ? Cup.ROUNDS[c.round] : lg ? `Match ${lg.rd + 1}` : prac ? 'Practice' : 'Kick off', prac ? 'Try the moves on the list' : lg || c ? st ? `Watch ${st.name}, strong in ${st.what}` : `${cfg.team.name} v ${rival.name}` : `${cfg.team.name} v ${rival.name}. You attack to the right`, 2.2);
  if (c && c.round === 2 || lg && lg.rd === Car.ROUNDS - 1) { walk = { t: 0 }; $('hud').classList.add('hide'); $('walk').classList.remove('hide'); $('walk').textContent = `${c ? 'Cup final' : 'Last match of the season'}: ${cfg.team.name} v ${rival.name}`; }
}
let after = null;
function pause() { if (state !== 'play' || rp || walk) return; $('tacgo3').classList.toggle('hide', M.phase === 'pen' || M.phase === 'over'); state = 'pause'; clearInput(); $('pA').textContent = cfg.team.name; $('pB').textContent = tasks ? 'Practice' : rival.name; $('psc').textContent = M.so ? M.so.kicks.map(k => k.filter(Boolean).length).join(' - ') : M.score.join(' - '); $('pclock').textContent = $('clock').textContent; $('pstats').classList.toggle('hide', !!tasks || !!M.so); fillStats($('pstats')); show('paused'); wake(0); }
// ---------- substitutions: as many as you like, players may come back on ----------
let subNote = '';
const clock = () => { const d = M.time - M.at; M.at = M.time; if (d > 0) { M.on.forEach((w, k) => { M.crew[w].share += d / M.length; M.crew[w].slot = k; }); M.crew.forEach((q, w) => { if (!M.on.includes(w)) q.fit = Math.min(1, q.fit + d / M.length * .5); }); } M.on.forEach((w, k) => { M.crew[w].fit = M.P[k].fit; }); };
const wear = k => { const w = M.crew[M.on[k]]; bodies[k].setLook(w.look); bodies[k].paint(worn[0], SHIRTNO[w.i], k === 0); };
function change(a, b) {                                // a and b are crew numbers
  const x = M.on.indexOf(a), y = M.on.indexOf(b); if (x < 0 && y < 0) return; const put = (k, w) => { M.on[k] = w; M.sub(k, Mk.inPlace(M.crew[w], k), M.crew[w].fit); wear(k); };
  if (x >= 0 && y >= 0) { put(x, b); put(y, a); subNote = 'Places changed'; } else { const k = x >= 0 ? x : y, on = x >= 0 ? b : a, off = x >= 0 ? a : b; put(k, on); subNote = `${M.crew[on].n} on, ${M.crew[off].n} off`; }
}
const progBar = (xp, add = 0) => { const b = el('span', 'xp'), i = el('i'), j = el('em'); i.style.width = xp + '%'; j.style.left = xp + '%'; j.style.width = Math.min(add, 100 - xp) + '%'; b.append(i, j); return b; };
$('subgo').onclick = () => { if (state !== 'play' || M.phase === 'pen' || M.phase === 'goal' || M.phase === 'over') return; pause(); if (state === 'pause') lineup('play'); };
function resume() { audio(); state = 'play'; show(''); wake(1); if (subNote) { say(subNote, '', 1.5, 1); subNote = ''; } }
function front() {                                     // what the tiles on the first screen say
  const c = cfg.car, k = cfg.cup && !Cup.over(cfg.cup) ? cfg.cup : null; $('cupt1').textContent = k ? 'Continue cup' : 'Cup'; $('cups1').textContent = k ? `${['Quarter-final', 'Semi-final', 'Final'][k.round]} next` : 'Eight teams, 7v7';
  if (!c) { $('seat1').textContent = 'Career'; $('seas1').textContent = 'Lead your team through three leagues'; return; } const pos = Car.ranking(c).findIndex(r => r.i === 0) + 1, th = ['', '1st', '2nd', '3rd'][pos] || pos + 'th';
  $('seat1').textContent = Car.done(c) ? `Season ${c.season} finished` : 'Career'; $('seas1').textContent = Car.done(c) ? `${th} in the ${Car.DIVS[c.div]}` : `Season ${c.season}, match ${c.rd + 1} of ${Car.ROUNDS}. ${c.rd ? `${th} in the ${Car.DIVS[c.div]}. ` : ''}Next: ${team(Car.next(c).opp).name}`;
}
function menu(to) { state = 'menu'; if (side !== SIDE) { setSide(SIDE); dress(); } tie = tasks = null; endWalk(); showTasks(); arena.weather('clear'); snd.rain(false); rp = null; buf = []; $('rep').classList.add('hide'); M = new Match({ human: false, length: 1e9, seed: Date.now(), size: SIDE }); tp.length = 0; $('msg').classList.remove('on'); front(); show(typeof to === 'string' ? to : 'menu'); wake(0); }
function fillStats(t) {
  const [p, q] = M.stats, all = p.poss + q.poss || 1;
  const rows = [['', cfg.team.name, rival.name], ['Shots', p.shots, q.shots], ['On target', p.onTarget, q.onTarget], ['Possession', Math.round(p.poss / all * 100) + '%', Math.round(q.poss / all * 100) + '%'], ['Passes completed', ...[p, q].map(s => Math.round(s.passOk / (s.passes || 1) * 100) + '%')], ['Corners', p.corners, q.corners], ['Tackles won', p.tackles, q.tackles], ['Fouls', p.fouls, q.fouls]];
  t.replaceChildren(...rows.map(r => { const l = el('tr'); r.forEach(c => l.insertCell().textContent = c); return l; }));
}
function over() {
  state = 'over'; clock(); glory = null; M.crew.forEach(q => { q.back = q.slot < 1 || q.slot < M.n && Tac.line(tacOf(M.n).at[q.slot - 1][0], M.n) === 0; }); const was = M.crew.map(q => q.p.xp || 0); const pk = M.so ? M.so.kicks.map(k => k.reduce((x, y) => x + y, 0)) : [0, 0], [a, b] = M.score.map((v, i) => v + pk[i]), [p, q] = M.stats, only = M.time < 1, all = p.poss + q.poss || 1; $('res').textContent = `${a > b ? 'You win' : a < b ? 'You lose' : 'Draw'} ${only ? pk.join('-') : M.score.join('-')}${M.so && !only ? ` (${pk.join('-')} on penalties)` : ''}`;
  $('goals').classList.toggle('hide', !clips.length); $('goals').textContent = clips.length === 1 ? 'Watch the goal' : 'Watch goals';
  $('stats').classList.toggle('hide', only); fillStats($('stats')); show('over'); wake(0); clearInput();
  $('again').textContent = tie ? 'Continue' : 'Play again';
  const add = o => { for (const r of M.tally) { const n = M.crew[r].n; o[n] = (o[n] || 0) + 1; } }, R = cfg.rec; $('gain').textContent = '';
  if (!only) { const [u, v] = M.score, win = a > b; R.p++; R[win ? 'w' : a < b ? 'l' : 'd']++; R.gf += u; R.ga += v; R.streak = win ? R.streak + 1 : 0; R.best = Math.max(R.best, R.streak); if (win && (!R.big || u - v > R.big[0] - R.big[1])) R.big = [u, v, rival.name]; for (const r of M.crew.keys()) if (M.tally.filter(x => x === r).length >= 3) R.hat++; add(R.scorers); }
  if (tie === 'cup') { const c = cfg.cup; add(c.goals); if (Cup.finish(c, M.so ? [...M.score, ...pk] : [...M.score]) && Cup.over(c)) { cfg.won[c.level]++; if (cfg.car) { cfg.car.points += 8; cfg.car.coins += 20; $('gain').textContent = 'Cup won: 8 training points, 20 coins'; } glory = { k: 'cup', x: c.level, team: cfg.team.name, season: cfg.car ? cfg.car.season : 0, date: today() }; }
    if (cfg.car) { const b = Mk.progress(cfg.car, cfg.team, M.crew, M.score[1] === 0); $('gain').textContent = [$('gain').textContent, ...b.map(better)].filter(Boolean).join('  ·  '); } $('again').dataset.next = 'cup'; }
  else if (tie === 'season') { const c = cfg.car, nxt = Car.next(c); add(c.goals); const n = Car.play(c, ...M.score); const young = M.crew.filter(q => q.share >= .5 && q.p.age < Mk.YOUNG).length, g = Mk.afterMatch(c, cfg.team, ...M.score, Math.random, M.crew), ob = countGoals(c, { ...M.f, us: M.score[0], them: M.score[1], home: nxt.home, opp: nxt.opp, sky, young }); $('gain').textContent = [`${n} training point${n === 1 ? '' : 's'}, ${g.coins} coin${g.coins === 1 ? '' : 's'}`, ...g.better.map(better), ...ob.won.map(o => `Objective done: ${goalText(o)}, ${o.coins} coins`), ...(ob.all ? ['All three objectives: 8 training points'] : [])].join('  ·  '); if (Car.done(c) && Car.ranking(c)[0].i === 0) glory = { k: 'league', x: c.div, team: cfg.team.name, season: c.season, date: today() }; $('again').dataset.next = 'season'; } else delete $('again').dataset.next;
  if (glory) { cfg.trophies.push(glory); cfg.trophies = cfg.trophies.slice(-500); $('again').textContent = 'Lift the trophy'; }
  const played = tie && cfg.car ? M.crew.filter(q => q.share > 0).sort((x, y) => (y.gain || 0) - (x.gain || 0)) : []; $('prog').classList.toggle('hide', !played.length);      // everyone's progress from this match
  $('prog').replaceChildren(el('span', 'rd', 'Progress'), ...played.map(q => { const d = el('div', 'pr'), up = was[q.i] + (q.gain || 0) >= 100; d.append(el('span', 'pn', q.n), el('small', '', `${Math.max(1, Math.round(q.share * M.length / 60))} min${q.goals ? `, ${q.goals} goal${q.goals > 1 ? 's' : ''}` : ''}`), up ? progBar(0, 100) : progBar(was[q.i], q.gain || 0), el('small', up ? 'up' : '', up ? 'Skill up' : `+${q.gain || 0}%`)); return d; })); tie = null; save();
}
const better = b => `${b.n} improved: ${WHAT[b.k]} ${b.v}`;

// ---------- trophies ----------
const cabinet = new THREE.Group(), stand = new THREE.Group(), confetti = makeConfetti(share.time); cabinet.visible = confetti.visible = false; scene.add(cabinet, stand, confetti); share.noMirror.push(confetti);
const clearOut = g => { g.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); g.clear(); }, away = i => { const p = M.P[i]; p.x = p.px = i; p.z = p.pz = -60; p.vx = p.vz = 0; };
function ceremony(t, next) { menu('none'); dress(); cer = { t: 0, next }; clearOut(stand); const m = makeTrophy(t.k, t.x); m.scale.setScalar(1.15); stand.add(m); $('walk').textContent = t.k === 'cup' ? `${cfg.team.name} win the cup!` : `${cfg.team.name} are champions of the ${Car.DIVS[t.x]}!`; $('walk').classList.remove('hide'); swell(1.6); lastMode = ''; }
function ceremonyStep(dt) {
  cer.t += dt; const t = cer.t, up = clamp((t - 1.5) / .8, 0, 1); cer.up = up; if (up > 0) swell(1.5); if (!cer.rose && up > 0) { cer.rose = 1; snd.fx('win'); snd.crowd('goal'); }
  M.P.forEach((p, i) => { if (p.team) return away(i); const k = [2, 1, 4, 5, 3, 0, 6][i]; p.x = p.px = (k - 3) * .9; p.z = p.pz = i === 4 ? .55 : 0; p.vx = p.vz = 0; p.face = Math.PI / 2 + (3 - k) * .1; p.kick = p.slide = p.down = p.dive = p.skill = p.trip = p.jump = 0; }); M.owner = null; Object.assign(M.b, { x: 0, px: 0, z: 40, pz: 40, y: R, py: R, vx: 0, vy: 0, vz: 0 });
  const e = up * up * (3 - 2 * up); stand.position.set(0, 1.1 + e * .86, .55 + .42 - e * .34); stand.rotation.y = t * .5; confetti.visible = up > .5; draw(dt, 1);
}
function endCeremony() { if (!cer || cer.t < 1.2) return; const n = cer.next; cer = null; clearOut(stand); confetti.visible = false; $('walk').classList.add('hide'); lastMode = ''; n(); }
function trophyRoom() {
  clearOut(cabinet); $('shelf').replaceChildren(...KINDS.map((k, i) => { const won = cfg.trophies.filter(t => t.k === k.k && t.x === k.x), last = won.at(-1), g = makeTrophy(k.k, k.x, !won.length), box = new THREE.Mesh(new THREE.BoxGeometry(.72, .8, .72), new THREE.MeshStandardMaterial({ color: 0x4a3680, roughness: .5 })); g.scale.setScalar(1.35); g.position.set((i - 2.5) * 1.5, .8, 0); box.position.set((i - 2.5) * 1.5, .4, 0); box.castShadow = box.receiveShadow = true; g.userData.spin = won.length; cabinet.add(g, box);
    const d = el('div', won.length ? '' : 'none'); d.append(el('b', '', k.name), el('span', '', won.length ? `Won ${won.length === 1 ? 'once' : won.length === 2 ? 'twice' : won.length + ' times'}` : 'Not won yet'), el('small', '', last ? [last.season ? `Season ${last.season}` : '', last.date ? nice(last.date) : ''].filter(Boolean).join(', ') : '')); return d; }));
  $('roomt').textContent = cfg.trophies.length ? `${cfg.trophies.length} ${cfg.trophies.length === 1 ? 'trophy' : 'trophies'}` : 'No trophies yet'; cabinet.visible = true; lastMode = ''; show('room');
}
function roomStep(dt) { M.P.forEach((_, i) => away(i)); M.owner = null; Object.assign(M.b, { x: 0, px: 0, z: -30, pz: -30, vx: 0, vy: 0, vz: 0 }); cabinet.children.forEach(g => { if (g.userData.spin) g.rotation.y += dt * .5; }); draw(dt, 1); }
$('roomgo').onclick = () => { audio(); trophyRoom(); }; $('roomback').onclick = () => { cabinet.visible = false; menu(); };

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

// ---------- season, squad, records ----------
const team = i => { if (!i) return cfg.team; const r = RIVALS[i], q = cfg.car?.riv?.[i]?.p; return q ? { ...r, names: q.map(m => m.n), skills: q.map(m => m.s), looks: q.map(m => m.look) } : r; }, nth = n => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
function seasonScreen() {
  if (!cfg.car) { cfg.car = Mk.upgrade(Car.newCareer(cfg.level), cfg.team); save(); navigator.storage?.persist?.().catch(() => {}); } const c = cfg.car, end = Car.done(c), rk = Car.ranking(c), pos = rk.findIndex(r => r.i === 0) + 1; scrap = 0; fairGoals();
  $('seat').textContent = end ? pos === 1 ? `Champions of the ${Car.DIVS[c.div]}!` : `You finished ${nth(pos)}` : `Match ${c.rd + 1} of 14: ${Car.next(c).home ? '' : 'away to '}${Car.next(c).home ? 'home to ' : ''}${team(Car.next(c).opp).name}`;
  const st = !end && star({ ...team(Car.next(c).opp), skills: Car.rivalSkills(c, Car.next(c).opp) }); $('seas').textContent = `${Car.DIVS[c.div]}  ·  Season ${c.season}  ·  ${['Easy', 'Normal', 'Hard'][c.level]}` + (end ? '' : `  ·  ${team(Car.next(c).opp).name} play ${Tac.say(team(Car.next(c).opp).tac7)}`) + (st ? `  ·  Watch ${st.name}, strong in ${st.what}` : '') + (end && (!cfg.saved || Date.now() - new Date(cfg.saved) > 2.6e9) ? '  ·  Tip: back up your career in Settings' : '');
  const row = (cells, cls) => { const t = el('tr', cls); cells.forEach(x => { const d = el('td'); x instanceof Node ? d.append(x) : d.textContent = x; t.append(d); }); return t; }, name = i => { const s = el('span', 'nm'), d = el('i'); d.style.background = team(i).shirt; s.append(d, team(i).name); return s; };
  $('table').replaceChildren(row(['', 'Team', 'P', 'W', 'D', 'L', 'Goals', 'Pts'], 'hd'), ...rk.map(({ i, t }, k) => row([k + 1, name(i), t[0], t[1], t[2], t[3], `${t[4]}-${t[5]}`, t[6]], (i ? '' : 'me ') + (k < 2 && c.div < 2 ? 'up' : k > 5 && c.div ? 'dn' : k === 0 ? 'up' : ''))));
  const top = Object.entries(c.goals).sort((a, b) => b[1] - a[1])[0]; $('sside').replaceChildren(...(c.obj.length ? [el('b', '', 'Objectives'), ...c.obj.map(o => el('p', o.done ? 'ok' : '', `${goalText(o)}: ${o.done ? `done, ${o.coins} coins` : `${o.v} of ${o.n}, pays ${o.coins}`}`))] : []), ...(c.last.length ? [el('b', '', 'Last results'), ...c.last.map(([h, a, x, y]) => el('p', h && a ? '' : 'me', `${team(h).name} ${x}-${y} ${team(a).name}`))] : [el('b', '', 'How it works'), el('p', '', c.div < 2 ? 'The top two go up.' : 'Top league: win it.'), el('p', '', c.div ? 'The bottom two go down.' : 'Nobody goes down from here.'), el('p', '', 'Results earn training points and coins for transfers.')]), ...(top ? [el('p', '', `Your top scorer: ${top[0]}, ${top[1]}`)] : []), ...(c.hist.length && !c.last.length ? c.hist.slice(-3).map(h => el('p', '', `Season ${h.season}: ${nth(h.pos)}, ${Car.DIVS[h.div]}`)) : []));
  $('seaplay').textContent = end ? 'Next season' : 'Play match'; $('squadgo').textContent = c.points ? `Training (${c.points})` : 'Players'; $('mkgo').textContent = `Transfers (${c.coins})`; $('mkgo').classList.toggle('new', !!c.youth); $('seanew').textContent = 'New career'; if (end && pos === 1) swell(1.6); show('season');
}
let scrap = 0; $('seasongo').onclick = () => { audio(); seasonScreen(); }; $('seaback').onclick = () => menu();
$('seaplay').onclick = () => { const c = cfg.car; if (!Car.done(c)) return start('season'); const e = Car.endSeason(c), a = Mk.afterSeason(c, cfg.team, e.pos); save(); seasonScreen(); $('seat').textContent = e.move > 0 ? `Promoted to the ${Car.DIVS[c.div]}!` : e.move < 0 ? `Down to the ${Car.DIVS[c.div]}` : `Season ${c.season} begins`; $('seas').textContent = [`Prize: ${a.prize} coins${e.bonus ? ` and ${e.bonus} training points` : ''}`, `${a.youth.n}, ${a.youth.age}, comes up from the youth team`, ...(a.slower.length ? ['Getting older: ' + [...new Set(a.slower.map(q => q.n))].join(', ')] : [])].join('  ·  '); };
$('seanew').onclick = () => { if (!scrap) { scrap = 1; $('seanew').textContent = 'Tap again: progress and training are lost'; return; } cfg.team.skills = cleanTeam({}).skills; cfg.car = Mk.upgrade(Car.newCareer(cfg.level), cfg.team); save(); seasonScreen(); };
const WHAT = ['pace', 'passing', 'shooting', 'defending'], HEADS = ['Pace', 'Passing', 'Shooting', 'Defending'], stars = p => p.age < Mk.YOUNG ? ' ' + '\u2605'.repeat(p.tal) : '';
let from = 'menu', open = 0, manFrom = '';        // open: the player whose page is shown, below SIDE starters, then reserves
const place = i => Tac.places(cfg.tac7)[i];
const roster = () => { const c = cfg.car; return [...cfg.team.names.map((n, i) => c ? Mk.starter(c, cfg.team, i) : { n, s: cfg.team.skills[i], gk: i === 0 }), ...(c ? c.bench : [])]; }, real = i => i < SIDE ? cfg.car?.meta[i] : cfg.car.bench[i - SIDE];
function renameMan(i, text) { const r = Mk.rename(cfg.car, cfg.team, i, text); if (r?.to) for (const l of [cfg.car?.goals, cfg.rec.scorers, cfg.cup?.goals]) Mk.retally(l, r.from, r.to); if (r?.to) save(); return r?.error || ''; }
function putMan(i, k) { const c = cfg.car; if (i === k) return k; if (i < SIDE) Mk.move(c || { meta: [] }, cfg.team, i, k); else Mk.swap(c, cfg.team, k, i - SIDE); save(); dress(); return k; }
const press2 = (b, on) => { b.setAttribute('aria-pressed', !!on); return b; }, chip = (label, on, act) => { const b = press2(el('button', '', label), on); b.onclick = act; return b; };

// ---------- one player: name, place, training, progress ----------
const WHY = ['matches', 'training points', 'age'];
function curve(p) {                                    // all four skills added up, from the day he joined
  const a = [p.s0.reduce((x, y) => x + y, 0)], now = [...p.s0]; for (const h of p.hs) { a.push(a.at(-1) + h.v - now[h.k]); now[h.k] = h.v; } if (a.length === 1) return null; const lo = Math.min(...a) - 1, hi = Math.max(...a) + 1, X = k => 8 + k / (a.length - 1) * 270, Y = v => 46 - (v - lo) / (hi - lo) * 38;
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), add = (t, o, x) => { const e = document.createElementNS(NS, t); for (const k in o) e.setAttribute(k, o[k]); if (x !== undefined) e.textContent = x; svg.append(e); }; svg.setAttribute('viewBox', '0 0 320 54'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', `All skills together, from ${a[0]} to ${a.at(-1)}`);
  add('path', { d: a.map((v, k) => k ? `H${X(k).toFixed(1)}V${Y(v).toFixed(1)}` : `M${X(0)} ${Y(v).toFixed(1)}`).join(''), fill: 'none', stroke: '#ffd23f', 'stroke-width': 3, 'stroke-linejoin': 'round' }); add('circle', { cx: X(a.length - 1), cy: Y(a.at(-1)), r: 4.5, fill: '#ffd23f' }); add('text', { x: 286, y: Y(a.at(-1)) + 6, fill: '#fff7ea', 'font-size': 17, 'font-weight': 700 }, a.at(-1)); return svg;
}
function manScreen(msg = '') {
  const c = cfg.car, all = roster(); if (open >= all.length) open = 0; const p = all[open], i = open, q = real(i); $('man').classList.remove('typing'); $('mname').value = p.n; $('mabout').textContent = msg || [i < SIDE ? place(i) : 'Reserve', ...(c ? [`${p.age} years old`, `talent ${p.tal} of 3`, `${p.ap} match${p.ap === 1 ? '' : 'es'}, ${p.gl} goal${p.gl === 1 ? '' : 's'}`] : [])].join('  ·  ');
  $('mplace').replaceChildren(...Tac.places(cfg.tac7).map((n, k) => chip(n, k === i, () => { if (k === i) return; const was = roster()[k].n; open = putMan(i, k); ding(); manScreen(`${p.n} and ${was} changed places.`); })));
  const du = i > 0 && i < SIDE; $('mduty').classList.toggle('hide', !du); if (du) $('mduty').replaceChildren(...Tac.DUTIES.map((n, k) => chip(n, cfg.tac7.duty[i - 1] === k, () => { cfg.tac7.duty[i - 1] = k; save(); manScreen(); })));
  $('mplacep').textContent = i >= SIDE ? 'On the bench. Tap a place to put him in the team.' : i === 0 && c && !p.gk ? 'Not a keeper: his goalkeeping counts three less.' : i ? 'The second row says what he does in that place.' : 'The keeper stays in goal.';
  $('mskh').textContent = c ? `Skills: ${c.points} training point${c.points === 1 ? '' : 's'} to spend` : 'Skills';
  $('mskills').replaceChildren(...p.s.map((v, k) => { const r = el('div', 'skr'), b = el('button', 'sk'), bar = el('i'), cost = COST(v), diff = c ? v - p.s0[k] : 0; bar.style.width = v * 10 + '%'; b.append(bar, el('span', '', `${p.gk && k === 3 ? 'Goalkeeping' : HEADS[k]} ${v}`), el('em', '', v < 10 ? `+${cost}` : 'max')); b.disabled = !c || v >= 10 || cost > c.points; b.setAttribute('aria-label', `${WHAT[k]} ${v}, next point costs ${cost}`); b.onclick = () => { if (Car.train(c, [p.s], 0, k)) { Mk.note(c, q, k, p.s[k], 1); save(); ding(); manScreen(); } };
    r.append(b, el('em', diff < 0 ? 'dn' : '', diff ? (diff > 0 ? '+' : '') + diff : '')); if (c) { const f = chip('Focus', p.fo.includes(k), () => { Mk.focus(q, k); save(); manScreen(); }); f.setAttribute('aria-label', `Work on ${WHAT[k]}`); f.disabled = p.gk && k === 2; if (f.disabled) f.style.visibility = 'hidden'; r.append(f); } return r; }));
  if (!c) { $('mfocus').textContent = 'Start a career to train players and follow their progress.'; $('mprog').replaceChildren(el('p', '', 'Progress is measured in the career.')); return show('man'); }
  const aim = Mk.aims(p), one = Mk.gain(p, 1, 0), goal = Mk.gain(p, 1, 1) - one, left = Math.ceil((100 - p.xp) / one); $('mfocus').textContent = p.fo.length ? `His next points from matches go to ${aim.map(k => p.gk && k === 3 ? 'goalkeeping' : WHAT[k]).join(' or ')}.` : 'Choose up to two skills to focus on. Without a focus he mostly improves his weaker skills.';
  const last = p.hs.at(-1), age = p.age >= Mk.OLD ? ' From 32 he loses a skill point or two each season.' : p.age < Mk.YOUNG ? ' He grows fastest until 23.' : ''; $('mprog').replaceChildren(progBar(p.xp), el('p', '', aim.length ? `${p.xp}% to the next skill point. A full match brings ${one}%, each goal ${goal}% more: about ${left} match${left === 1 ? '' : 'es'} to go.${age}` : 'Every skill is at its best.'), ...(p.lg.length ? [el('p', '', `Last matches: ${p.lg.map(v => `+${v}%`).join(', ')}`)] : []), ...(last ? [curve(p), el('p', '', `All skills together. Latest: ${p.gk && last.k === 3 ? 'goalkeeping' : WHAT[last.k]} ${last.v}, from ${WHY[last.w]}, season ${last.d}.`)] : [])); show('man');
}
$('manback').onclick = () => { $('mname').blur(); manFrom === 'lineup' ? lineup() : squad2(); }; $('mname').onfocus = () => { $('man').classList.add('typing'); }; $('mname').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('mname').onblur = () => { const m = renameMan(open, $('mname').value); dress(); setTimeout(() => { resize(); if (!$('man').classList.contains('hide')) manScreen(m); }, 250); };

// ---------- line-up: who plays, where, and how. The same screen before a match and in the pause ----------
let lineFrom = 'menu', boardN = SIDE, tab = 'men', sel = null, upAt = -1e9;      // upAt: a touch also sends a click to the redrawn screen; only keyboard and gamepad need that click
//      // sel: position in the list below, first the men on the pitch, then the reserves
const PLANS = [
  ['Balanced', 1, 1, 1, 1, 'Normal positions, one player presses, the rest take a man each.'], ['Attack', 2, 1, 1, 2, 'Everyone further forward and wide. Many chances, open at the back.'], ['Counter', 0, 0, 2, 1, 'Stay deep, then two men sprint forward when you win the ball.'],
  ['Press', 1, 2, 1, 1, 'Hunt the ball in their half. Tiring, so have reserves ready.'], ['Defend', 0, 0, 0, 0, 'Close together behind the ball, keep it when you have it. For holding a lead.']];      // name, style, press, build, width
const inGame = () => ['play', 'paused', 'half'].includes(lineFrom), lineN = () => inGame() ? M.n : boardN, lineOf = (T, k) => k ? Tac.line(T.at[k - 1][0], T.at.length + 1) : -1;
const lineMen = () => { if (!inGame()) return roster(); clock(); return [...M.on, ...M.crew.map((_, w) => w).filter(w => !M.on.includes(w))].map(w => ({ ...M.crew[w], w })); };
function lineSwap(a, b, quiet) {                      // two positions in the list change places
  if (inGame()) { const m = lineMen(); change(m[a].w, m[b].w); } else { const c = cfg.car, [x, y] = a < b ? [a, b] : [b, a]; if (x >= SIDE) [c.bench[x - SIDE], c.bench[y - SIDE]] = [c.bench[y - SIDE], c.bench[x - SIDE]]; else if (y < SIDE) Mk.move(c || { meta: [] }, cfg.team, x, y); else Mk.swap(c, cfg.team, x, y - SIDE); if (!quiet) { save(); dress(); } }
}
function bestTeam() {
  const n = lineN(), T = tacOf(n), m = lineMen(), names = Mk.pickTeam(m, Array.from({ length: n }, (_, k) => lineOf(T, k))).map(i => m[i].n); let changes = 0;
  names.forEach((name, k) => { const j = lineMen().findIndex(p => p.n === name); if (j !== k) { lineSwap(k, j, true); changes++; } }); if (!inGame()) { save(); dress(); } if (inGame() && changes) subNote = 'Line-up changed'; sel = null; ding(); lineup(null, changes ? inGame() ? 'The strongest men are on the pitch. Tired legs count against a player.' : 'The strongest men for this formation are on the pitch.' : 'This is already your strongest line-up.');
}
const diff = d => { const e = el('b', d > 0 ? 'plus' : d < 0 ? 'minus' : 'same', d > 0 ? `+${d}` : d < 0 ? `${d}` : '='); return e; };
function lineup(where, note = '') {
  if (where) { lineFrom = where; sel = null; tab = 'men'; } const n = lineN(), T = tacOf(n), [BX, BZ] = PITCH[n], sh = Tac.shapeOf(T), pl = Tac.places(T), m = lineMen(), game = inGame(); if (sel !== null && sel >= m.length) sel = null; const S = sel === null ? null : m[sel], on = sel !== null && sel < n, again = x => lineup(null, x), val = (p, k) => Mk.rate(p, lineOf(T, k));
  const tap = i => { if (sel === null) sel = i; else if (sel === i) sel = null; else if (sel >= n && i >= n) sel = i; else { const a = m[sel].n, b = m[i].n; lineSwap(sel, i); sel = null; ding(); return again(`${a} and ${b} changed places.`); } again(); };
  $('tshape').replaceChildren(...Tac.shapes(n).map((s, i) => chip(s.name, i === sh, () => { T.at = s.at.map(p => [...p]); save(); again(s.about); })));
  const pos = (b, x, z) => { b.style.left = (x + BX) / BX * 50 + '%'; b.style.top = (z + BZ) / BZ * 50 + '%'; }, spots = [];
  $('board').replaceChildren(...m.slice(0, n).map((p, i) => {
    const b = el('button', 'mk' + (sel === i ? ' on' : '')), c = el('i', '', val(p, i)); b.append(c, el('span', '', p.n)); if (game) { const e = el('span', 'en' + (p.fit < .55 ? ' lo' : '')), f = el('i'); f.style.width = p.fit * 100 + '%'; e.append(f); b.append(e); } if (sel !== null && sel >= n) b.append(diff(val(S, i) - val(p, i))); b.setAttribute('aria-label', `${p.n}, ${pl[i]}, strength ${val(p, i)}`);
    const at = i ? T.at[i - 1] : [3 - BX, 0]; pos(b, ...at); spots.push(at); let drag = null;
    b.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, at: [...at], moved: false }; try { b.setPointerCapture(e.pointerId); } catch {} e.preventDefault(); };
    b.onpointermove = e => { if (!drag) return; const [ax, ay] = pt(e), [bx, by] = pt({ clientX: drag.x, clientY: drag.y }), r = $('board'); if (!drag.moved && hyp(ax - bx, ay - by) < 8) return; drag.moved = true; drag.to = [drag.at[0] + (ax - bx) / r.offsetWidth * 2 * BX, drag.at[1] + (ay - by) / r.offsetHeight * 2 * BZ]; pos(b, ...drag.to); b.classList.add('drag'); const h = spots.findIndex((q, k) => k !== i && hyp(q[0] - drag.to[0], q[1] - drag.to[1]) < 3.4); drag.hit = h; [...$('board').children].forEach((q, k) => q.classList.toggle('hit', k === h)); };
    b.onpointerup = () => { const d = drag; drag = null; if (!d) return; upAt = performance.now(); if (!d.moved) return tap(i); sel = null; if (d.hit >= 0) { lineSwap(i, d.hit); return again(`${p.n} and ${m[d.hit].n} changed places.`); } if (i) { Tac.place(T, i - 1, ...d.to); save(); return again(`${p.n} has a new place: ${Tac.places(T)[i].toLowerCase()}.`); } again(); }; b.onpointercancel = () => { drag = null; again(); };
    b.onclick = () => { if (performance.now() - upAt > 600) tap(i); }; return b; }));
  for (const [id, k] of [['tabmen', 'men'], ['tabplan', 'plan']]) { press2($(id), tab === k); $(id).onclick = () => { tab = k; again(); }; }
  const side = $('lside'); side.replaceChildren();
  if (tab === 'men') {
    if (S) { const k = on ? sel : null, card = el('div', 'card'), top = el('div', 'ct'); top.append(el('b', '', S.n), el('small', '', on ? `${pl[k]}, strength ${val(S, k)}` : `Reserve, best as ${['keeper', 'back', 'midfielder', 'striker'][Mk.best(S) + 1]}`)); if (!game) { const b = el('button', 'o', 'Profile'); b.onclick = () => { open = sel; manFrom = 'lineup'; manScreen(); }; top.append(b); }
      const sk = el('div', 'four'); S.s.forEach((v, q) => { const d = el('span'), bar = el('i'); bar.style.width = v * 10 + '%'; d.append(bar, el('small', '', S.gk && q === 3 ? 'Keeping' : HEADS[q]), el('b', '', v)); sk.append(d); }); card.append(top, sk); if (on && k) { const d = el('div', 'chips'); d.append(...Tac.DUTIES.map((x, q) => chip(x, T.duty[k - 1] === q, () => { T.duty[k - 1] = q; save(); again(); }))); card.append(d); } side.append(card); }
    const res = m.slice(n); side.append(el('p', '', S ? on ? `Tap who changes places with ${S.n}.` : `Tap the man he replaces. The numbers show the difference.` : res.length ? 'Tap two players to swap them.' : 'You have no reserves.'));
    side.append(...res.map((p, q) => { const i = n + q, b = el('button', 'pl resv' + (sel === i ? ' on' : '')), l = Mk.best(p), v = on ? val(p, sel) : Mk.rate(p, l); b.append(el('b', '', p.n), el('small', '', on ? `as ${pl[sel].toLowerCase()}` : ['Keeper', 'Back', 'Midfield', 'Striker'][l + 1]), el('em', '', v)); if (on) b.append(diff(v - val(S, sel))); else if (game) { const e = el('span', 'en' + (p.fit < .55 ? ' lo' : '')), f = el('i'); f.style.width = p.fit * 100 + '%'; e.append(f); b.append(e); } else b.append(el('small', '', p.age ? `${p.age}` : '')); b.onclick = () => tap(i); return b; }));
  } else {
    const same = q => cfg.style === q[1] && T.press === q[2] && T.build === q[3] && T.width === q[4], group = (label, chips) => { const d = el('div', 'pq'), x = el('div', 'chips'); x.append(...chips); d.append(el('span', '', label), x); return d; }, restyle = v => { cfg.style = v; save(); syncAll(); setStyle(); };
    side.append(group('Game plan: one tap sets everything below', PLANS.map(q => chip(q[0], same(q), () => { [T.press, T.build, T.width] = q.slice(2, 5); restyle(q[1]); ding(); again(q[5]); }))), ...Object.entries(Tac.PLAN).map(([k, o]) => group(o.label, o.opts.map((x, v) => chip(x, T[k] === v, () => { T[k] = v; save(); again(o.about[v]); })))), group('How far forward', STYLES.map((q, v) => chip(q.name, cfg.style === v, () => { restyle(v); again(['The whole team plays deeper.', 'Normal positions.', 'The whole team plays further forward and shoots sooner.'][v]); }))));
    if (!game) side.append(group('Match size', [[SIDE, '7v7: career and cup'], [5, '5v5: friendly']].map(([q, x]) => chip(x, boardN === q, () => { boardN = q; sel = null; again(q === 5 ? 'The first five of your team play the friendlies.' : ''); }))));
  }
  const riv = game && M.human && !tasks ? rival : lineFrom === 'season' && cfg.car && !Car.done(cfg.car) ? team(Car.next(cfg.car).opp) : null, total = Math.round(m.slice(0, n).reduce((a, p, i) => a + val(p, i), 0) / n);
  $('tnote').textContent = note || (riv ? `Team strength ${total}. ${riv.name} play ${Tac.say(n === SIDE ? riv.tac7 : riv.tac)}.` : `Team strength ${total}. Drag a player to move him, or onto another to swap.`); show('lineup');
}
$('halfgo').onclick = () => resume(); $('halfline').onclick = () => lineup('half'); $('autogo').onclick = bestTeam; $('tacgo').onclick = () => lineup('menu'); $('tacgo2').onclick = () => lineup('squad'); $('tacgo3').onclick = () => lineup('paused'); $('tacgo4').onclick = () => lineup('season');
$('tacok').onclick = () => lineFrom === 'play' ? resume() : lineFrom === 'squad' ? squad2() : lineFrom === 'season' ? seasonScreen() : lineFrom === 'market' ? market() : show(lineFrom);
function squad2() {
  const c = cfg.car, all = roster();
  $('sqp').textContent = !c ? 'Tap a player to rename him. Start a career to train players and sign new ones.' : `${c.points} training points. Tap a player for his name, place, focus and progress. The bar shows progress to his next skill point, stars show talent.`;
  const head = el('tr', 'hd'); ['', '', ...HEADS].forEach(x => head.append(el('td', '', x)));
  $('sqt').replaceChildren(head, ...all.map((p, i) => {
    const t = el('tr', i >= SIDE ? 'res' : ''), d0 = el('td'), nb = el('button', 'pl', p.n), role = el('td', 'rl', i < SIDE ? place(i) : 'Reserve'); if (c) { role.textContent = `${i < SIDE ? place(i) : p.gk ? 'Keeper' : 'Reserve'} ${p.age}${stars(p)}`; role.append(progBar(p.xp)); nb.append(el('small', '', i === 0 && !p.gk ? 'not a keeper' : p.ap ? `${p.ap} match${p.ap > 1 ? 'es' : ''}${p.gl ? `, ${p.gl} goal${p.gl > 1 ? 's' : ''}` : ''}` : 'no matches yet')); }
    nb.onclick = () => { open = i; manFrom = ''; manScreen(); }; d0.append(nb); t.append(d0, role);
    p.s.forEach((v, k) => { const d = el('td'), b = el('button', 'sk'), bar = el('i'), cost = COST(v); bar.style.width = v * 10 + '%'; b.append(bar, el('span', '', (p.gk && k === 3 || !c && i === 0 && k === 3 ? 'Goal ' : '') + v), el('em', '', v < 10 ? `+${cost}` : 'max')); b.disabled = !c || v >= 10 || cost > c.points; b.setAttribute('aria-label', `${p.n} ${WHAT[k]} ${v}, next point costs ${cost}`); b.onclick = () => { if (Car.train(c, [p.s], 0, k)) { Mk.note(c, real(i), k, p.s[k], 1); save(); ding(); squad2(); } }; d.append(b); t.append(d); });
    return t; })); $('mkgo2').classList.toggle('hide', !c); show('squad');
}
let mkTab = 'new', mkLine = 2;
function market(note = '') {
  const c = cfg.car, full = c.bench.length >= Mk.BENCH, W = ['Keeper', 'Back', 'Midfield', 'Striker'], can = c.coins; $('mkt').textContent = `${c.coins} coins`;
  $('mkp').textContent = note || (mkTab === 'sell' ? c.bench.length ? 'Anyone can go. For a starter your best reserve steps in. Good players join a rival.' : 'You need at least seven players. Sign a reserve first, then you can sell.' : full ? 'Your five reserve places are full. Sell someone first.' : mkTab === 'club' ? `Each club sells at most ${Mk.MAXOUT} players a season and finds a slightly weaker replacement.` : 'New names arrive after every second match. A signing starts as a reserve.');
  $('mktabs').replaceChildren(...[['new', 'New players'], ['club', 'Rival clubs'], ['sell', 'Sell']].map(([k, x]) => chip(x, mkTab === k, () => { mkTab = k; sure2 = null; market(); })), ...(mkTab === 'club' ? [el('span', 'gapx'), ...W.map((x, i) => chip(['Keepers', 'Backs', 'Midfielders', 'Strikers'][i], mkLine === i - 1, () => { mkLine = i - 1; market(); }))] : []));
  const head = el('tr', 'hd'); ['Player', '', 'Strength', ...HEADS, ''].forEach(x => head.append(el('td', '', x))); const mine = l => { const v = cfg.team.names.map((_, i) => [lineOf(cfg.tac7, i), Mk.starter(c, cfg.team, i)]).filter(q => q[0] === l).map(q => Mk.rate(q[1], l)); return v.length ? Math.min(...v) : 0; };
  const row = (p, where, l, label, off, act, cls = 'o') => { const t = el('tr'), b = el('button', cls, label), d = el('td'), v = Mk.rate(p, l), s = el('td', 'nb str', v); b.disabled = off; b.onclick = act; d.append(b); if (mkTab !== 'sell' && mine(l)) s.append(diff(v - mine(l))); t.append(el('td', 'nmx', p.n), el('td', 'rl', `${where}${W[l + 1]}, ${p.age}${stars(p)}`), s, ...p.s.map(q => el('td', 'nb' + (q > 7 ? ' hi' : q < 4 ? ' lo' : ''), q)), d); return t; };
  const done = n => { save(); dress(); ding(); sure2 = null; market(n); }; let rows;
  if (mkTab === 'new') rows = [...(c.youth ? [row(c.youth, 'Youth, ', Mk.best(c.youth), 'Sign free', full, () => { const n = c.youth.n; if (Mk.signYouth(c)) done(`${n} joins from the youth team.`); }, 'go')] : []), ...c.market.map((p, k) => row(p, '', Mk.best(p), `Buy ${Mk.price(p)}`, full || Mk.price(p) > can, () => { if (Mk.buy(c, k)) done(`${p.n} joins your reserves.`); }))];
  else if (mkTab === 'club') { const all = []; for (let i = 1; i < 8; i++) for (let k = 0; k < SIDE; k++) { const p = Mk.rivalMan(c, i, k); if (Mk.best(p) === mkLine) all.push({ p, i, k, v: Mk.rate(p, mkLine) }); } all.sort((a, b) => b.v - a.v); rows = all.map(({ p, i, k }) => { const gone = c.riv[i].out >= Mk.MAXOUT; return row(p, `${RIVALS[i].name}, `, mkLine, gone ? 'Not for sale' : `Buy ${Mk.ask(p)}`, gone || full || Mk.ask(p) > can, () => { const r = Mk.buyFrom(c, cfg.team, i, k); if (r) done(`${r.p.n} leaves ${RIVALS[i].name} and joins your reserves.`); }); }); }
  else rows = roster().map((p, i) => row(p, i < SIDE ? '' : 'Reserve, ', i < SIDE ? lineOf(cfg.tac7, i) : Mk.best(p), sure2 === p.n ? `Sure? Sell ${Mk.sale(p)}` : `Sell ${Mk.sale(p)}`, !c.bench.length, () => { if (sure2 !== p.n) { sure2 = p.n; return market(i < SIDE ? `${p.n} is in your team. Tap again to sell him.` : ''); } const r = Mk.sellMan(c, cfg.team, i, cfg.team.names.map((_, k) => lineOf(cfg.tac7, k))); if (r) done(`${r.n} ${r.to ? `joins ${RIVALS[r.to].name}` : 'moves abroad'} for ${r.coins} coins.${r.inn ? ` ${r.inn} takes his place.` : ''}`); }));
  $('mktab').replaceChildren(head, ...rows); show('market');
}
let sure2 = null; $('mkgo').onclick = $('mkgo2').onclick = () => { sure2 = null; market(); }; $('mksq').onclick = () => lineup('market'); $('mkback').onclick = () => seasonScreen();
$('squadgo').onclick = () => { from = 'season'; squad2(); }; $('sqgo').onclick = () => { from = 'team'; $('team').contains(document.activeElement) && document.activeElement.blur(); squad2(); }; $('sqback').onclick = () => { if (from === 'season') seasonScreen(); else if (from === 'menu') show('menu'); else { editor(); show('team'); } };
$('recgo').onclick = () => {
  const r = cfg.rec, c = cfg.car, best = c && [...c.hist].sort((a, b) => b.div - a.div || a.pos - b.pos)[0], top = Object.entries(r.scorers).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const rows = [['Matches', r.p], ['Won, drawn, lost', `${r.w}, ${r.d}, ${r.l}`], ['Goals', `${r.gf} scored, ${r.ga} let in`], ['Winning run', `${r.streak} now, ${r.best} best`], ['Biggest win', r.big ? `${r.big[0]}-${r.big[1]} v ${r.big[2]}` : 'none yet'], ['Hat-tricks', r.hat], ['Cups won', `Easy ${cfg.won[0]}, Normal ${cfg.won[1]}, Hard ${cfg.won[2]}`], ['Best season', best ? `${nth(best.pos)}, ${Car.DIVS[best.div]}` : 'none finished yet']];
  $('rect').replaceChildren(...rows.map(x => { const t = el('tr'); x.forEach(y => t.append(el('td', '', y))); return t; })); $('recs').replaceChildren(el('b', '', 'Top scorers'), ...(top.length ? top.map(([n, k]) => el('p', '', `${n}  ${k}`)) : [el('p', '', 'Nobody yet')])); show('records');
};
$('recback').onclick = () => show('menu');
function showTasks() { $('tasks').classList.toggle('hide', !tasks); if (tasks) $('tasks').replaceChildren(...Object.entries(tasks).map(([k, v]) => el('span', v ? 'ok' : '', v ? `${k} x${v}` : k))); }
const did = k => { if (tasks) { tasks[k]++; if (tasks[k] === 1) { say(`${k}: done`, '', .9, 1); ding(); } showTasks(); } };

// ---------- walk-out before a final ----------
function endWalk() { if (walk) { walk = null; $('walk').classList.add('hide'); if (state === 'play') { M.kickoff(0); M.ev.length = 0; lastMode = ''; $('hud').classList.remove('hide'); } } }
function walkOut(dt) {
  walk.t += dt; swell(.5); if (walk.t > 6.2) { endWalk(); return draw(dt, 1); }
  M.P.forEach((p, i) => { const k = i % M.n, z = -11 + walk.t * 1.55 - k * (M.n > 5 ? 1.05 : 1.25) + 2; p.x = p.px = p.team ? 1.15 : -1.15; p.pz = p.z = z; p.vx = 0; p.vz = 1.55; p.face = Math.PI / 2; }); M.owner = null; Object.assign(M.b, { x: 0, px: 0, z: 0, pz: 0, y: R, py: R, vx: 0, vy: 0, vz: 0 }); draw(dt, 1);
}

// ---------- buttons and backup ----------
const toLayout = back => () => { $('layok').onclick = () => { clearInput(); show(back); }; show('layout'); };
$('laygo').onclick = toLayout('settings'); $('layreset').onclick = () => { cfg.pads = {}; cfg.size = 1; save(); syncAll(); placePads(); };
const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(v => String(v).padStart(2, '0')).join('-'); }, nice = d => d ? new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : 'never';
let loaded = null; const bak = (t, ask = false) => { $('bakmsg').textContent = t; $('bakask').classList.toggle('hide', !ask); $('bakrow').classList.toggle('hide', ask); };
const bakFile = type => new File([pack(cfg, today())], `kick-off-backup-${today()}.${type === 'text/plain' ? 'txt' : 'json'}`, { type }), noted = () => { cfg.saved = today(); save(); bak(`Backup made today: ${summary(cfg)}.`); };
$('bakgo').onclick = () => { let old = null; try { old = localStorage.getItem('cage5-before'); } catch {} $('bakundo').classList.toggle('hide', !old); $('bakshare').classList.toggle('hide', !navigator.canShare?.({ files: [bakFile('text/plain')] })); bak(`Now: ${summary(cfg)}. Last backup: ${nice(cfg.saved)}.`); show('backup'); };
$('baksave').onclick = () => { const a = document.createElement('a'), f = bakFile('application/json'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); noted(); };
$('bakshare').onclick = () => navigator.share({ files: [bakFile('text/plain')], title: 'Kick Off backup' }).then(noted, () => {});
$('bakload').onclick = () => $('bakin').click(); $('bakback').onclick = () => show('settings'); $('bakno').onclick = () => { loaded = null; $('bakgo').onclick(); };
$('bakin').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 2e6) return bak('This file is too large to be a backup.'); const r = unpack(await f.text()); if (r.error) return bak(r.error); loaded = r.data; bak(`Backup from ${nice(r.date)}: ${summary(r.data)}.${r.lost.length ? ` The ${r.lost.join(' and ')} in it is damaged and will be missing.` : ''} It replaces what is on this phone now: ${summary(cfg)}.`, true); };
const swap = text => { try { localStorage.setItem('cage5-before', JSON.stringify(cfg)); localStorage.setItem('cage5', text); location.reload(); } catch { bak('The phone refused to store the data. Nothing was changed.'); } };
$('bakyes').onclick = () => { if (loaded) swap(JSON.stringify({ ...loaded, help: cfg.help })); }; $('bakundo').onclick = () => { try { const o = localStorage.getItem('cage5-before'); if (o) swap(o); } catch {} };

// ---------- team editor ----------
function editor() {
  const swatch = (id, list, key) => $(id).replaceChildren(...list.map(c => { const b = el('button', 'sw'); b.style.background = c; b.setAttribute('aria-label', `${key} ${c}`); b.setAttribute('aria-pressed', cfg.team[key] === c); b.onclick = () => { cfg.team[key] = c; save(); dress(); editor(); }; return b; }));
  swatch('shirts', SHIRTS, 'shirt'); swatch('shorts', SHORTS, 'shorts');
  const spots = Tac.places(cfg.tac7); if ($('names').children.length) spots.forEach((r, i) => { $('names').children[i].firstChild.data = r; }); else $('names').append(...spots.map((r, i) => { const l = el('label', '', r), n = el('input'); n.id = 'pn' + i; n.maxLength = 12; n.autocomplete = 'off'; n.spellcheck = false; l.append(n); return l; }));
  const wire = (e, get, set, done) => { e.value = get(); e.oninput = () => { if (!done && e.value.trim()) { set(e.value); save(); $('nA').textContent = cfg.team.name; } }; e.onblur = () => { done?.(e.value); cfg.team = cleanTeam(cfg.team); save(); e.value = get(); setTimeout(() => { if (!/INPUT/.test(document.activeElement?.tagName)) $('team').classList.remove('typing'); resize(); }, 350); }; e.onfocus = () => { $('team').classList.add('typing'); setTimeout(() => e.scrollIntoView({ block: 'start', behavior: 'smooth' }), 250); }; e.onkeydown = k => { if (k.key === 'Enter') e.blur(); }; };
  wire($('tname'), () => cfg.team.name, v => cfg.team.name = v); spots.forEach((_, i) => wire($('pn' + i), () => cfg.team.names[i], null, v => renameMan(i, v)));
}
$('teamgo').onclick = () => { editor(); show('team'); }; $('teamok').onclick = () => { document.activeElement?.blur?.(); menu(); }; $('teamreset').onclick = () => { cfg.team = cleanTeam({ ...DEFAULT, skills: cfg.team.skills, looks: cfg.team.looks }); save(); dress(); editor(); };
$('play').onclick = () => start('friendly'); $('again').onclick = () => { const to = $('again').dataset.next, solo = M.time < 1; if (!to) return start(solo ? 'shootout' : 'friendly'); const go = () => { menu(to); to === 'cup' ? cupScreen() : seasonScreen(); }, g = glory; glory = null; g ? ceremony(g, go) : go(); }; $('shootout').onclick = () => start('shootout'); $('practice').onclick = () => start('practice'); 
// settings: four pages, the same from the menu and from a pause
let setFrom = 'menu'; const setPage = t => { document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t)); document.querySelectorAll('[data-page]').forEach(d => d.classList.toggle('hide', d.dataset.page !== t)); $('setnote').classList.toggle('hide', t !== 'match' || setFrom === 'menu'); $('setpan').scrollTop = 0; };
document.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => setPage(b.dataset.tab); }); const toSettings = (f, t) => () => { setFrom = f; setPage(t); show('settings'); }; $('setgo').onclick = toSettings('menu', 'match'); $('setgo2').onclick = toSettings('paused', 'controls'); $('setok').onclick = () => show(setFrom);
$('goals').onclick = () => { reel = clips.slice(); nextClip(); }; $('sty').onclick = () => { cfg.style = (cfg.style + 1) % 3; save(); syncAll(); setStyle(); say(STYLES[cfg.style].name, '', 1, 1); }; $('pause').onclick = pause; $('resume').onclick = resume; $('quit').onclick = () => menu(); $('back').onclick = () => { const g = glory; glory = null; g ? ceremony(g, () => menu()) : menu(); };
$('how').onclick = () => { after = null; show('help'); }; $('how2').onclick = () => { after = () => show('settings'); show('help'); }; $('helpok').onclick = () => { cfg.help = 4; save(); const f = after; after = null; f ? f() : show('menu'); };
const syncs = [], syncAll = () => syncs.forEach(f => f()), setStyle = () => { $('sty').textContent = STYLES[cfg.style].name; if (M.human) M.style[0] = cfg.style; };
document.querySelectorAll('[data-k]').forEach(r => { const k = r.dataset.k, sync = () => r.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === +cfg[k])); r.onclick = e => { const b = e.target.closest('button'); if (!b || b.dataset.v === undefined) return; const was = cfg[k]; cfg[k] = +b.dataset.v; save(); syncAll(); setStyle(); audio(); if (k === 'size') placePads(); if (k === 'hand') { if (was !== cfg.hand) for (const i in cfg.pads) cfg.pads[i][0] = 1 - cfg.pads[i][0]; save(); placePads(); restStick(); } if (k === 'gfx') { mirrorOk = true; quality = 2; resize(); } }; syncs.push(sync); sync(); });
// browsers only send a click for the first finger, so with a thumb on the stick these two react to the touch itself
for (const i of ['pause', 'sty', 'subgo']) $(i).addEventListener('pointerdown', e => { if (!e.isPrimary) { e.preventDefault(); $(i).click(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); snd.sleep(); } else snd.wake(); });

// ---------- replays: the last seconds are recorded as plain numbers and played back through the same drawing code ----------
const FRESH = ['Timo', 'Aron', 'Nico', 'Levi', 'Sander', 'Jonte', 'Pavel', 'Tarik', 'Idris', 'Ruben', 'Casper', 'Milo'];
let reel = [];
function record() {
  const f = new Float32Array(M.P.length * VIEW + 7); M.P.forEach((p, i) => f.set([p.x, p.z, p.face, p.vx, p.vz, p.kick, p.slide, p.down, p.dive, p.dvz, p.skill, p.trip, p.jump, p.wall], i * VIEW));
  f.set([M.b.x, M.b.y, M.b.z, M.b.vx, M.b.vz, M.owner ? M.owner.id : -1, M.pen ? 1 : 0], M.P.length * VIEW); buf.push(f); if (buf.length > 420) buf.shift();
}
function view(clip, t) {
  const i = Math.min(clip.f.length - 2, Math.floor(t)), a = clip.f[i], b = clip.f[i + 1], o = M.P.length * VIEW;
  const P = M.P.map((p, k) => { const j = k * VIEW; return { id: k, team: p.team, role: p.role, dir: p.dir, px: a[j], pz: a[j + 1], x: b[j], z: b[j + 1], face: b[j + 2], vx: b[j + 3], vz: b[j + 4], kick: b[j + 5], slide: b[j + 6], down: b[j + 7], dive: b[j + 8], dvz: b[j + 9], skill: b[j + 10], trip: b[j + 11], jump: b[j + 12], wall: b[j + 13], stam: 1 }; });
  return { P, b: { px: a[o], py: a[o + 1], pz: a[o + 2], x: b[o], y: b[o + 1], z: b[o + 2], vx: b[o + 3], vz: b[o + 4] }, owner: P[b[o + 5]] || null, phase: 'replay', scorer: null, score: M.score };
}
function play(clip, done) { rp = { clip, t: 0, skip: false, done, cam: clip.cam }; tp.length = 0; lastMode = ''; $('msg').classList.remove('on'); $('hud').classList.add('hide'); $('rep').classList.remove('hide'); $('vidgo').classList.toggle('hide', state !== 'over' || !!film || !window.MediaRecorder); }
let film = null, file = null;
function endReplay() { const d = rp.done; rp = null; lastMode = ''; tp.length = 0; $('rep').classList.add('hide'); if (state === 'play') $('hud').classList.remove('hide'); clearInput(); d?.(); }
function nextClip() { const c = reel.shift(); if (!c) return show('over'); show(''); play({ ...c, cam: (c.cam + 1) % 3 }, nextClip); }
$('vidgo').onclick = () => { if (!rp) return; film = recorder(1280, 720); if (!film) return say('This browser cannot record video', '', 2, 1); rp.t = 0; lastMode = ''; reel = []; $('vidgo').classList.add('hide'); $('rept').textContent = 'Recording, please wait'; };
async function wrap() { const f = film; film = null; rp = null; $('rept').textContent = 'Tap to skip'; $('rep').classList.add('hide'); lastMode = ''; file = await f.stop(); const v = $('clip'); if (v.src) URL.revokeObjectURL(v.src); v.src = URL.createObjectURL(file); $('vidshare').classList.toggle('hide', !navigator.canShare?.({ files: [file] })); $('vidsave').href = v.src; $('vidsave').download = file.name; show('video'); }
$('vidshare').onclick = () => navigator.share({ files: [file], title: 'Kick Off' }).catch(() => {}); $('vidback').onclick = () => { $('clip').pause(); show('over'); };
function runReplay(dt) {
  const c = rp.clip, near = rp.t > c.goal - 55; rp.t += dt * 60 * (near ? .42 : 1);     // slow motion for the finish
  if (rp.skip && !film || rp.t >= c.f.length - 2) { if (rp.skip) reel = []; return film ? wrap() : endReplay(); }
  draw(dt, rp.t % 1, view(c, rp.t));
  if (film) { const { c: k, g } = film, w = k.width, h = k.height, s = $('gl'), z = Math.max(w / s.width, h / s.height); g.drawImage(s, (w - s.width * z) / 2, (h - s.height * z) / 2, s.width * z, s.height * z); g.font = '800 34px "Barlow Condensed",sans-serif'; g.textBaseline = 'middle'; const t = `${cfg.team.name} ${M.score[0]}-${M.score[1]} ${rival.name}`, tw = g.measureText(t).width; g.fillStyle = 'rgba(27,20,48,.85)'; g.fillRect(28, 26, tw + 36, 52); g.fillStyle = '#fff7ea'; g.fillText(t, 46, 54); g.fillText('Kick Off', w - 160, h - 40); }
}

function events() {
  for (const e of M.ev) {
    if (state === 'menu') continue; const mine = e.p && e.p === M.ctrl;
    if (e.type === 'kick') { if (e.head) hit('head', .8); else if (e.cross || e.up) hit('long', .9); else hit('pass', clamp(.4 + e.v * .03, .45, 1)); if (e.cross && !e.p.team) did('Cross'); if (e.through && !e.p.team) did('Through ball'); }
    else if (e.type === 'rsub') { const k = e.p.role, n = FRESH[Math.floor(Math.random() * FRESH.length)], old = nameOf(e.p); if (!M.rivals.includes(n)) { M.rivals[k] = n; bodies[M.n + k].setLook(10 + Math.floor(Math.random() * 990)); bodies[M.n + k].paint(worn[1], SHIRTNO[7 + k % 5], false); say(`${rival.name}: ${n} on for ${old}`, '', 1.4, 1); } }
    else if (e.type === 'shot') { if (!e.p.team) { M.sh = { p: e.p, how: e.how, curl: e.curl, dead: M.dead }; M.dead = false; } shotAt = { t: M.time, team: e.p.team }; e.how === 'head' ? hit('head', 1) : hit('shot', clamp(.5 + (e.v || 18) * .022, .7, 1)); swell(.45); if (!e.p.team && e.how && e.how !== 'foot') did('Header or volley'); if (!e.p.team && e.curl) did('Curled shot'); if (mine) buzz(22); }
    else if (e.type === 'wall') { if (e.v > 2) hit('wall', clamp(e.v * .055, .12, 1)); if (Math.abs(M.b.x) > HL - 1 && fromFar()) react(shotAt.team ? 'clap' : 'ooh'); }
    else if (e.type === 'bounce') hit('bounce', clamp(e.v * .11, .2, .95));
    else if (e.type === 'gain') { if (e.p.role) hit('touch', clamp(.3 + hyp(M.b.vx, M.b.vz) * .03, .35, .8)); else hit('glove', .7); ranOn = 0; }
    else if (e.type === 'block') hit('tackle', .6);
    else if (e.type === 'dive') hit('slide', .45, { at: .3 });
    else if (e.type === 'post') { hit('post', 1); swell(.8); react('ooh'); if (M.phase === 'play') say('Woodwork!', '', .9, 1); }
    else if (e.type === 'slide') hit('slide', .9);
    else if (e.type === 'skill') { hit('touch', .8, { rate: 1.15 }); if (e.ok && mine) snd.crowd('clap', .55); if (e.ok && mine) { did('Skill move'); M.f.tricks++; } if (e.ok) { swell(.65); if (mine) { say('Past him!', '', .7, 1); buzz(18); } } }
    else if (e.type === 'return') did('One-two');
    else if (e.type === 'corner') { snd.ref('corner'); if (!e.team) snd.crowd('clap', .8, .5); say('Corner', e.team ? rival.name : cfg.team.name, 1.1, 1); swell(.5); }
    else if (e.type === 'set') { clearInput(); snd.ref('go'); const c = e.kind === 'corner'; M.dead = !c && !e.team; if (!e.team) $('hint').textContent = c ? 'Hold Cross for power and release, then press Shoot to head it. Pass plays it short.' : 'Push left or right to aim. Hold Shoot, slide your thumb to curl it round the wall.'; if (!c) say('Free kick', '', 1, 1); }
    else if (e.type === 'onetwo') { buzz([10, 40, 10]); }
    else if (e.type === 'tackle') { hit('tackle', .9); if (!e.p.team && Math.random() < .35) snd.crowd('clap', .45, .15); }
    else if (e.type === 'save') { hit('glove', 1); react(e.p.team ? 'ooh' : 'clap'); swell(.7); if (M.phase === 'play' && M.shot) say(e.p.team ? 'Saved' : 'Great save', '', .8, 1); }
    else if (e.type === 'far') snd.ref('foul'), snd.crowd('ooh', .8), say('Too far out', 'Goals only count from closer in', 1.6, 1);
    else if (e.type === 'half') { snd.ref('half'); snd.crowd('clap', .9, .9); clearInput(); say('Half time', M.score.join('-'), 1.9); }
    else if (e.type === 'second') { buf = []; if (state === 'play') { state = 'pause'; clearInput(); $('halft').textContent = `Half time: ${M.score.join('-')}`; fillStats($('hstats')); show('half'); wake(0); } }
    else if (e.type === 'whistle') { snd.ref(e.kick ? 'kick' : 'go'); if (e.kick) swell(.6); }
    else if (e.type === 'goal') { snd.ref('goal'); hit('net', clamp(.5 + hyp(M.b.vx, M.b.vz) * .03, .6, 1)); shotAt = null; if (e.team) { snd.crowd('aww'); snd.crowd('away', 1, .25); swell(.35); } else { snd.crowd('goal'); swell(1.6); } shake = .5; const own = e.p.team !== e.team; celebrate = 0; pend = cfg.replay && !tasks ? 1 : 0; if (!e.team) did('Goal'); if (!e.team && !own) { const w = M.on[e.p.role], f = M.f, h = M.sh; M.tally.push(w); M.crew[w].goals++; if (w >= M.n) f.subGoals++; if (h && h.p === e.p) { if (h.how === 'head') f.heads++; if (h.how === 'volley') f.volleys++; if (h.curl) f.curls++; if (h.dead) f.sets++; } } M.sh = null; M.dead = false; say(e.team ? `${rival.name} score` : 'Goal!', own ? 'Own goal' : nameOf(e.p), 2.8); buzz(e.team ? 60 : [60, 50, 140]); }
    else if (e.type === 'foul') { snd.ref(e.pen ? 'pen' : 'foul'); snd.crowd(e.p.team ? e.pen ? 'goal' : 'boo' : 'boo', e.p.team ? .8 : .35, .3); swell(.6); if (!e.set) say(e.pen ? 'Penalty!' : 'Foul', e.pen ? (e.p.team ? 'You take it' : `${rival.name} take it`) : '', 1.4, !e.pen); }
    else if (e.type === 'pen') { M.dead = !e.team && !e.so; snd.ref('go'); clearInput(); $('hint').textContent = e.team ? 'Push left or right to dive as he kicks. He opens his body towards his corner.' : 'Push left or right to aim, hold Shoot for power, release'; }
    else if (e.type === 'penres') { const g = e.res === 'goal'; const joy = g === !e.team; swell(joy ? 1.4 : .5); snd.crowd(joy ? 'goal' : e.team ? 'aww' : 'ooh'); if (e.res === 'save') hit('glove'); else if (g) hit('net'); say(g ? 'Goal!' : e.res === 'save' ? (e.team ? 'You saved it!' : 'Saved') : 'Missed', '', 1.3); buzz(40); }
    else if (e.type === 'end') { snd.ref('end'); const lead = M.so ? (M.so.win ? -1 : 1) : M.score[0] - M.score[1]; snd.crowd(lead > 0 ? 'goal' : lead ? 'aww' : 'clap', 1, .9); if (lead > 0) swell(1.4); setTimeout(() => state === 'play' && M.phase === 'over' && over(), 1700); say(M.so ? (M.so.win ? `${rival.name} win` : 'You win!') : 'Full time', '', 1.7); }
  }
  M.ev.length = 0;
}

// ---------- drawing ----------
const look = new THREE.Vector3(), want = new THREE.Vector3(), at = new THREE.Vector3(0, 0, 0), rg = $('radar').getContext('2d'); let hudKey = '', btnKey = '', lastMode = '', pend = 0, fov = 34, fkCam = null;
function hud(force) {
  const left = Math.max(0, Math.ceil((M.half === 1 ? M.length / 2 : M.length) - M.time)), k = M.score + '|' + left + M.half; if (k !== hudKey || force) { hudKey = k; $('sc').textContent = M.score.join(' - '); $('clock').textContent = (M.half === 1 ? '1st ' : '2nd ') + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); }
  const pn = M.pen, party = M.phase === 'goal', sp = M.phase === 'set' ? M.set : null, wait = M.phase === 'foul'; $('touch').classList.toggle('set', !!sp); $('touch').classList.toggle('hide', party); $('touch').classList.toggle('pen', !!pn); $('hint').classList.toggle('hide', !(pn && pn.st !== 'done' && pn.st !== 'fly' || sp && sp.team === 0 && sp.go === undefined)); $('radar').classList.toggle('hide', !!pn || party || !!sp && sp.team === 0); $('sty').classList.toggle('hide', !!pn || party); $('subgo').classList.toggle('hide', !!pn || party || M.crew.length <= M.n); $('msg').classList.toggle('up', party); $('bS').classList.toggle('hide', !!pn && pn.team === 1 || !!sp && sp.team === 1);
  const kk = M.so ? JSON.stringify(M.so.kicks) : ''; if ($('pk').dataset.k !== kk) { $('pk').dataset.k = kk; $('pk').replaceChildren(...(M.so ? M.so.kicks.map((l, t) => { const d = document.createElement('div'), n = Math.max(5, M.so.kicks[0].length, M.so.kicks[1].length); for (let i = Math.max(0, n - 8); i < n; i++) { const s = document.createElement('i'); s.className = l[i] === undefined ? '' : l[i] ? 'in' : 'out'; d.append(s); } d.className = t ? 'b' : 'a'; return d; }) : [])); }
  if (M.so) $('clock').textContent = 'Pens'; if (tasks) $('clock').textContent = 'Practice';
  const who = M.ctrl && !pn && !sp && !party && state !== 'menu' ? nameOf(M.ctrl) : ''; if ($('who').textContent !== who) $('who').textContent = who;
  const att = pn ? pn.team === 0 : sp ? sp.team === 0 : M.owner ? M.owner.team === 0 : M.last === 0; if (att !== btnKey) { btnKey = att; $('bP').textContent = att ? 'Pass' : 'Switch'; $('bK').textContent = att ? 'Skill' : 'Keeper'; $('bS').textContent = att ? 'Shoot' : 'Tackle'; }
  if (att) { const l = held.bS !== null && slid || usePad && pad()?.curl ? 'Curl' : sp && sp.kind === 'corner' ? 'Cross' : 'Shoot'; if ($('bS').textContent !== l) $('bS').textContent = l; }
  const hide = !!pn || !!sp || wait, lp = M.lastPass, two = !!M.oneTwo || !!(lp && M.time - lp.t < M.tap && !M.owner); if ($('bK').classList.contains('hide') !== hide) { $('bK').classList.toggle('hide', hide); if (hide) press('bK', null); rects = null; }
  const away = hide || !att; if ($('bT').classList.contains('hide') !== away) { for (const i of ['bT', 'bC']) { $(i).classList.toggle('hide', away); if (away) press(i, null); } rects = null; }
  $('bP').classList.toggle('two', two); if (att && !pn) { const l = two ? 'One-two' : 'Pass'; if ($('bP').textContent !== l) $('bP').textContent = l; }
  rg.clearRect(0, 0, 264, 168); rg.fillStyle = 'rgba(27,20,48,.6)'; rg.fillRect(0, 0, 264, 168); rg.strokeStyle = 'rgba(255,247,234,.5)'; rg.lineWidth = 2; rg.strokeRect(1, 1, 262, 166); rg.beginPath(); rg.moveTo(132, 0); rg.lineTo(132, 168); rg.stroke();
  const F = turnOf(false), X = x => 132 + x * F / HL * 124, Y = z => 84 + z * F / HW * 76, dot = (x, z, r, c) => { rg.fillStyle = c; rg.beginPath(); rg.arc(X(x), Y(z), r, 0, 7); rg.fill(); if (r === 7) { rg.strokeStyle = 'rgba(255,247,234,.75)'; rg.lineWidth = 1.5; rg.stroke(); } };
  for (const p of M.P) { if (p === M.ctrl) dot(p.x, p.z, 10, '#fff'); dot(p.x, p.z, 7, worn[p.team].shirt); } dot(M.b.x, M.b.z, 5, '#fff');
}
// The rules always have your team attack to the right. In the second half the picture and the stick are turned half a circle, so the teams have changed ends.
// Everything below draws in turned coordinates: F is 1 or -1, and L gives a position in the picture
const turnOf = rep => rep ? rp.clip.turn : cer || rooming || posing || walk || M.half !== 2 ? 1 : -1;
function draw(dt, a, V = M) {
  const b = V.b, rep = V !== M, F = turnOf(rep), Fa = F < 0 ? Math.PI : 0, L = (p, q) => (p + (q - p) * a) * F;
  V.P.forEach((p, i) => {
    const x = L(p.px, p.x), z = L(p.pz, p.z), body = bodies[i], party = cer && !p.team || V.phase === 'goal' && p.team === V.scorer.team || V.phase === 'over' && state === 'play' && V.score[p.team] > V.score[1 - p.team];
    body.root.position.set(x, 0, z); body.root.rotation.y = -p.face - Fa;
    body.apply(animate(men[i], p, dt, tm, { look: Math.atan2(b.z - p.z, b.x - p.x) - p.face, hold: p.role === 0 && V.owner === p, calm: posing || !!walk || !!cer, party, lift: cer && i === 4 ? cer.up : undefined, scorer: party && p === V.scorer }));
  });
  const bx = L(b.px, b.x), by = L(b.py, b.y) * F, bz = L(b.pz, b.z); const d = hyp(bx - ball.position.x, bz - ball.position.z);
  if (d > 1e-4 && d < 3) { const ax = new THREE.Vector3(bz - ball.position.z, 0, -(bx - ball.position.x)).normalize(); ball.rotateOnWorldAxis(ax, d / (R * 1.25)); }
  ball.position.set(bx, by + R * .25, bz);
  if (hyp(b.vx, b.vz) > 14 && !V.owner) tp.unshift([bx, by, bz]); else tp.pop(); tp.length = Math.min(tp.length, TR); trail.forEach((t, i) => { t.visible = !!tp[i]; if (tp[i]) { t.position.set(...tp[i]); t.scale.setScalar(1 - i / TR); } });
  const c = state !== 'play' && state !== 'pause' || rep || walk || V.phase === 'goal' || V.phase === 'over' ? null : M.ctrl; ring.visible = arrow.visible = !!c; bars.forEach(s => s.visible = !!c && !((M.pen || M.phase === 'set') && !M.charge));
  const o = V.owner; opp.visible = !!o && o.team === 1 && !!c; if (opp.visible) opp.position.set(L(o.px, o.x), .03, L(o.pz, o.z));
  let nm = null; const inp = c ? input() : null;
  if (c) {
    const x = L(c.px, c.x), z = L(c.pz, c.z); ring.position.set(x, .035, z); arrow.position.set(x, .035, z); arrow.rotation.z = -c.face - Fa;
    const ch = M.charge, f = ch || c.stam, w = ch ? 1.3 : .9; bars[0].position.set(x, 2.25, z); bars[0].scale.set(w + .08, .2, 1); bars[1].position.set(x, 2.25, z); bars[1].center.set(.5 / Math.max(f, .02), .5); bars[1].scale.set(w * Math.max(f, .02), .12, 1); bars[1].material.color.set(ch > .92 ? 0xff2e2e : ch ? 0xff9b3c : c.stam < .25 ? 0xff7a6a : 0x8ff0c0);
    if (M.owner === c) { const m = hyp(inp.x, inp.z); nm = m > .25 ? M.pickMate(c, inp.x / m, inp.z / m) : M.pickMate(c, Math.cos(c.face), Math.sin(c.face)); }
  }
  if (c && V.phase === 'set') { arrow.visible = M.set.team === 0; const m = hyp(inp.x, inp.z); if (m > .2) arrow.rotation.z = -Math.atan2(inp.z, inp.x) - Fa; }
  if (M.pen) arrow.visible = M.pen.team === 0; if (arrow.visible && M.pen && M.pen.st === 'aim') arrow.rotation.z = -Math.atan2(clamp(inp.x, -1, 1) * .5, 1) - Fa;
  const tg = c && !M.owner && M.last === 0 && V.phase === 'play' && M.target && M.target.team === 0 && (M.slip || M.long) ? M.meet(M.target) : null; drop.visible = !!tg; if (tg) { drop.position.set(tg.x, .032, tg.z); drop.scale.setScalar(1 + Math.sin(tm * 9) * .12); }      // where a through ball or long ball can be met
  next.visible = !!nm; if (nm) next.position.set(L(nm.px, nm.x), .03, L(nm.pz, nm.z));
  // cameras
  if (V.phase === 'set' && M.set.kind === 'fk') fkCam = { t: .85, x: b.x * F, z: b.z * F, d: (M.set.team ? -1 : 1) * F }; else if (fkCam && ((fkCam.t -= dt) < 0 || V.phase === 'goal' || rep)) fkCam = null;
  const mode = cer ? 'cer' : rooming ? 'room' : posing ? 'pose' : walk ? 'walk' : rep ? 'rep' + rp.cam : V.phase === 'pen' ? 'pen' + M.pen.team + M.pen.st.replace(/run|fly|done/, 'aim') : state === 'menu' ? 'show' + Math.floor(tm / 11) % 3 : V.phase === 'goal' && celebrate > .7 ? 'hero' : fkCam ? 'fk' : 'tv', cut = mode !== lastMode; lastMode = mode;
  let f = 34; const px = cam.position;
  if (mode === 'cer') { const a = clamp(cer.t / 9, 0, 1); px.set(Math.sin(cer.t * .16) * 2.4, 1.35 + a * .5, 7.4 - a * .8); look.set(0, 1.45, 0); f = 34; }
  else if (mode === 'room') { px.set(0, 1.75, 4.5 / (Math.tan(.279) * W / H)); look.set(0, 1.12, 0); f = 32; }
  else if (mode === 'pose') { const a = W / H, d = 5.6 / (Math.tan(.279) * a) + 1.5; px.set(-1.7, 1.75, d); look.set(-1.7, 1.02, 0); f = 32; }
  else if (mode === 'walk') { const t = walk.t; px.set(4.2 - t * .5, 1.5 + t * .12, 2.6 + t * .75); look.set(-.2, 1.25, -5.5 + t * 1.2); f = 40; }
  else if (mode.startsWith('show')) {                  // behind the menu: three slow shots, with the ball on the free right side of the screen
    want.set(bx * .8, .9, bz * .7); cut ? at.copy(want) : at.lerp(want, Math.min(1, dt * 1.6)); const k = +mode[4], u = tm % 11, a = k ? .9 + u * .035 : 0;
    if (k === 0) px.set(at.x * .8 + 3 - u * .25, 3.2, HW + 2.6); else if (k === 1) px.set(at.x + Math.sin(a) * 20, 8.5, at.z + Math.cos(a) * 20); else px.set(HL - 1 - u * .3, 5.4, HW * .72);
    const dx = at.x - px.x, dz = at.z - px.z, d = hyp(dx, dz) || 1, off = d * .27; look.set(at.x + dz / d * off, at.y, at.z - dx / d * off); f = 36;
  }
  else if (mode === 'fk') { const a = Math.atan2(-fkCam.z, fkCam.d * HL - fkCam.x); px.set(fkCam.x - Math.cos(a) * 6.2 - Math.sin(a) * 1.1, 2.7, fkCam.z - Math.sin(a) * 6.2 + Math.cos(a) * 1.1); look.set(fkCam.d * HL, 1, 0); f = 40; }
  else if (mode === 'tv') {
    const big = HL - 23, z = [.7, 1, 1.28][cfg.cam] * (1 - big * .002), end = clamp((Math.abs(bx) - 9 - big) / 9, 0, 1), lead = V.phase === 'play' ? clamp(b.vx * F * .22, -3, 3) : 0, lim = [19, 15.5, 12][cfg.cam] + big * 1.05;
    f = 34 - end * 5; want.set(clamp(bx + lead, -lim, lim), 0, clamp(bz * [.8, .55, .4][cfg.cam], -8 - big * .55, 8 + big * .55)); cut ? at.copy(want) : at.lerp(want, Math.min(1, dt * 3.2));
    shake = Math.max(0, shake - dt); const q = shake * .5; px.set(at.x * .93 + (Math.random() - .5) * q, 15.5 * z + (Math.random() - .5) * q, at.z * .72 + 25 * z); look.set(at.x, 0, at.z + .6);
  } else if (mode === 'hero') {                        // close on the scorer
    const w = V.scorer, x = L(w.px, w.x), z = L(w.pz, w.z); const near = z > 5 ? -1 : 1; want.set(x + 1.5 * w.dir * F, 1.6, z + near * 6.6); cut ? px.copy(want) : px.lerp(want, Math.min(1, dt * 4)); look.set(x, 1.75, z); f = 32;
  } else if (mode.startsWith('pen')) {                 // behind the taker
    const d = M.pen.dir * F; px.set(d * (HL - SPOT - 6.8), 2.9, d * 1.5); look.set(d * HL, .95, 0); f = 38 - Math.min(1, M.pen.st === 'aim' ? 0 : 1) * 4;
  } else {
    const s = rp.clip.side * F, near = clamp((rp.t - rp.clip.goal + 90) / 60, 0, 1);
    if (rp.cam === 0) { px.set(s * (HL + 3.4), 3.6, 4.6); want.set(bx, .7, bz); f = 46 - near * 12; }                       // behind the net
    else if (rp.cam === 1) { want.set(bx, .7, bz); const q = new THREE.Vector3(clamp(bx - s * 3, 3 - HL, HL - 3), 3.4 - near, HW + 3.5); cut ? px.copy(q) : px.lerp(q, Math.min(1, dt * 2.5)); f = 36 - near * 14; }   // touchline zoom
    else { want.set(bx + s * 2, .8, bz * .8); const q = new THREE.Vector3(bx - s * 8, 3.4, bz + (bz > 0 ? -2.5 : 2.5)); if (cut) px.copy(q); else if (rp.t < rp.clip.goal - 25) px.lerp(q, Math.min(1, dt * 4)); f = 42 - near * 6; }                       // chasing the attack
    cut ? look.copy(want) : look.lerp(want, Math.min(1, dt * 9));
  }
  fov = cut ? f : fov + (f - fov) * Math.min(1, dt * 3); if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.lookAt(look);
  arena.time.value = tm; arena.hype.value = hype; arena.tick(dt, F > 0 ? b : { ...b, x: -b.x, z: -b.z, vx: -b.vx, vz: -b.vz }); hype = Math.max(0, hype - dt * .5); snd.tick({ dt, play: state === 'play', hush: state === 'pause', walk: !!walk, live: M.phase === 'play', empty: !!tasks, hype, mood: clamp(.45 + (M.score[0] - M.score[1]) * .2, 0, 1), near: state === 'play' && M.phase === 'play' ? clamp((b.x / HL - .35) / .65, 0, 1) : 0 });
  arena.mirror(cam); ren.render(scene, cam);
}
function replayGoal() {                                // the clip runs from about 2.7 s before the goal until just after it
  const from = buf.length - Math.round(celebrate * 60), s = Math.max(0, from - CLIP), clip = { f: buf.slice(s, from + 40), goal: from - s, side: M.conceder ? 1 : -1, turn: turnOf(false), cam: clips.length % 3 };
  if (clip.f.length < 60) return; clips.push(clip); play(clip, () => { M.pt = Math.min(M.pt, .1); });
}
function pose() {                                      // the squad lines up beside the editor
  M.P.forEach((p, i) => { const on = !p.team; p.x = p.px = on ? [3, 0, 1, 4, 5, 2, 6][i] * .68 - .1 : 0; p.z = p.pz = on ? 0 : -40; p.face = Math.PI / 2 + (on ? Math.sin(tm * .9 + i * .3) * .5 : 0); p.vx = p.vz = 0; p.kick = p.slide = p.down = p.dive = p.skill = p.trip = 0; });
  M.owner = null; Object.assign(M.b, { x: 1.9, px: 1.9, z: 1.1, pz: 1.1, y: R, py: R, vx: 0, vy: 0, vz: 0 });
}
let padWas = {}, padT = 0;
function padMenu() {                                   // a gamepad also works the menus
  const g = pad(); if (!g) { if (usePad) { usePad = false; $('touch').style.visibility = ''; } return; } if (g.any && !usePad) { usePad = true; $('touch').style.visibility = 'hidden'; } const hit = k => g[k] && !padWas[k], was = padWas; padWas = { ...g };
  if (cer) { if (hit('pass') || hit('start')) endCeremony(); return; }
  if (rp || walk) { if (hit('pass') || hit('start')) rp ? rp.skip = true : walk.t = 99; return; }
  if (state === 'play') { if (hit('start')) pause(); return; } if (state === 'pause' && hit('start')) return resume();
  const m = Math.abs(g.x) > .5 || Math.abs(g.z) > .5; if (m && performance.now() > padT) { focusMove(Math.abs(g.x) > Math.abs(g.z) ? Math.sign(g.x) : 0, Math.abs(g.z) >= Math.abs(g.x) ? Math.sign(g.z) : 0, turned); padT = performance.now() + 210; } if (!m) padT = 0; if (hit('pass')) { document.activeElement?.closest?.('.sheet:not(.hide)') ? document.activeElement.click() : focusMove(0, 1, turned); }
}
let slow = 0, n = 0, curtain = true, warm = 0;         // curtain: while the opening plays, only the first frames are drawn, so that it runs smoothly
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - prev) / 1000, dt = Math.min(.05, raw || .016); prev = t; if (window.__c5.stop || curtain && ++warm > 3) return; padMenu();
  if (rp && state !== 'pause') { tm += dt; acc = 0; return runReplay(dt); }
  if (walk && state !== 'pause') { tm += dt; acc = 0; return walkOut(dt); }
  if (cer) { tm += dt; return ceremonyStep(dt); }
  if (rooming) { tm += dt; return roomStep(dt); }
  if (posing) { tm += dt; pose(); return draw(dt, 1); }
  if (state !== 'pause') { tm += dt; acc += dt; const i = state === 'play' ? input() : undefined; while (acc >= 1 / 60) { acc -= 1 / 60; M.step(1 / 60, i); if (state === 'play') { const o = M.owner; if (o && o.role && M.phase === 'play' && (ranOn += hyp(o.vx, o.vz) / 60) > 2) { ranOn = 0; hit('touch', clamp(hyp(o.vx, o.vz) * .055, .15, .45)); } record(); } events(); } }
  if (state === 'play' && M.phase === 'goal') { celebrate += dt; if (pend && celebrate > 2.3) { pend = 0; replayGoal(); } }
  if (msgT > 0 && state !== 'pause' && (msgT -= dt) <= 0) $('msg').classList.remove('on');
  if (state === 'play' && raw < .2) { slow += raw; if (++n === 90) { if (slow / n > 1 / 45 && (quality > 1 || arena.wet)) { mirrorOk ? mirrorOk = false : quality = Math.max(1, quality - .35); resize(); } slow = n = 0; } }   // if the phone struggles, drop the reflections first, then resolution
  if (state !== 'menu' && !laying) hud(); draw(dt, acc * 60);
}
addEventListener('resize', resize); window.__c5 = { snd, turnOf, ball, lineup, bestTeam, manScreen, Tac, change, ceremony, trophyRoom, get cer() { return cer; }, get glory() { return glory; }, Mk, market, Car, seasonScreen, squad2, get walk() { return walk; }, get sky() { return sky; }, weather: w => arena.weather(w), get arena() { return arena; }, setSide, bodies, scene, cam, ren, cfg, save, cupScreen, Cup, get tie() { return tie; }, get rp() { return rp; }, runReplay, replayGoal, record, set celebrate(v) { celebrate = v; }, clearInput, get M() { return M; }, draw, hud, events, start, over, input, set state(s) { state = s; }, get state() { return state; } };
setSide(SIDE); dress(RIVALS[1 + Math.floor(Math.random() * 7)]); menu(); setStyle(); resize(); requestAnimationFrame(frame); Promise.all(['800 40px', '600 40px'].map(f => document.fonts.load(f + ' "Barlow Condensed"'))).then(() => dress(), () => {}).then(() => setTimeout(() => reveal(() => { curtain = false; audio(); }), 60));
