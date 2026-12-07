// Dinâmica veicular de Formula Journey.
// Modelo planar com 4 rodas: transferência de carga longitudinal e lateral,
// pneus com curva tipo Pacejka e círculo de atrito, travamento e patinação,
// aerodinâmica, câmbio sequencial, temperatura e desgaste dos pneus.
import type { VehicleSpec } from '../../game/data/categories';
import type { TrackModel, TrackProjection } from '../track/trackModel';
import { projectOnTrack, surfaceAt } from '../track/trackModel';

export type Compound = 'macio' | 'medio' | 'duro' | 'chuva';

export const COMPOUNDS: Record<Compound, { label: string; grip: number; wear: number; optTemp: number; color: string }> = {
  macio: { label: 'Macio', grip: 1.035, wear: 1.7, optTemp: 85, color: '#ff3b3b' },
  medio: { label: 'Médio', grip: 1.0, wear: 1.0, optTemp: 90, color: '#ffd23b' },
  duro: { label: 'Duro', grip: 0.972, wear: 0.6, optTemp: 96, color: '#f2f2f2' },
  chuva: { label: 'Chuva', grip: 0.86, wear: 1.2, optTemp: 60, color: '#2e8bff' },
};

export interface Setup {
  frontWing: number; // 0-1
  rearWing: number; // 0-1
  brakeBias: number; // -0.08..0.08 em relação ao padrão
  stiffnessBalance: number; // 0 = traseira mais rígida, 1 = dianteira mais rígida
  gearing: number; // -1 curto, +1 longo
  pressure: number; // 0-1
}

export const DEFAULT_SETUP: Setup = {
  frontWing: 0.5,
  rearWing: 0.5,
  brakeBias: 0,
  stiffnessBalance: 0.5,
  gearing: 0,
  pressure: 0.5,
};

export interface VehicleInput {
  throttle: number; // 0-1
  brake: number; // 0-1
  steer: number; // -1..1 (positivo = esquerda)
  shiftUp: boolean;
  shiftDown: boolean;
  handbrake?: boolean;
  hold?: boolean; // carro segurado no grid: sem ré
}

export interface Assists {
  abs: boolean;
  tc: boolean;
  steering: boolean;
  autoGear: boolean;
  brake?: boolean; // freio assistido (jogador)
  human?: boolean; // carro pilotado pelo jogador (direção sensível à velocidade)
}

export interface PerfModifiers {
  power: number; // multiplicador
  grip: number;
  drag: number;
  downforce: number;
  brake: number;
}

const G = 9.81;
const RHO = 1.2;

export class Vehicle {
  spec: VehicleSpec;
  setup: Setup;
  mods: PerfModifiers;
  // estado
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  vx = 0;
  vz = 0;
  r = 0;
  u = 0; // velocidade longitudinal local
  w = 0; // velocidade lateral local
  ax = 0;
  ay = 0;
  steerAngle = 0;
  gear = 1; // 1..n, 0 = neutro, -1 = ré
  rpm = 0;
  shiftTimer = 0;
  throttle = 0;
  brake = 0;
  limiter = false;
  // pneus [FL, FR, RL, RR]
  load = [0, 0, 0, 0];
  slipA = [0, 0, 0, 0];
  slipL = [0, 0, 0, 0];
  lockF = 0;
  lockR = 0;
  spinR = 0;
  wheelRot = [0, 0, 0, 0];
  tyreTemp = [60, 60, 60, 60];
  tyreWear = [0, 0, 0, 0];
  compound: Compound = 'medio';
  fuel = 10;
  damage = { frontWing: 0, rearWing: 0, suspension: 0, engine: 0, steeringOffset: 0 };
  surface: string[] = ['track', 'track', 'track', 'track'];
  offTrackWheels = 0;
  proj: TrackProjection = { index: -1, s: 0, lateral: 0, height: 0, slope: 0 };
  pitch = 0;
  roll = 0;
  impact = 0; // magnitude do último impacto (m/s) para som/dano
  impactTimer = 0;
  kerbBump = 0;
  retired = false;
  reverseTimer = 0;
  // ambiente
  wetness = 0;
  ambient = 22;
  rubberGrip = 1;
  lineOffset = 0; // distância para a linha ideal (sujeira fora dela)
  dbg: Record<string, number> = {};
  wearMult = 1; // acelera desgaste/consumo em corridas encurtadas
  // modo do motor: 0 economia, 1 padrão, 2 ataque (gasta a bateria de ultrapassagem)
  engineMode: 0 | 1 | 2 = 1;
  battery = 0.6; // 0-1
  boosting = false;

