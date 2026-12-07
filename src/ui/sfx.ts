// Sons de interface sintetizados (sem arquivos): foco, confirmar, voltar, trocar aba.
let ctx: AudioContext | null = null;
let volume = 0.5;
let last = 0;

function ac() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function setUiVolume(v: number) {
  volume = v;
}

function tone(freqs: number[], dur: number, type: OscillatorType, gain: number, delay = 0) {
  if (volume <= 0) return;
  const a = ac();
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 4200;
  o.type = type;
  o.frequency.setValueAtTime(freqs[0], t);
  if (freqs[1]) o.frequency.exponentialRampToValueAtTime(freqs[1], t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain * volume, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  hover() {
    const now = performance.now();
    if (now - last < 45) return;
    last = now;
    tone([1900, 2300], 0.045, 'triangle', 0.05);
  },
  select() {
    tone([520, 880], 0.09, 'triangle', 0.12);
    tone([880, 1320], 0.11, 'sine', 0.08, 0.05);
  },
  back() {
    tone([700, 380], 0.12, 'triangle', 0.1);
  },
  tab() {
    tone([1200, 1600], 0.06, 'square', 0.035);
  },
  confirm() {
    tone([440, 660], 0.12, 'sawtooth', 0.06);
    tone([660, 990], 0.18, 'triangle', 0.1, 0.08);
    tone([990, 1320], 0.25, 'sine', 0.08, 0.16);
  },
};
