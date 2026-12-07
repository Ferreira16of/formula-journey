// Piloto controlado pela IA. Usa a mesma física do jogador.
import type { TrackModel } from '../track/trackModel';
import { sampleAt, deltaS } from '../track/trackModel';
import type { Vehicle, VehicleInput } from '../vehicle/vehicle';
import type { SpeedProfile } from './speedProfile';

export interface AiPersona {
  pace: number; // 0-1 quanto do limite usa
  aggression: number; // 0-1
  consistency: number; // 0-1
  defending: number;
  overtaking: number;
  wet: number;
}

export class AiDriver {
  persona: AiPersona;
  profile: SpeedProfile;
  offset = 0; // deslocamento lateral desejado em relação à linha
  offsetTarget = 0;
  speedCap = Infinity; // limite externo (SC, boxes)
  speedScale = 1;
  mistakeTimer = 0;
  mistakeKind: 'none' | 'late-brake' | 'wide' = 'none';
  nextMistakeCheck = 3;
  launchDelay = 0;
  private rng: () => number;

  constructor(persona: AiPersona, profile: SpeedProfile, rng: () => number) {
    this.persona = persona;
    this.profile = profile;
    this.rng = rng;
  }

  drive(v: Vehicle, track: TrackModel, dt: number, pressure: number, out: VehicleInput): VehicleInput {
    const speed = Math.max(0, v.u);
    const s = v.proj.s;
    const kart = v.spec.kind === 'kart';
    // deslocamento suave
    const offRate = kart ? 2.2 : 3.2;
    this.offset += Math.max(-offRate * dt, Math.min(offRate * dt, this.offsetTarget - this.offset));

    // erros ocasionais sob pressão
    this.nextMistakeCheck -= dt;
    if (this.nextMistakeCheck <= 0) {
      this.nextMistakeCheck = 2 + this.rng() * 3;
      const p = (1 - this.persona.consistency) * 0.05 * (1 + pressure * 2) * (1 + v.wetness * (1.5 - this.persona.wet));
      if (this.rng() < p) {
        this.mistakeKind = this.rng() < 0.6 ? 'late-brake' : 'wide';
        this.mistakeTimer = 1.6;
      }
    }
    if (this.mistakeTimer > 0) {
      this.mistakeTimer -= dt;
      if (this.mistakeTimer <= 0) this.mistakeKind = 'none';
    }

    // ---- direção (pure pursuit) ----
    const look = Math.max(kart ? 4.5 : 8, speed * (kart ? 0.42 : 0.5));
    const tgt = sampleAt(track, s + look);
    const hw = track.halfWidth;
    let lat = tgt.line + this.offset;
    if (this.mistakeKind === 'wide') lat += Math.sign(track.k[tgt.i]) * -1.2;
    const limit = hw - v.spec.width * 0.45;
    if (lat > limit) lat = limit;
    if (lat < -limit) lat = -limit;
    const px = tgt.x + tgt.nx * lat;
    const pz = tgt.z + tgt.nz * lat;
    const dx = px - v.x;
    const dz = pz - v.z;
    const fx = v.forwardX;
    const fz = v.forwardZ;
    const lx = -Math.cos(v.yaw);
    const lz = Math.sin(v.yaw);
    const fwd = dx * fx + dz * fz;
    const side = dx * lx + dz * lz;
    const alpha = Math.atan2(side, Math.max(0.1, fwd));
    const dist = Math.hypot(dx, dz);
    const curv = (2 * Math.sin(alpha)) / Math.max(1, dist);
    let delta = Math.atan(v.spec.wheelbase * curv);
    // contra-esterço básico quando a traseira escorrega
    const rearSlip = v.slipA[2];
    if (Math.abs(rearSlip) > v.spec.peakSlip * 0.9) delta += rearSlip * 0.8;
    let steer = delta / v.spec.maxSteer;
    if (steer > 1) steer = 1;
    if (steer < -1) steer = -1;

    // ---- velocidade ----
    const prof = this.profile.v;
    const n = track.n;
    const i0 = v.proj.index;
    // procura a menor velocidade necessária à frente considerando a frenagem possível
    const decel = this.brakingDecel(v, speed);
    let target = Infinity;
    const scan = Math.min(n, Math.round(Math.max(40, (speed * speed) / (2 * decel) + 20) / track.ds));
    const lateBrake = this.mistakeKind === 'late-brake' ? 1.06 : 1;
    const offPen = 1 - Math.min(0.07, Math.abs(this.offset) * 0.014);
    for (let j = 0; j < scan; j += 2) {
      const idx = (i0 + j) % n;
      const d = j * track.ds;
      // em reta (velocidade máxima) não limita: deixa o vácuo render velocidade extra
      const vt = prof[idx] >= this.profile.topSpeed * 0.985 ? 1e3 : prof[idx] * this.paceFactor(v) * lateBrake * offPen;
      const allowed = Math.sqrt(vt * vt + 2 * decel * Math.max(0, d - speed * 0.12));
      if (allowed < target) target = allowed;
    }
    target = Math.min(target, this.speedCap);
    const err = target - speed;
    let throttle = 0;
    let brake = 0;
    if (err > 0) {
      throttle = Math.min(1, 0.35 + err * 0.45);
    } else if (err > -1.2) {
      throttle = Math.max(0, 0.3 + err * 0.3);
    } else {
      brake = Math.min(1, -err * 0.22);
    }
    // controle de tração natural
    const rearPeak = v.spec.peakSlip / 1.32;
    if (Math.abs(rearSlip) > rearPeak * 1.05) {
      // traseira escapando: alivia o freio e dosa o acelerador para estabilizar
      brake *= 0.25;
      throttle = Math.min(throttle, 0.25);
    } else if (v.spinR > 0.2) throttle *= 0.5;
    // fora da pista: recupera
    if (v.offTrackWheels >= 3) throttle = Math.min(throttle, 0.6);
    if (this.launchDelay > 0) {
      this.launchDelay -= dt;
      throttle = 0;
      brake = 1;
    }

    out.throttle = throttle;
    out.brake = brake;
    out.steer = steer;
    out.shiftUp = false;
    out.shiftDown = false;
    return out;
  }