  constructor(spec: VehicleSpec, setup: Setup = DEFAULT_SETUP, mods?: Partial<PerfModifiers>) {
    this.spec = spec;
    this.setup = setup;
    this.mods = { power: 1, grip: 1, drag: 1, downforce: 1, brake: 1, ...mods };
    this.rpm = spec.idleRpm;
    this.fuel = spec.fuelCapacity * 0.6;
  }

  get speed() {
    return Math.hypot(this.vx, this.vz);
  }

  get mass() {
    return this.spec.mass + this.fuel;
  }

  get forwardX() {
    return -Math.sin(this.yaw);
  }
  get forwardZ() {
    return -Math.cos(this.yaw);
  }

  placeAt(x: number, z: number, yaw: number, track: TrackModel) {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.vx = 0;
    this.vz = 0;
    this.r = 0;
    this.u = 0;
    this.w = 0;
    this.proj.index = -1;
    projectOnTrack(track, x, z, -1, this.proj);
    this.y = this.proj.height;
    this.gear = 1;
    this.rpm = this.spec.idleRpm;
  }

  aeroFactors() {
    const s = this.setup;
    const wing = (s.frontWing + s.rearWing) / 2;
    const dmg = 1 - this.damage.frontWing * 0.35 - this.damage.rearWing * 0.35;
    const cl = this.spec.clA * (0.78 + 0.44 * wing) * this.mods.downforce * dmg;
    const cd = this.spec.cdA * (0.9 + 0.2 * wing) * this.mods.drag * (1 + this.damage.frontWing * 0.05);
    const fFront = this.damage.frontWing * 0.35;
    const fRear = this.damage.rearWing * 0.35;
    let balance = this.spec.aeroBalance + (s.frontWing - s.rearWing) * 0.12;
    balance = balance * (1 - fFront) / (balance * (1 - fFront) + (1 - balance) * (1 - fRear));
    return { cl, cd, balance };
  }

  gearRatio(g = this.gear) {
    if (g <= 0) return this.spec.gears[0] * 1.1;
    const base = this.spec.gears[Math.min(g, this.spec.gears.length) - 1];
    return base * (1 - this.setup.gearing * 0.045);
  }

  enginePowerAt(rpm: number) {
    const x = rpm / this.spec.peakRpm;
    const p = x + x * x - x * x * x; // 1 no pico
    const mode = this.boosting ? 1.05 : this.engineMode === 0 ? 0.965 : 1;
    return Math.max(0, p) * this.spec.powerKw * 1000 * this.mods.power * mode * (1 - this.damage.engine * 0.3);
  }

  tyreGripFactor(i: number) {
    const c = COMPOUNDS[this.compound];
    const t = this.tyreTemp[i];
    const pressureShift = (this.setup.pressure - 0.5) * 8;
    const opt = c.optTemp - (this.spec.kind === 'kart' ? 32 : 0);
    const dt = (t - (opt + pressureShift)) / 80;
    const temp = Math.max(0.9, 1 - dt * dt);
    const wear = 1 - 0.16 * Math.pow(this.tyreWear[i], 1.6) - (this.tyreWear[i] > 0.85 ? (this.tyreWear[i] - 0.85) * 1.2 : 0);
    const wet = this.wetness + (this.lineOffset > 3.5 ? 0.12 * Math.min(1, this.wetness * 4) : 0);
    let weather: number;
    if (this.compound === 'chuva') weather = 1 - 0.07 * wet;
    else {
      weather = 1 - 0.46 * Math.pow(Math.min(1, wet), 1.25);
      if (wet > 0.5 && this.u > 45) weather *= 1 - Math.min(0.25, ((this.u - 45) / 80) * (wet - 0.5) * 2);
    }
    const pressure = 1 - Math.abs(this.setup.pressure - 0.45) * 0.03;
    return c.grip * temp * wear * weather * pressure;
  }

