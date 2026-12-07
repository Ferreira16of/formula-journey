// Áudio sintetizado da corrida: motores por RPM, pneus, vento, chuva, impactos e público.

let ctx: AudioContext | null = null;
function audio() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function noiseBuffer(ac: AudioContext, seconds = 2, pink = false) {
  const len = ac.sampleRate * seconds;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0,
    b1 = 0,
    b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (pink) {
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    } else d[i] = w;
  }
  return buf;
}

function distortionCurve(amount: number) {
  const n = 1024;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    c[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return c;
}

export class EngineVoice {
  out: GainNode;
  private osc1: OscillatorNode;
  private osc2: OscillatorNode;
  private sub: OscillatorNode;
  private g1: GainNode;
  private g2: GainNode;
  private gs: GainNode;
  private noiseGain: GainNode;
  private noiseFilter: BiquadFilterNode;
  private filter: BiquadFilterNode;
  private shaper: WaveShaperNode;
  private master: GainNode;
  private cyl: number;
  private twoStroke: boolean;
  panner: PannerNode | null;
  private src: AudioBufferSourceNode;

  constructor(ac: AudioContext, dest: AudioNode, cylinders: number, twoStroke: boolean, positional: boolean) {
    this.cyl = cylinders;
    this.twoStroke = twoStroke;
    this.master = ac.createGain();
    this.master.gain.value = 0;
    this.filter = ac.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = 1.2;
    this.shaper = ac.createWaveShaper();
    this.shaper.curve = distortionCurve(twoStroke ? 60 : 28);
    this.osc1 = ac.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc2 = ac.createOscillator();
    this.osc2.type = twoStroke ? 'square' : 'sawtooth';
    this.sub = ac.createOscillator();
    this.sub.type = 'sine';
    this.g1 = ac.createGain();
    this.g2 = ac.createGain();
    this.gs = ac.createGain();
    this.g1.gain.value = 0.5;
    this.g2.gain.value = twoStroke ? 0.35 : 0.22;
    this.gs.gain.value = twoStroke ? 0.2 : 0.45;
    this.src = ac.createBufferSource();
    this.src.buffer = noiseBuffer(ac, 1);
    this.src.loop = true;
    this.noiseFilter = ac.createBiquadFilter();
    this.noiseFilter.type = 'bandpass';
    this.noiseFilter.Q.value = 2;
    this.noiseGain = ac.createGain();
    this.noiseGain.gain.value = 0.1;
    this.osc1.connect(this.g1).connect(this.shaper);
    this.osc2.connect(this.g2).connect(this.shaper);
    this.sub.connect(this.gs).connect(this.filter);
    this.src.connect(this.noiseFilter).connect(this.noiseGain).connect(this.shaper);
    this.shaper.connect(this.filter);
    this.filter.connect(this.master);
    this.out = this.master;
    if (positional) {
      this.panner = ac.createPanner();
      this.panner.panningModel = 'HRTF';
      this.panner.distanceModel = 'inverse';
      this.panner.refDistance = 8;
      this.panner.rolloffFactor = 1.4;
      this.panner.maxDistance = 600;
      this.master.connect(this.panner).connect(dest);
    } else {
      this.panner = null;
      this.master.connect(dest);
    }
    this.osc1.start();
    this.osc2.start();
    this.sub.start();
    this.src.start();
  }

  update(rpm: number, throttle: number, volume: number, limiter: boolean) {
    const ac = audio();
    const t = ac.currentTime;
    const fire = (rpm / 60) * (this.twoStroke ? 1 : this.cyl / 2);
    const f = Math.max(20, fire);
    this.osc1.frequency.setTargetAtTime(f, t, 0.02);
    this.osc2.frequency.setTargetAtTime(f * (this.twoStroke ? 2.01 : 1.5), t, 0.02);
    this.sub.frequency.setTargetAtTime(f * 0.5, t, 0.02);
    this.noiseFilter.frequency.setTargetAtTime(f * 3, t, 0.03);
    const cutoff = 500 + throttle * 3800 + (rpm / 12000) * 2600;
    this.filter.frequency.setTargetAtTime(cutoff, t, 0.04);
    const g = volume * (0.35 + throttle * 0.65) * (limiter ? 0.75 + Math.random() * 0.25 : 1);
    this.master.gain.setTargetAtTime(g, t, 0.03);
  }

  setPosition(x: number, y: number, z: number) {
    if (!this.panner) return;
    const t = audio().currentTime;
    this.panner.positionX.setTargetAtTime(x, t, 0.05);
    this.panner.positionY.setTargetAtTime(y, t, 0.05);
    this.panner.positionZ.setTargetAtTime(z, t, 0.05);
  }

  stop() {
    try {
      this.osc1.stop();
      this.osc2.stop();
      this.sub.stop();
      this.src.stop();
      this.master.disconnect();
    } catch {
      /* já parado */
    }
  }
}

export class RaceAudio {
  ac: AudioContext;
  master: GainNode;
  player: EngineVoice;
  others: EngineVoice[] = [];
  private squealGain: GainNode;
  private squealFilter: BiquadFilterNode;
  private windGain: GainNode;
  private rainGain: GainNode;
  private crowdGain: GainNode;
  private rumbleGain: GainNode;
  private rumbleOsc: OscillatorNode;
  private sources: AudioScheduledSourceNode[] = [];
  private noise: AudioBuffer;
  engineVolume: number;
  private fx: GainNode;
  private amb: GainNode;

  constructor(cylinders: number, twoStroke: boolean, volume: number, engineVolume: number) {
    const ac = audio();
    this.ac = ac;
    this.engineVolume = engineVolume;
    this.master = ac.createGain();
    this.master.gain.value = volume;
    this.volume = volume;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ac.destination);
    // submixes: efeitos (pneus, batidas, zebras, câmbio) e ambiente (vento, chuva, torcida)
    this.fx = ac.createGain();
    this.fx.connect(this.master);
    this.amb = ac.createGain();
    this.amb.connect(this.master);
    this.player = new EngineVoice(ac, this.master, cylinders, twoStroke, false);
    for (let i = 0; i < 4; i++) this.others.push(new EngineVoice(ac, this.master, cylinders, twoStroke, true));
    this.noise = noiseBuffer(ac, 2);
    const pink = noiseBuffer(ac, 3, true);
    const loop = (buf: AudioBuffer, filterType: BiquadFilterType, freq: number, q: number, bus: GainNode) => {
      const s = ac.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      const f = ac.createBiquadFilter();
      f.type = filterType;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ac.createGain();
      g.gain.value = 0;
      s.connect(f).connect(g).connect(bus);
      s.start();
      this.sources.push(s);
      return { g, f };
    };
    const sq = loop(this.noise, 'bandpass', 1100, 6, this.fx);
    this.squealGain = sq.g;
    this.squealFilter = sq.f;
    this.windGain = loop(pink, 'lowpass', 600, 0.5, this.amb).g;
    this.rainGain = loop(this.noise, 'highpass', 3500, 0.4, this.amb).g;
    this.crowdGain = loop(pink, 'bandpass', 700, 0.6, this.amb).g;
    this.rumbleOsc = ac.createOscillator();
    this.rumbleOsc.type = 'square';
    this.rumbleOsc.frequency.value = 34;
    this.rumbleGain = ac.createGain();
    this.rumbleGain.gain.value = 0;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    this.rumbleOsc.connect(lp).connect(this.rumbleGain).connect(this.fx);
    this.rumbleOsc.start();
    this.sources.push(this.rumbleOsc);
  }

  setListener(x: number, y: number, z: number, fx: number, fy: number, fz: number) {
    const l = this.ac.listener;
    const t = this.ac.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(x, t, 0.03);
      l.positionY.setTargetAtTime(y, t, 0.03);
      l.positionZ.setTargetAtTime(z, t, 0.03);
      l.forwardX.setTargetAtTime(fx, t, 0.03);
      l.forwardY.setTargetAtTime(fy, t, 0.03);
      l.forwardZ.setTargetAtTime(fz, t, 0.03);
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    }
  }

  ambience(speed: number, squeal: number, rain: number, crowd: number, kerb: number, interior: boolean) {
    const t = this.ac.currentTime;
    this.squealGain.gain.setTargetAtTime(Math.min(0.35, squeal * 0.4), t, 0.05);
    this.squealFilter.frequency.setTargetAtTime(900 + squeal * 500, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.5, (speed / 80) ** 2 * (interior ? 0.5 : 0.35)), t, 0.1);
    this.rainGain.gain.setTargetAtTime(rain * 0.12, t, 0.3);
    this.crowdGain.gain.setTargetAtTime(crowd * 0.08, t, 0.4);
    this.rumbleGain.gain.setTargetAtTime(Math.min(0.4, kerb * 0.22) * Math.min(1, speed / 10), t, 0.02);
  }

  impact(strength: number) {
    const ac = this.ac;
    const s = ac.createBufferSource();
    s.buffer = this.noise;
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 400 + strength * 40;
    const g = ac.createGain();
    const t = ac.currentTime;
    g.gain.setValueAtTime(Math.min(1, strength / 15), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    s.connect(f).connect(g).connect(this.fx);
    s.start(t, Math.random(), 0.4);
  }

  shift() {
    const ac = this.ac;
    const o = ac.createOscillator();
    o.type = 'square';
    o.frequency.value = 90;
    const g = ac.createGain();
    const t = ac.currentTime;
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    o.connect(g).connect(this.fx);
    o.start(t);
    o.stop(t + 0.08);
  }

  beep(freq: number, dur = 0.15, vol = 0.15) {
    const ac = this.ac;
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const g = ac.createGain();
    const t = ac.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.fx);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private volume = 1;
  private paused = false;
  setPaused(p: boolean) {
    this.paused = p;
    this.master.gain.setTargetAtTime(p ? 0 : this.volume, this.ac.currentTime, 0.05);
  }

  setMix(effects: number, ambience: number, engine: number) {
    const t = this.ac.currentTime;
    this.fx.gain.setTargetAtTime(effects, t, 0.05);
    this.amb.gain.setTargetAtTime(ambience, t, 0.05);
    this.engineVolume = engine;
  }

  setVolume(v: number) {
    this.volume = v;
    if (!this.paused) this.master.gain.setTargetAtTime(v, this.ac.currentTime, 0.05);
  }

  dispose() {
    this.player.stop();
    for (const o of this.others) o.stop();
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        /* ok */
      }
    }
    this.master.disconnect();
  }
}
