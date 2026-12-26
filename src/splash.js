// The opening: index.html shows the ball bouncing at once, while the engine loads. reveal() then draws the logo, kicks the ball at the
// viewer and uncovers the menu. A tap skips it, and a reload in the same session only fades.
export function reveal(done) {
  const s = document.getElementById('splash'); let seen = false, over = false; try { seen = !!sessionStorage.getItem('kick-off-seen'); sessionStorage.setItem('kick-off-seen', '1'); } catch {}
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const end = () => { if (over) return; over = true; done(); s.classList.add('out'); setTimeout(() => s.remove(), 320); };
  if (seen) return end(); s.classList.add('go'); setTimeout(end, calm ? 900 : 2350); s.addEventListener('pointerdown', end); addEventListener('keydown', end, { once: true });
}
