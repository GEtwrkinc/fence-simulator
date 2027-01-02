export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

let toastT = 0;
export function toast(text: string, kind: '' | 'bad' | 'good' = '', ms = 3200) {
  const t = $('toast'); t.textContent = text; t.className = 'on ' + kind; clearTimeout(toastT); toastT = window.setTimeout(() => (t.className = kind), ms);
}
export const sheetOpen = () => !$('sheet').hidden;
/** body is always our own markup, never player input. */
export function sheet(title: string, body: string, btns: [string, (() => void)?][], choice = false) {
  const s = $('sheet'), paper = s.querySelector<HTMLElement>('.paper')!, h2 = s.querySelector('h2')!, same = h2.textContent === title; h2.textContent = title; s.querySelector('.body')!.innerHTML = body;
  const b = s.querySelector('.btns')!; b.classList.toggle('choice', choice); b.replaceChildren(...btns.map(([label, fn]) => { const e = document.createElement('button'); e.textContent = label; e.onclick = () => { s.hidden = true; fn?.(); }; return e; }));
  s.hidden = false; if (!same) paper.scrollTop = 0; // a new sheet starts at the top
  const more = () => paper.classList.toggle('more', paper.scrollHeight - paper.scrollTop - paper.clientHeight > 24); paper.onscroll = window.onresize = more; more(); // on a phone the choices can run past the bottom edge, so say so
  s.querySelector<HTMLElement>('.cue button')!.onclick = () => paper.scrollBy({ top: paper.clientHeight * 0.7, behavior: 'smooth' });
  if (!choice) (b.firstElementChild as HTMLElement)?.focus({ preventScroll: true });
}

/** Keyboard, mouse and touch boiled down to one set of values. */
export class Input {
  keys = new Set<string>(); stick = { x: 0, y: 0 }; gas = false; brake = false;
  held = { a1: false, a2: false }; tapped = { a1: false, a2: false };
  lookX = 0; lookY = 0; lastLook = -9; onKey: (k: string) => void = () => {};
  constructor() {
    const touch = () => document.body.classList.add('touch');
    if (matchMedia('(pointer:coarse)').matches) touch();
    addEventListener('touchstart', touch, { once: true, passive: true });
    addEventListener('keydown', e => {
      if (sheetOpen() || e.ctrlKey || e.metaKey) return;
      const k = e.code; if (/^(Arrow|Space)/.test(k)) e.preventDefault();
      if (!e.repeat) { if (k === 'KeyE') this.press('a1'); if (k === 'KeyF') this.press('a2'); this.onKey(k); }
      this.keys.add(k);
    });
    addEventListener('keyup', e => { this.keys.delete(e.code); if (e.code === 'KeyE') this.held.a1 = false; if (e.code === 'KeyF') this.held.a2 = false; });
    addEventListener('blur', () => this.clear()); document.addEventListener('visibilitychange', () => this.clear());
    addEventListener('contextmenu', e => e.preventDefault());
    const hold = (id: string, on: () => void, off: () => void) => {
      const e = $(id); e.addEventListener('pointerdown', ev => { ev.preventDefault(); e.setPointerCapture(ev.pointerId); on(); });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(n, off);
    };
    hold('a1', () => this.press('a1'), () => (this.held.a1 = false)); hold('a2', () => this.press('a2'), () => (this.held.a2 = false));
    hold('bGas', () => (this.gas = true), () => (this.gas = false)); hold('bBrake', () => (this.brake = true), () => (this.brake = false));
    const st = $('stick'), knob = st.firstElementChild as HTMLElement; let id = -1;
    const move = (e: PointerEvent) => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 46, y = (e.clientY - r.top - r.height / 2) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.stick = { x, y: -y }; knob.style.transform = `translate(${x * 38}px,${y * 38}px)`; };
    st.addEventListener('pointerdown', e => { id = e.pointerId; st.setPointerCapture(id); move(e); }); st.addEventListener('pointermove', e => e.pointerId === id && move(e));
    const end = (e: PointerEvent) => { if (e.pointerId === id) { id = -1; this.stick = { x: 0, y: 0 }; knob.style.transform = ''; } };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) st.addEventListener(n, end);
    const v = $('view'); let look = -1, px = 0, py = 0;
    v.addEventListener('pointerdown', e => { if (look >= 0) return; look = e.pointerId; px = e.clientX; py = e.clientY; v.setPointerCapture(look); });
    v.addEventListener('pointermove', e => { if (e.pointerId !== look) return; this.lookX += e.clientX - px; this.lookY += e.clientY - py; px = e.clientX; py = e.clientY; this.lastLook = performance.now() / 1000; });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) v.addEventListener(n, e => { if (e.pointerId === look) look = -1; });
  }
  press(a: 'a1' | 'a2') { this.held[a] = true; this.tapped[a] = true; }
  clear() { this.keys.clear(); this.held = { a1: false, a2: false }; this.tapped = { a1: false, a2: false }; this.gas = this.brake = false; this.stick = { x: 0, y: 0 }; }
  private k(...c: string[]) { return c.some(x => this.keys.has(x)) ? 1 : 0; }
  get x() { return Math.max(-1, Math.min(1, this.stick.x + this.k('KeyD', 'ArrowRight') - this.k('KeyA', 'ArrowLeft'))); }
  get y() { return Math.max(-1, Math.min(1, this.stick.y + this.k('KeyW', 'ArrowUp') - this.k('KeyS', 'ArrowDown'))); }
  get throttle() { return Math.max(-1, Math.min(1, (this.gas ? 1 : 0) - (this.brake ? 1 : 0) + this.k('KeyW', 'ArrowUp') - this.k('KeyS', 'ArrowDown'))); }
  get run() { return this.keys.has('ShiftLeft') || Math.hypot(this.stick.x, this.stick.y) > 0.92; }
}

