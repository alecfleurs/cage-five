// Gamepad, crowd chants, weather sound and saving a goal as a video.
export function pad() {
  const g = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected && p.buttons.length > 8); if (!g) return null; const b = i => !!g.buttons[i]?.pressed, x = g.axes[0] || 0, y = g.axes[1] || 0, d = Math.hypot(x, y), k = d > .2 ? Math.min(1, (d - .2) / .7) / d : 0;
  let ax = x * k, ay = y * k; if (b(14)) ax = -1; if (b(15)) ax = 1; if (b(12)) ay = -1; if (b(13)) ay = 1;
  return { x: ax, z: ay, pass: b(0), shoot: b(1), skill: b(3), sprint: b(5) || b(7), curl: b(6), through: b(4), cross: b(2), start: b(9), any: d > .3 || g.buttons.some(q => q.pressed) };
}
// move the focus to the nearest button in a direction, so menus work with a gamepad, a keyboard or a TV remote
export function focusMove(dx, dy, turned) {
  const s = document.querySelector('.sheet:not(.hide)'); if (!s) return; const all = [...s.querySelectorAll('button,input')].filter(e => e.offsetParent && !e.disabled), cur = all.includes(document.activeElement) ? document.activeElement : null; if (!cur) return (s.querySelector('.go:not(.hide)') || all[0])?.focus();
  const at = e => { const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return turned ? [y, -x] : [x, y]; }, [cx, cy] = at(cur); let best = null, bd = 1e9;
  for (const e of all) if (e !== cur) { const [x, y] = at(e), a = (x - cx) * dx + (y - cy) * dy, o = Math.abs((x - cx) * dy) + Math.abs((y - cy) * dx); if (a > 6) { const d = a + o * 2.2; if (d < bd) { bd = d; best = e; } } } best?.focus(); best?.scrollIntoView({ block: 'nearest' });
}

// the crowd sings: invented five-note tunes on a rough choir, claps, and a groan for near misses
export function makeCrowd(ac, out, noise) {
  const bus = ac.createGain(); bus.gain.value = 1; bus.connect(out); let next = ac.currentTime + 5, rain = null;
  const voice = (f, t, d, v) => { const g = ac.createGain(), a = ac.createBiquadFilter(), b = ac.createBiquadFilter(); a.type = b.type = 'bandpass'; a.frequency.value = 480; a.Q.value = 2.2; b.frequency.value = 900; b.Q.value = 3; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .09); g.gain.setValueAtTime(v, t + d * .72); g.gain.linearRampToValueAtTime(0, t + d); a.connect(g); b.connect(g); g.connect(bus); for (const c of [-22, -9, 6, 17, 31]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * .985, t + d); o.detune.value = c + (Math.random() - .5) * 12; o.connect(a); o.connect(b); o.start(t); o.stop(t + d + .05); } };
  const clap = (t, v) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = .8; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + .11); s.connect(f).connect(g).connect(bus); s.start(t, Math.random() * 2); s.stop(t + .13); };
  const T = [[0, 4, 7, 4, 0], [7, 7, 5, 4, 0], [0, 0, 4, 5, 4], [4, 2, 0, 2, 4]], R = [[0, .5, 1, 1.5, 2], [0, .25, .5, 1, 1.5], [0, .75, 1, 1.5, 2]];
  return {
    groan() { const t = ac.currentTime; voice(196, t, 1.1, .05); voice(147, t + .05, 1.2, .05); next = Math.max(next, t + 4); },
    tick(mood) {                                      // mood 0..1: how well it goes for the home crowd
      const t = ac.currentTime; if (t < next) return; const beat = .36 - mood * .06, tune = T[Math.floor(Math.random() * T.length)], v = .016 + mood * .022;
      if (Math.random() < .45) { const r = R[Math.floor(Math.random() * 3)]; for (let k = 0; k < 3; k++) for (const q of r) clap(t + .1 + (k * 3 + q) * beat * 1.4, .05 + mood * .05); next = t + 9 * beat * 1.4 + 5 + Math.random() * 7; }
      else { for (let k = 0; k < 2; k++) tune.forEach((n, i) => { const at = t + .1 + (k * 6 + i) * beat * 1.5; voice(165 * 2 ** (n / 12), at, beat * (i === 4 ? 2.6 : 1.45), v); clap(at, .025); }); next = t + 12 * beat * 1.5 + 5 + Math.random() * 8; }
    },
    weather(on) { if (!!rain === on) return; if (!on) { rain.stop(); rain = null; return; } rain = ac.createBufferSource(); const f = ac.createBiquadFilter(), g = ac.createGain(); rain.buffer = noise; rain.loop = true; f.type = 'highpass'; f.frequency.value = 2600; g.gain.value = .022; rain.connect(f).connect(g).connect(bus); rain.start(); },
    hush() { next = ac.currentTime + 3; },
  };
}

// records what a drawing function paints on a 2D canvas; resolves to a video file
export function recorder(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const type = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported?.(t)); if (!type || !c.captureStream) return null;
  const g = c.getContext('2d'); g.fillRect(0, 0, w, h); const m = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 7e6 }), parts = []; m.ondataavailable = e => e.data.size && parts.push(e.data); m.start(500);
  return { c, g, stop: () => new Promise(ok => { m.onstop = () => { const t = type.split(';')[0]; ok(new File(parts, 'kick-off-goal.' + (t.includes('mp4') ? 'mp4' : 'webm'), { type: t })); }; m.stop(); }) };
}