  step(dt: number, input: VehicleInput, assists: Assists, track: TrackModel) {
    const sp = this.spec;
    const m = this.mass;
    const L = sp.wheelbase;
    const a = L * (1 - sp.frontWeight); // CG até eixo dianteiro
    const b = L * sp.frontWeight;
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const lx = -Math.cos(this.yaw);
    const lz = Math.sin(this.yaw);
    let u = this.vx * fx + this.vz * fz;
    let w = this.vx * lx + this.vz * lz;
    const speed = Math.hypot(u, w);

    // --- entradas suavizadas ---
    const thrRate = 6;
    this.throttle += Math.max(-thrRate * dt * 1.5, Math.min(thrRate * dt, input.throttle - this.throttle));
    this.brake += Math.max(-10 * dt, Math.min(10 * dt, input.brake - this.brake));

    // ré quando parado e freando (nunca no grid, segurando o carro)
    if (input.hold) {
      this.reverseTimer = 0;
      if (this.gear === -1) this.gear = 1;
    } else if (speed < 0.6 && input.brake > 0.5 && input.throttle < 0.1) {
      this.reverseTimer += dt;
      if (this.reverseTimer > 0.45) this.gear = -1;
    } else if (input.throttle > 0.1 && this.gear === -1) {
      this.reverseTimer = 0;
      if (speed < 1.5) this.gear = 1;
    } else this.reverseTimer = 0;
    let throttle = this.throttle;
    let brake = this.brake;
    if (this.gear === -1) {
      // em ré o freio vira acelerador para trás
      const rev = brake;
      brake = throttle;
      throttle = rev;
    }
    if (this.retired) {
      throttle = 0;
      brake = Math.max(brake, 0.35);
    }

    // --- direção ---
    const steerDemand = input.steer;
    let maxSteer = sp.maxSteer;
    if (assists.steering) {
      // limita o esterço para manter o pneu dianteiro perto do pico de aderência
      const vf = Math.max(2, Math.abs(u));
      const betaF = Math.atan2(w + a * this.r, vf);
      const peak = sp.peakSlip * 1.05;
      const sDem = steerDemand >= 0 ? 1 : -1;
      const lim = Math.max(0.025, Math.min(maxSteer, (sDem > 0 ? betaF : -betaF) + peak));
      maxSteer = lim;
    }
    else if (assists.human) {
      // jogador sem direção assistida: o esterço máximo diminui com a velocidade,
      // como um piloto de verdade que mal mexe o volante em curvas de alta.
      // Evita que o analógico no fim de curso jogue o carro de traseira a 250 km/h.
      const vRef = sp.kind === 'kart' ? 26 : 34;
      const k = Math.abs(u) / vRef;
      maxSteer *= Math.max(0.22, 1 / (1 + k * k * 0.85));
    }
    const steerTarget = steerDemand * maxSteer + this.damage.steeringOffset;
    // volante mais rápido em baixa (grampos) e mais suave em alta
    const steerRate = assists.human ? 4.2 - Math.min(1.6, Math.abs(u) / 40) : 3.2;
    this.steerAngle += Math.max(-steerRate * dt, Math.min(steerRate * dt, steerTarget - this.steerAngle));
    const delta = this.steerAngle;

    // --- pista ---
    projectOnTrack(track, this.x, this.z, this.proj.index, this.proj);
    const pidx = this.proj.index;
    const lat = this.proj.lateral;
    const halfT = sp.trackWidth / 2;
    let surfGrip = 1;
    let rolling = sp.rollingResistance;
    let offCount = 0;
    let bump = 0;
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? 1 : -1; // FL/RL à esquerda
      // deslocamento lateral aproximado da roda
      const wl = lat + side * halfT;
      const s = surfaceAt(track, pidx, wl).surface;
      this.surface[i] = s;
      if (s !== 'track' && s !== 'kerb') offCount++;
      if (s === 'grass') {
        surfGrip -= 0.09;
        rolling += 0.012;
        bump += 0.4;
      } else if (s === 'gravel') {
        surfGrip -= 0.1;
        rolling += 0.045;
        bump += 0.8;
      } else if (s === 'kerb') {
        surfGrip -= 0.02;
        bump += 0.5;
      }
    }
    this.offTrackWheels = offCount;
    this.kerbBump = bump;
    const lineOff = Math.abs(lat - track.line[pidx]);
    this.lineOffset = lineOff;
    const wetGripTrack = 1 - 0.06 * this.wetness;
    surfGrip *= wetGripTrack * this.rubberGrip * this.mods.grip * (1 - this.damage.suspension * 0.12);