  paceFactor(v: Vehicle) {
    // ritmo base pela habilidade, com ajuste para chuva
    const wetPenalty = v.wetness * (1 - this.persona.wet) * 0.05;
    return this.speedScale * (0.972 + this.persona.pace * 0.028) * (1 - wetPenalty);
  }

  brakingDecel(v: Vehicle, speed: number) {
    const m = v.mass;
    const aero = v.aeroFactors();
    const down = 0.5 * 1.2 * aero.cl * speed * speed;
    const mu = v.spec.tireMu * v.tyreGripFactor(0) * 0.82;
    return Math.max(4, Math.min((mu * (m * 9.81 + down)) / m, v.spec.brakeForce / m));
  }
}

// Decide deslocamentos laterais para ultrapassar, defender e evitar contato.
export interface TrafficCar {
  v: Vehicle;
  s: number;
  progress: number;
}

export function planRacecraft(
  me: { v: Vehicle; ai: AiDriver; s: number; lap: number; blue: boolean; progress: number },
  others: TrafficCar[],
  track: TrackModel,
  underCaution: boolean,
) {
  const ai = me.ai;
  const v = me.v;
  const hw = track.halfWidth;
  const w = v.spec.width;
  const len = v.spec.length;
  const idx = v.proj.index;
  const lineHere = track.line[idx];
  const myLat = v.proj.lateral;
  const myPath = lineHere + ai.offset;
  const speed = Math.max(0, v.u);
  const decel = ai.brakingDecel(v, speed) * 0.75;
  let cap = Infinity;
  let target = ai.offsetTarget;
  let blocker: { d: number; lat: number; speed: number } | null = null;
  let alongside: { d: number; lat: number } | null = null;
  let threat: { d: number; lat: number } | null = null;
  const near: { d: number; lat: number; w: number }[] = [];
  for (const o of others) {
    if (o.v === v) continue;
    const d = deltaS(track, me.s, o.s);
    if (d < -25 || d > 90) continue;
    const latO = o.v.proj.lateral;
    const wO = o.v.spec.width;
    near.push({ d, lat: latO, w: wO });
    const overlapLat = Math.abs(latO - myPath) < (w + wO) / 2 + 0.5;
    if (d > 0 && overlapLat) {
      if (!blocker || d < blocker.d) blocker = { d, lat: latO, speed: Math.max(0, o.v.u) };
    }
    if (Math.abs(d) < (len + o.v.spec.length) * 0.55 && Math.abs(latO - myLat) < (w + wO) / 2 + 1.0) {
      if (!alongside || Math.abs(d) < Math.abs(alongside.d)) alongside = { d, lat: latO };
    }
    if (d < 0 && d > -20 && o.progress < me.progress) {
      if (!threat || d > threat.d) threat = { d, lat: latO };
    }
  }
  const limitLat = hw - w * 0.55;
  const free = (lat: number) => {
    if (Math.abs(lat) > limitLat) return false;
    for (const c of near) {
      if (c.d > -len * 1.2 && c.d < 30 && Math.abs(c.lat - lat) < (w + c.w) / 2 + 0.6) return false;
    }
    return true;
  };

  if (blocker) {
    const gapMin = len + (underCaution ? 8 : 1.2);
    const room = blocker.d - gapMin;
    cap = room > 0 ? Math.sqrt(blocker.speed * blocker.speed + 2 * decel * room) : blocker.speed - 1.5 + room * 0.3;
    if (!underCaution && !me.blue) {
      // tenta ultrapassar se tem ritmo e espaço
      const myProfile = ai.profile.v[idx] * ai.paceFactor(v);
      const faster = myProfile > blocker.speed + 0.4 || speed > blocker.speed + 0.8;
      const kAhead = track.lineK[(idx + Math.round(70 / track.ds)) % track.n];
      if (faster && blocker.d < 40 && (ai.persona.aggression > 0.15 || blocker.d < 15)) {
        const gap = (w + w) / 2 + 0.9;
        const leftLat = blocker.lat + gap;
        const rightLat = blocker.lat - gap;
        const insideLeft = kAhead > 0;
        const options = insideLeft ? [leftLat, rightLat] : [rightLat, leftLat];
        for (const lat of options) {
          if (free(lat)) {
            target = lat - lineHere;
            break;
          }
        }
      }
    }
  } else if (!alongside) {
    // volta para a linha ideal aos poucos
    target *= 0.985;
  }

  if (alongside && !underCaution) {
    // mantém espaço lateral para o carro ao lado
    const side = myLat >= alongside.lat ? 1 : -1;
    const want = alongside.lat + side * (w + 1.1);
    if (Math.abs(want) < limitLat) target = want - lineHere;
    else target = side * limitLat - lineHere;
    if (alongside.d > 0 && alongside.d < len) cap = Math.min(cap, speed - 0.2);
  }

  if (!blocker && !alongside && threat && !underCaution && !me.blue) {
    // defesa: um movimento para o lado de dentro antes da curva
    const kAhead = track.lineK[(idx + Math.round(60 / track.ds)) % track.n];
    if (Math.abs(kAhead) > 1 / 220 && threat.d > -12 && ai.persona.defending > 0.35) {
      const inside = Math.sign(kAhead) * hw * 0.4;
      if (Math.abs(threat.lat - inside) > w) target = inside - lineHere;
    }
  }

  if (me.blue) {
    const side = threat ? (threat.lat > myLat ? -1 : 1) : -Math.sign(lineHere || 1);
    target = side * limitLat - lineHere;
    cap = Math.min(cap, speed * 0.98);
  }

  const lim = limitLat;
  ai.offsetTarget = Math.max(-lim - lineHere, Math.min(lim - lineHere, target));
  ai.speedCap = cap;
}
