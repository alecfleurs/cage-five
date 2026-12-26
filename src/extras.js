// Gamepad and saving a goal as a video.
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

// records what a drawing function paints on a 2D canvas; resolves to a video file
export function recorder(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const type = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported?.(t)); if (!type || !c.captureStream) return null;
  const g = c.getContext('2d'); g.fillRect(0, 0, w, h); const m = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 7e6 }), parts = []; m.ondataavailable = e => e.data.size && parts.push(e.data); m.start(500);
  return { c, g, stop: () => new Promise(ok => { m.onstop = () => { const t = type.split(';')[0]; ok(new File(parts, 'kick-off-goal.' + (t.includes('mp4') ? 'mp4' : 'webm'), { type: t })); }; m.stop(); }) };
}