    // --- aerodinâmica e cargas ---
    const aero = this.aeroFactors();
    const q = 0.5 * RHO * u * u;
    const down = q * aero.cl;
    const drag = q * aero.cd * Math.sign(u);
    const wFront = m * G * sp.frontWeight + down * aero.balance;
    const wRear = m * G * (1 - sp.frontWeight) + down * (1 - aero.balance);
    const longT = (m * this.ax * sp.cgHeight) / L;
    let fFront = Math.max(50, wFront - longT);
    let fRear = Math.max(50, wRear + longT);
    const latT = (m * this.ay * sp.cgHeight) / sp.trackWidth;
    const frontShare = 0.38 + this.setup.stiffnessBalance * 0.24;
    const latF = latT * frontShare;
    const latR = latT * (1 - frontShare);
    // ay positivo (aceleração para a esquerda) transfere carga para as rodas da direita
    this.load[0] = Math.max(0, fFront / 2 - latF);
    this.load[1] = Math.max(0, fFront / 2 + latF);
    this.load[2] = Math.max(0, fRear / 2 - latR);
    this.load[3] = Math.max(0, fRear / 2 + latR);

    const fz0 = (m * G) / 4;
    const muW = (i: number) => {
      const load = this.load[i];
      const sens = 1 - sp.loadSensitivity * (load / fz0 - 1);
      return sp.tireMu * Math.max(0.6, sens) * this.tyreGripFactor(i) * surfGrip;
    };
    const capF = muW(0) * this.load[0] + muW(1) * this.load[1];
    const capR = muW(2) * this.load[2] + muW(3) * this.load[3];

    // --- deriva ---
    const vlong = Math.max(1.5, Math.abs(u));
    const dir = u >= -0.5 ? 1 : -1;
    const alphaF = Math.atan2(w + a * this.r, vlong) - delta * dir;
    const alphaR = Math.atan2(w - b * this.r, vlong);
    const C = 1.45;
    // pneus traseiros mais largos: mais rígidos e com um pouco mais de aderência (carro estável, levemente subesterçante)
    const BF = Math.tan(Math.PI / (2 * C)) / sp.peakSlip;
    const BR = BF * 1.32;
    let fyF = -Math.sin(C * Math.atan(BF * alphaF)) * capF * 0.97;
    let fyR = -Math.sin(C * Math.atan(BR * alphaR)) * capR * 1.04;
    // baixa velocidade: amortece para evitar tremedeira
    const lowBlend = Math.min(1, speed / 4);
    fyF *= lowBlend;
    fyR *= lowBlend;
    if (speed < 4) {
      const damp = (1 - lowBlend) * m * 6;
      fyR += -(w - b * this.r) * damp * 0.5;
      fyF += -(w + a * this.r) * damp * 0.5;
    }