export class Sound {
  ctx?: AudioContext; private eng?: OscillatorNode; private engG?: GainNode; private out?: GainNode; private noise?: AudioBuffer; muted = false;
  start() {
    if (this.ctx) return; const c = (this.ctx = new AudioContext()); this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.5; this.out.connect(c.destination);
    this.eng = c.createOscillator(); this.eng.type = 'sawtooth'; this.eng.frequency.value = 38; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 210; this.engG = c.createGain(); this.engG.gain.value = 0; this.eng.connect(f).connect(this.engG).connect(this.out); this.eng.start();
    this.noise = c.createBuffer(1, c.sampleRate * 0.4, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  mute(m: boolean) { this.muted = m; if (this.out) this.out.gain.value = m ? 0 : 0.5; }
  engine(on: boolean, speed: number, gas: number) { if (!this.ctx) return; const t = this.ctx.currentTime, gear = speed % 6.5; this.engG!.gain.setTargetAtTime(on ? 0.16 + gas * 0.14 : 0, t, 0.1); this.eng!.frequency.setTargetAtTime(36 + gear * 8 + gas * 10, t, 0.12); }
  burst(freq: number, len = 0.1, vol = 0.5) { if (!this.ctx) return; const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise!; f.type = 'bandpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + len); s.connect(f).connect(g).connect(this.out!); s.start(); s.stop(c.currentTime + len); }
  /** Two notes at once, held. The air horn is a bigger, lower chord. */
  horn(big: boolean, far = 1) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, len = big ? 0.95 : 0.38, g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = big ? 1500 : 1900; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime((big ? 0.3 : 0.17) * far, t + 0.03); g.gain.setValueAtTime((big ? 0.3 : 0.17) * far, t + len - 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + len); f.connect(g).connect(this.out!); for (const q of big ? [185, 233, 277, 370] : [392, 494]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = q; if (big) { o.frequency.setValueAtTime(q * 0.94, t); o.frequency.linearRampToValueAtTime(q, t + 0.09); } o.connect(f); o.start(t); o.stop(t + len + 0.02); } }
  tone(freqs: number[], step = 0.11, type: OscillatorType = 'triangle') { if (!this.ctx) return; const c = this.ctx; freqs.forEach((q, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * step; o.type = type; o.frequency.value = q; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + step * 1.6); o.connect(g).connect(this.out!); o.start(t); o.stop(t + step * 1.7); }); }
}
