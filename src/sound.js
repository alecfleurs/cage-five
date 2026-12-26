// Plays the sounds made by tools/sounds.py. Three buses (ball and whistle, crowd, music) into one limiter.
import IDX from './snd/index.json'; import fxUrl from './snd/fx.ogg?url'; import crowdUrl from './snd/crowd.ogg?url'; import musicUrl from './snd/music.ogg?url';
const VARY = { pass: 3, shot: 3, touch: 3, bounce: 3, long: 2, head: 2, wall: 2, post: 2, glove: 2, slide: 2, tackle: 2, net: 2 }, GAIN = { touch: .8, slide: .8, tap: .6, ok: .5, win: .7 };
// what the referee blows: sound, delay in seconds, level
export const REF = { kick: [['wmid', 0, .8]], go: [['wshort', .3, .6]], foul: [['wsharp', 0, 1]], pen: [['wsharp', 0, 1], ['wlong', .42, .9]], corner: [['wmid', 0, .7]], goal: [['wlong', .3, .75]], half: [['wshort', 0, .9], ['wlong', .34, .95]], end: [['wshort', 0, .9], ['wshort', .34, .9], ['wlong', .68, 1]] };
export function makeSound(cfg) {
  let ac, out, duck, bus = {}, buf = {}, bed = {}, song = null, low, chant = null, nextChant = 0, lastTune = -1, rainOn = false, rain = null, quiet = 0, lastCrowd = {}; const log = [];
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; }, VOL = [0, .45, 1];
  function boot() {
    ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); const lim = ac.createDynamicsCompressor(); lim.threshold.value = -7; lim.knee.value = 5; lim.ratio.value = 14; lim.attack.value = .002; lim.release.value = .16; lim.connect(ac.destination);
    out = gain(cfg.mute ? 0 : 1, lim); bus.fx = gain(.95, out); duck = gain(1, out); bus.crowd = gain(VOL[cfg.crd], duck); low = ac.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 16000; low.Q.value = .4; low.connect(out); bus.music = gain(0, low);
    for (const [k, u] of [['fx', fxUrl], ['music', musicUrl], ['crowd', crowdUrl]]) fetch(u).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).then(b => { buf[k] = b; if (k === 'crowd') for (const n of ['murmur', 'roar']) { const g = gain(0, bus.crowd); loop('crowd', n, g); bed[n] = g; } }).catch(() => {});
  }
  function loop(file, name, to, from = 0) { const [at, d] = IDX[file][name], s = ac.createBufferSource(); s.buffer = buf[file]; s.loop = true; s.loopStart = at; s.loopEnd = at + d; s.connect(to); s.start(0, at + from); return s; }
  function shot(file, name, v, { at = 0, pan = 0, rate = 1 } = {}) {
    if (!ac || !buf[file] || ac.state !== 'running' || cfg.mute) return null; const [t0, d] = IDX[file][name], s = ac.createBufferSource(), g = gain(v, bus[file]); s.buffer = buf[file]; s.playbackRate.value = rate; let tail = s;
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; s.connect(p); tail = p; } tail.connect(g); s.start(ac.currentTime + at, t0, d); s.onended = () => g.disconnect(); return { s, g, end: ac.currentTime + at + d };
  }
  const hushChant = (t = .25) => { if (chant && ac.currentTime < chant.end) { chant.g.gain.setTargetAtTime(0, ac.currentTime, t); chant.s.stop(ac.currentTime + t * 5); } chant = null; nextChant = Math.max(nextChant, ac ? ac.currentTime + 6 : 0); };
  const S = {
    log, get state() { return ac?.state; }, get ready() { return Object.keys(buf).length; }, get levels() { return ac && { music: bus.music.gain.value, crowd: bus.crowd.gain.value, murmur: bed.murmur?.gain.value, roar: bed.roar?.gain.value, chant: !!chant && ac.currentTime < chant.end }; },
    wake() { try { if (!ac) boot(); if (!document.hidden && ac.state !== 'running' && !cfg.mute) ac.resume?.().catch?.(() => {}); if (cfg.mute && ac.state === 'running') ac.suspend(); out.gain.value = cfg.mute ? 0 : 1; bus.crowd.gain.setTargetAtTime(VOL[cfg.crd], ac.currentTime, .1); } catch { ac = ac || null; } },
    sleep() { ac?.suspend?.(); },
    fx(name, v = 1, o = {}) { const n = VARY[name]; log.push(name); if (log.length > 60) log.shift(); return shot('fx', n ? name + Math.floor(Math.random() * n) : name, v * (GAIN[name] || 1), n ? { ...o, rate: (o.rate || 1) * (.95 + Math.random() * .1) } : o); },
    ref(what) { for (const [n, at, v] of REF[what]) S.fx(n, v, { at }); log.push('ref:' + what); if (ac && duck) { const t = ac.currentTime + REF[what][0][1]; duck.gain.setTargetAtTime(.55, t, .03); duck.gain.setTargetAtTime(1, t + .35, .3); } },      // the crowd steps back for a moment, so the whistle is always heard
    crowd(name, v = 1, at = 0) {                      // one reaction at a time per kind; big ones end the singing
      if (!ac) return; const t = ac.currentTime; if (t - (lastCrowd[name] ?? -9) < 1.6) return; lastCrowd[name] = t; log.push('crowd:' + name); if (['goal', 'aww', 'ooh', 'boo'].includes(name)) hushChant(); shot('crowd', name, v, { at, rate: .97 + Math.random() * .06 });
    },
    rain(on) { rainOn = on; if (!on && rain) { rain.stop(); rain = null; } },
    tick(q) {                                         // called every frame with what is going on
      if (!ac || ac.state !== 'running') return; const t = ac.currentTime, to = (p, v, k) => p.setTargetAtTime(v, t, k);
      if (rainOn && !rain) { const n = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2600; rain = ac.createBufferSource(); rain.buffer = n; rain.loop = true; rain.connect(f); f.connect(gain(.018, bus.fx)); rain.start(); }
      if (bed.murmur) { const h = Math.min(1, q.hype), k = q.empty ? .3 : 1; to(bed.murmur.gain, (q.play ? .75 : q.hush ? .2 : .16) * k, .25); to(bed.roar.gain, q.play || q.hype > .5 ? (Math.max(h ** 1.4 * .9, q.near * .34 * (.6 + q.mood * .6)) + (q.walk ? .25 : 0)) * k : 0, h > .6 ? .12 : .45); }
      const m = q.play ? 0 : VOL[cfg.mus] * (q.hush ? .3 : .55); to(bus.music.gain, m, q.play ? .35 : .5); to(low.frequency, q.hush ? 900 : 16000, .3);
      if (m && !song && buf.music) song = loop('music', 'music', bus.music, quiet ? Math.floor(Math.random() * 4) * IDX.music.music[1] / 4 : 0); quiet = m ? Math.max(quiet, song ? 1 : 0) && 1 : quiet + (song ? q.dt : 0); if (!m && song && quiet > 4) { song.stop(); song = null; }
      if (q.play && q.live && !q.empty && buf.crowd && cfg.crd && t > nextChant && q.hype < .7) {
        if (!nextChant) { nextChant = t + 4; return; } let n = Math.floor(Math.random() * 4); if (n === lastTune) n = (n + 1) % 4; lastTune = n; chant = shot('crowd', 'chant' + n, .34 + q.mood * .34); if (chant) { log.push('chant' + n); nextChant = chant.end + 3 + Math.random() * 9 * (1.4 - q.mood); }
      }
      if (!q.play && chant) hushChant(.4);
    },
  }; return S;
}