    // --- motor e câmbio ---
    this.shiftTimer = Math.max(0, this.shiftTimer - dt);
    const nGears = sp.gears.length;
    if (this.gear > 0) {
      if (assists.autoGear && nGears > 1 && this.shiftTimer <= 0) {
        if (this.rpm > sp.maxRpm * 0.965 && this.gear < nGears && throttle > 0.3) this.shift(1);
        else if (this.gear > 1) {
          const lower = this.gearRatio(this.gear - 1);
          const rpmLower = (Math.abs(u) * lower * 60) / (2 * Math.PI * sp.wheelRadius);
          if (rpmLower < sp.maxRpm * (brake > 0.2 ? 0.88 : 0.72)) this.shift(-1);
        }
      } else if (!assists.autoGear && this.shiftTimer <= 0) {
        if (input.shiftUp && this.gear < nGears) this.shift(1);
        if (input.shiftDown && this.gear > 1) this.shift(-1);
      }
    }
    const ratio = this.gearRatio();
    const wheelRpm = (Math.abs(u) * ratio * 60) / (2 * Math.PI * sp.wheelRadius);
    const clutchRpm = sp.peakRpm * (sp.kind === 'kart' ? 0.55 : 0.5);
    let targetRpm = wheelRpm;
    if (this.gear === 1 || this.gear === -1) {
      if (wheelRpm < clutchRpm) targetRpm = Math.max(wheelRpm, sp.idleRpm + throttle * (clutchRpm - sp.idleRpm));
    }
    targetRpm = Math.max(sp.idleRpm, targetRpm);
    this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 18);
    this.limiter = this.rpm >= sp.maxRpm * 0.995;
    if (this.limiter) this.rpm = sp.maxRpm * (0.985 + Math.random() * 0.012);
    let fDrive = 0;
    if (this.shiftTimer <= 0 && !this.limiter && this.fuel > 0) {
      const omega = (Math.max(this.rpm, sp.idleRpm) * 2 * Math.PI) / 60;
      const torque = this.enginePowerAt(this.rpm) / omega;
      fDrive = (torque * ratio * 0.9 * throttle) / sp.wheelRadius;
      if (this.gear === -1) fDrive = -Math.min(fDrive, Math.abs(u) > 4 ? 0 : fDrive * 0.4);
    }
    // freio motor
    if (throttle < 0.05 && this.gear > 0) fDrive -= (this.rpm / sp.maxRpm) * ratio * (sp.kind === 'kart' ? 6 : 22) * Math.sign(u);

    // --- freio ---
    const bias = Math.min(0.85, Math.max(0.1, sp.brakeBias + this.setup.brakeBias));
    const bTotal = brake * sp.brakeForce * this.mods.brake;
    let bF = bTotal * bias;
    let bR = bTotal * (1 - bias);
    // ABS/TC mantêm parte da aderência lateral disponível (rodas sem travar)
    const longCapF = Math.sqrt(Math.max(0, capF * capF - (0.75 * fyF) ** 2));
    const longCapR = Math.sqrt(Math.max(0, capR * capR - (0.75 * fyR) ** 2));
    // repartição eletrônica: a traseira nunca trava antes da dianteira (evita rodar na freada)
    bR = Math.min(bR, Math.max(capR * 0.22, longCapR * 0.72));
    if (assists.abs) {
      bF = Math.min(bF, Math.max(capF * 0.3, longCapF * 0.97));
      bR = Math.min(bR, Math.max(capR * 0.22, longCapR * 0.68));
    }
    let driveR = input.hold ? 0 : fDrive; // segurado no grid: motor gira, mas não traciona
    if (assists.tc && driveR > longCapR * 0.95) driveR = Math.max(capR * 0.25, longCapR * 0.95);

    // --- círculo de atrito ---
    const sgn = Math.abs(u) > 0.3 ? Math.sign(u) : 0;
    // dianteira (só freio)
    let fxF = -bF * sgn;
    const exF = bF / Math.max(1, capF);
    let lockF = 0;
    if (exF > 1) lockF = Math.min(1, (exF - 1) / 0.12);
    if (lockF > 0) {
      fxF = -sgn * capF * (1 - 0.22 * lockF);
      fyF *= 1 - 0.8 * lockF;
    } else {
      const ratioF = Math.min(0.999, Math.abs(fxF) / Math.max(1, capF));
      fyF *= Math.sqrt(1 - ratioF * ratioF);
    }
    // traseira (tração e freio)
    let fxR = driveR - bR * sgn;
    const exR = Math.abs(fxR) / Math.max(1, capR);
    let slipR = 0;
    if (exR > 1) slipR = Math.min(1, (exR - 1) / 0.15);
    if (slipR > 0) {
      fxR = Math.sign(fxR) * capR * (1 - 0.18 * slipR);
      fyR *= 1 - 0.6 * slipR;
    } else {
      const ratioR = Math.min(0.999, Math.abs(fxR) / Math.max(1, capR));
      fyR *= Math.sqrt(1 - ratioR * ratioR);
    }
    if (input.handbrake) {
      fyR *= 0.4;
      fxR = -sgn * capR * 0.6;
    }
    this.lockF = lockF;
    this.dbg = { capF, capR, fyF, fyR, fxF, fxR, delta };
    this.lockR = bR > 0 && slipR > 0 ? slipR : 0;
    this.spinR = driveR > 0 && slipR > 0 ? slipR : 0;

    // parado: o freio não empurra para trás
    if (sgn === 0) {
      fxF = 0;
      const hold = bTotal; // parado, o freio inteiro segura o carro
      if (Math.abs(fxR) < hold) fxR = 0;
      else fxR -= Math.sign(fxR) * hold;
    }

    // --- somatório de forças no referencial do carro ---
    const cosD = Math.cos(delta);
    const sinD = Math.sin(delta);
    const slopeF = -m * G * this.proj.slope;
    const roll = rolling * m * G * Math.sign(u) * Math.min(1, Math.abs(u));
    const Fx = fxF * cosD - fyF * sinD + fxR - drag - roll + slopeF;
    const Fy = fyF * cosD + fxF * sinD + fyR;
    const Mz = a * (fyF * cosD + fxF * sinD) - b * fyR;
    const Iz = m * a * b * 1.05;

    this.ax += (Fx / m - this.ax) * Math.min(1, dt * 12);
    this.ay += (Fy / m - this.ay) * Math.min(1, dt * 12);

    u += (Fx / m + this.r * w) * dt;
    w += (Fy / m - this.r * u) * dt;
    this.r += (Mz / Iz) * dt;
    // controle de estabilidade (com a direção assistida): segura a traseira em derrapagens
    if (assists.steering && speed > 3 && this.gear !== -1) {
      const rTarget = (u * Math.tan(delta)) / L;
      const over = Math.abs(alphaR) > (sp.peakSlip / 1.32) * 0.85;
      const k = (over ? 7 : 1.5) * (sp.kind === 'kart' ? 1.6 : 1);
      this.r += (rTarget - this.r) * Math.min(1, dt * k) * 0.55;
      if (over) w *= 1 - Math.min(0.5, dt * 2.5);
    }
    // jogador soltou o direcional em alta: o carro se estabiliza sozinho (autoalinhamento e aerodinâmica)
    if (assists.human && Math.abs(steerDemand) < 0.08 && speed > 15 && Math.abs(alphaR) < sp.peakSlip * 0.9) {
      this.r *= 1 - Math.min(0.5, dt * 1.6);
    }
    // amortecimento de guinada em baixa velocidade
    if (speed < 2) this.r *= 1 - Math.min(1, dt * 6 * (1 - speed / 2));
    if (sgn === 0 && throttle < 0.02 && brake > 0.1 && Math.abs(u) < 0.3) {
      u = 0;
      w *= 0.8;
    }
    // no grid o carro está travado: nada de deslizar pela inclinação da pista
    if (input.hold) {
      u = 0;
      w = 0;
      this.r = 0;
    }
    this.u = u;
    this.w = w;
    this.yaw += this.r * dt;
    const nfx = -Math.sin(this.yaw);
    const nfz = -Math.cos(this.yaw);
    const nlx = -Math.cos(this.yaw);
    const nlz = Math.sin(this.yaw);
    this.vx = nfx * u + nlx * w;
    this.vz = nfz * u + nlz * w;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // --- pneus: deslizamento, temperatura e desgaste ---
    const slipVelF = Math.abs(Math.sin(alphaF)) * speed + lockF * Math.abs(u);
    const slipVelR = Math.abs(Math.sin(alphaR)) * speed + slipR * Math.abs(u) * 0.6;
    this.slipA[0] = this.slipA[1] = alphaF;
    this.slipA[2] = this.slipA[3] = alphaR;
    this.slipL[0] = this.slipL[1] = lockF;
    this.slipL[2] = this.slipL[3] = slipR;
    const c = COMPOUNDS[this.compound];
    const wetCool = 1 + this.wetness * (this.compound === 'chuva' ? 1.5 : 3);
    for (let i = 0; i < 4; i++) {
      const sv = i < 2 ? slipVelF : slipVelR;
      const fl = (i < 2 ? Math.abs(fxF) + Math.abs(fyF) : Math.abs(fxR) + Math.abs(fyR)) / 2;
      const power = fl * sv; // W
      const flow = 0.4 + 0.6 * Math.min(1.6, Math.abs(u) / 55);
      const heat = (1.75 * flow + (power / (m * 9)) * 0.45 + (i >= 2 ? this.spinR : this.lockF) * 2) * dt;
      const cool = (this.tyreTemp[i] - this.ambient) * dt * 0.03 * flow * wetCool;
      this.tyreTemp[i] += heat - cool;
      const overheat = Math.max(0, this.tyreTemp[i] - (c.optTemp - (sp.kind === 'kart' ? 32 : 0) + 25)) / 30;
      this.tyreWear[i] = Math.min(1, this.tyreWear[i] + (power * dt * c.wear * (1 + overheat) * this.wearMult) / (sp.kind === 'kart' ? 1.2e7 : 2.2e7));
      const wr = i < 2 ? sp.frontWheelRadius : sp.wheelRadius;
      this.wheelRot[i] += ((i < 2 ? (lockF > 0.5 ? 0 : u) : u * (1 + slipR * 0.6)) / wr) * dt;
    }
    // bateria de ultrapassagem: o modo ataque gasta em aceleração forte; frenagens e o modo economia recarregam
    if (sp.kind !== 'kart') {
      this.boosting = this.engineMode === 2 && this.battery > 0.01 && throttle > 0.6 && Math.abs(u) > 12;
      if (this.boosting) this.battery = Math.max(0, this.battery - dt * 0.055);
      this.battery = Math.min(1, this.battery + dt * (brake * 0.05 + (this.engineMode === 0 ? 0.012 : 0) + (throttle < 0.2 ? 0.004 : 0)));
    } else this.boosting = false;
    // combustível (o modo do motor muda o consumo)
    const fuelMode = this.engineMode === 0 ? 0.84 : this.boosting ? 1.2 : 1;
    this.fuel = Math.max(0, this.fuel - sp.fuelPerKm * (Math.abs(u) * dt / 1000) * (0.35 + 0.65 * throttle) * 1.3 * this.wearMult * fuelMode);

    // --- barreiras ---
    this.collideBarriers(track);

    // altura e atitudes visuais
    projectOnTrack(track, this.x, this.z, this.proj.index, this.proj);
    this.y = this.proj.height;
    const pitchTarget = -this.ax * 0.0035 - Math.atan(this.proj.slope) * 0;
    const rollTarget = this.ay * 0.0045;
    this.pitch += (pitchTarget - this.pitch) * Math.min(1, dt * 8);
    this.roll += (rollTarget - this.roll) * Math.min(1, dt * 8);
    this.impactTimer = Math.max(0, this.impactTimer - dt);
  }

  shift(d: number) {
    this.gear = Math.max(1, Math.min(this.spec.gears.length, this.gear + d));
    this.shiftTimer = this.spec.kind === 'kart' ? 0 : 0.055;
  }

  collideBarriers(track: TrackModel) {
    projectOnTrack(track, this.x, this.z, this.proj.index, this.proj);
    const i = this.proj.index;
    const lat = this.proj.lateral;
    const half = this.spec.width / 2;
    const left = lat > 0;
    let barrier = left ? track.barrierL[i] : track.barrierR[i];
    // muro dos boxes
    const s = this.proj.s;
    const inPit = (s > track.pitEntryS || s < track.pitExitS) && track.pitExitS > 0;
    if (inPit && (left ? 1 : -1) === track.pitSide) barrier = Math.min(barrier, track.halfWidth + 2.6);
    const excess = Math.abs(lat) + half - barrier;
    if (excess > 0) {
      const sideSign = left ? 1 : -1;
      const nx = track.nx[i] * sideSign;
      const nz = track.nz[i] * sideSign;
      this.x -= nx * excess;
      this.z -= nz * excess;
      const vn = this.vx * nx + this.vz * nz; // velocidade em direção à barreira
      if (vn > 0) {
        const rest = 0.28;
        this.vx -= nx * vn * (1 + rest);
        this.vz -= nz * vn * (1 + rest);
        // atrito tangencial
        const fr = Math.min(0.45, vn * 0.04);
        this.vx *= 1 - fr;
        this.vz *= 1 - fr;
        this.r *= 0.6;
        this.r += -sideSign * vn * 0.08 * (Math.random() - 0.3);
        this.impact = vn;
        this.impactTimer = 0.3;
        this.applyDamage(vn);
      }
    }
  }

  applyDamage(v: number) {
    if (v < 6) return;
    const k = this.spec.kind === 'kart' ? 0.5 : 1;
    const amt = Math.min(1, ((v - 6) / 30) * k);
    if (this.spec.kind === 'formula') {
      this.damage.frontWing = Math.min(1, this.damage.frontWing + amt * (0.6 + Math.random() * 0.6));
      if (Math.random() < 0.4) this.damage.rearWing = Math.min(1, this.damage.rearWing + amt * 0.5);
    }
    this.damage.suspension = Math.min(1, this.damage.suspension + amt * 0.5);
    if (amt > 0.25) this.damage.steeringOffset += (Math.random() - 0.5) * 0.02 * amt;
    if (v > 26 || this.damage.suspension >= 0.95) this.retired = true;
  }
}
