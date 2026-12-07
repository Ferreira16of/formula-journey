// Perfil de velocidade quase-estático ao longo da linha ideal.
// Usado pela IA (velocidade alvo) e pelo modelo de volta da simulação.
import type { VehicleSpec } from '../../game/data/categories';
import type { TrackModel } from '../track/trackModel';

const G = 9.81;
const RHO = 1.2;

export interface ProfileOptions {
  grip: number; // multiplicador de aderência (pilotagem + clima + pneu)
  power: number;
  drag: number;
  downforce: number;
  brake: number;
  wingLevel?: number; // 0-1
}

export interface SpeedProfile {
  v: Float32Array;
  brakeZone: Uint8Array;
  lapTime: number;
  topSpeed: number;
}

export function computeSpeedProfile(track: TrackModel, spec: VehicleSpec, o: ProfileOptions): SpeedProfile {
  const n = track.n;
  const ds = track.ds;
  const m = spec.mass + spec.fuelCapacity * 0.4;
  const wing = o.wingLevel ?? 0.5;
  const clA = spec.clA * (0.78 + 0.44 * wing) * o.downforce;
  const cdA = spec.cdA * (0.9 + 0.2 * wing) * o.drag;
  // eficiência real do carro físico (perdas por transferência de carga e sensibilidade)
  const mu0 = spec.tireMu * o.grip * (spec.kind === 'kart' ? 0.9 : 0.89);
  // aderência efetiva cai com a carga (sensibilidade do pneu), como na física do carro
  const muAt = (vi: number) => {
    const ratio = 1 + (0.5 * RHO * clA * vi * vi) / (m * G);
    return mu0 * Math.max(0.6, 1 - spec.loadSensitivity * (ratio - 1));
  };
  const vMaxAbs = topSpeedFor(spec, cdA, o.power);
  const vCorner = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.abs(track.lineK[i]);
    let v = vMaxAbs;
    for (let it = 0; it < 8; it++) {
      const mu = muAt(v);
      const den = m * k - mu * 0.5 * RHO * clA;
      const nv = den <= 1e-6 ? vMaxAbs : Math.sqrt((mu * G * m) / den);
      v = Math.min(vMaxAbs, (v + nv) / 2);
    }
    vCorner[i] = v;
  }
  const v = new Float32Array(vCorner);
  const powerW = spec.powerKw * 1000 * 0.86 * o.power;
  const rearFrac = 1 - spec.frontWeight;
  const accel = (i: number, vi: number) => {
    const mu = muAt(vi);
    const k = Math.abs(track.lineK[i]);
    const down = 0.5 * RHO * clA * vi * vi;
    const N = m * G + down;
    const latNeed = m * vi * vi * k;
    const latCap = mu * N;
    const remain = Math.sqrt(Math.max(0, 1 - (latNeed / latCap) ** 2));
    const grip = mu * (m * G * rearFrac + down * 0.55) * remain;
    const drive = Math.min(grip, powerW / Math.max(vi, 3));
    const drag = 0.5 * RHO * cdA * vi * vi + spec.rollingResistance * m * G;
    return (drive - drag) / m - G * track.slope[i];
  };
  const decel = (i: number, vi: number) => {
    const mu = muAt(vi);
    const k = Math.abs(track.lineK[i]);
    const down = 0.5 * RHO * clA * vi * vi;
    const N = m * G + down;
    const latNeed = m * vi * vi * k;
    const latCap = mu * N;
    const remain = Math.sqrt(Math.max(0, 1 - (latNeed / latCap) ** 2));
    const brk = Math.min(mu * N * remain * 0.93, spec.brakeForce * o.brake);
    const drag = 0.5 * RHO * cdA * vi * vi + spec.rollingResistance * m * G;
    return (brk + drag) / m + G * track.slope[i];
  };
  // duas voltas para fechar o ciclo
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < n; j++) {
      const i = j;
      const nx = (i + 1) % n;
      const a = accel(i, v[i]);
      const lim = Math.sqrt(Math.max(0, v[i] * v[i] + 2 * a * ds));
      if (v[nx] > lim) v[nx] = lim;
    }
    for (let j = n - 1; j >= 0; j--) {
      const i = j;
      const pv = (i - 1 + n) % n;
      const d = decel(i, v[i]);
      const lim = Math.sqrt(v[i] * v[i] + 2 * d * ds);
      if (v[pv] > lim) v[pv] = lim;
    }
  }
  const brakeZone = new Uint8Array(n);
  let lap = 0;
  let top = 0;
  for (let i = 0; i < n; i++) {
    const nx = (i + 1) % n;
    if (v[nx] < v[i] - 0.05) brakeZone[i] = 1;
    // comprimento do trecho na linha ideal
    const segLen = ds * (1 - track.k[i] * track.line[i]);
    lap += segLen / Math.max(1, (v[i] + v[nx]) / 2);
    top = Math.max(top, v[i]);
  }
  return { v, brakeZone, lapTime: lap, topSpeed: top };
}

function topSpeedFor(spec: VehicleSpec, cdA: number, power: number) {
  // limite por arrasto e por rotação na marcha mais longa
  const P = spec.powerKw * 1000 * 0.86 * power;
  let v = 30;
  for (let i = 0; i < 40; i++) {
    const f = 0.5 * RHO * cdA * v * v * v + spec.rollingResistance * spec.mass * G * v - P;
    const df = 1.5 * RHO * cdA * v * v + spec.rollingResistance * spec.mass * G;
    v -= f / df;
  }
  const top = spec.gears[spec.gears.length - 1];
  const omega = (spec.maxRpm * 2 * Math.PI) / 60;
  const vGear = (omega * spec.wheelRadius) / top;
  return Math.min(v, vGear * 0.99);
}
