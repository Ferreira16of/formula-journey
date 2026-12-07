// Sessão de pista em tempo real: treino, classificação, bateria, sprint e corrida.
// Controla largada, voltas, setores, posições, bandeiras, safety car, boxes,
// penalidades, clima e gera o resultado no formato do modo carreira.
import type { CategoryDef } from '../../game/data/categories';
import type { RaceEvent, SessionEntry, SessionResult, SessionType, Weather } from '../../game/types';
import type { TrackModel } from '../track/trackModel';
import { sampleAt, deltaS, PIT_OFFSET } from '../track/trackModel';
import { Vehicle, DEFAULT_SETUP, COMPOUNDS } from '../vehicle/vehicle';
import type { Assists, Compound, PerfModifiers, Setup, VehicleInput } from '../vehicle/vehicle';
import { AiDriver, planRacecraft } from '../ai/aiDriver';
import type { AiPersona } from '../ai/aiDriver';
import { computeSpeedProfile } from '../ai/speedProfile';
import type { SpeedProfile } from '../ai/speedProfile';
import { resolveCarCollisions } from './collisions';
import { snapshotOf, restoreInto } from './flashback';
import { Rng } from '../../game/rng';

export interface RaceEntry {
  driverId: string;
  teamId: string;
  name: string;
  shortName: string;
  number: number;
  colors: { primary: string; secondary: string; accent: string; helmet: string; helmet2: string };
  persona: AiPersona;
  mods: PerfModifiers;
  reliability: number; // 0-1
  isPlayer: boolean;
  gridPos: number;
}

export interface RaceConfig {
  track: TrackModel;
  category: CategoryDef;
  type: SessionType;
  laps: number; // para corridas
  minutes: number; // para sessões cronometradas
  weather: Weather;
  entries: RaceEntry[];
  difficulty: number;
  assists: Assists;
  playerSetup: Setup;
  playerCompound?: Compound;
  fullLaps: number; // voltas da distância completa (para desgaste)
  seed: number;
  spectate?: boolean; // IA pilota o carro do jogador
}

export type PitState = 'none' | 'entering' | 'stopped' | 'exiting';
export type RacePhase = 'formation' | 'lights' | 'green' | 'sc' | 'vsc' | 'red' | 'checkered' | 'done';

export interface RaceCar {
  idx: number;
  entry: RaceEntry;
  v: Vehicle;
  ai: AiDriver;
  isPlayer: boolean;
  lap: number;
  progress: number;
  lastS: number;
  lapStart: number;
  lapValid: boolean;
  lastLap: number | null;
  bestLap: number | null;
  lapTimes: number[];
  sectorIdx: number;
  sectorStart: number;
  sectorTimes: (number | null)[];
  lastSectors: (number | null)[];
  bestSectors: (number | null)[];
  finished: boolean;
  finishTime: number | null;
  retired: boolean;
  dnfReason: string;
  retiredAt: number;
  radioWear: number;
  radioBatt: boolean;
  penalties: number;
  warnings: number;
  pit: { requested: boolean; state: PitState; timer: number; s: number; lat: number; lat0: number; dist: number; mergeLen: number; nextCompound: Compound; repair: boolean; count: number; service: number; laneSpeed: number };
  position: number;
  gridPos: number;
  stuck: number;
  blue: boolean;
  usedCompounds: Set<Compound>;
  buckets: Float64Array;
  failureAt: number; // distância (m) em que um componente quebra (Infinity = nunca)
  plannedStopLap: number;
  offTimer: number;
  lastIncidentTime: number;
  overtakes: number;
  personalBestFlash: number;
  outLap: boolean;
  draft: number; // 0-1: intensidade do vácuo
}

export interface RaceMessage {
  id: number;
  time: number;
  text: string;
  kind: 'info' | 'warn' | 'penalty' | 'flag' | 'radio' | 'good';
}

const BUCKET = 20;

const AI_ASSISTS: Assists = { abs: true, tc: true, steering: false, autoGear: true };

export class RaceSession {
  // assistências do jogador (mesmo objeto da config: o menu de pausa altera ao vivo)
  get playerAssists(): Assists {
    const a = this.cfg.assists;
    a.human = true;
    return a;
  }

  cfg: RaceConfig;
  track: TrackModel;
  cars: RaceCar[] = [];
  player: RaceCar | null = null;
  time = 0; // tempo de sessão (s)
  raceTime = 0; // desde a largada
  phase: RacePhase = 'formation';
  lightsOn = 0;
  lightsTimer = 0;
  lightsOutAt = 0;
  remaining = 0; // sessões cronometradas
  leaderLap = 0;
  timed: boolean;
  isRace: boolean;
  events: RaceEvent[] = [];
  messages: RaceMessage[] = [];
  msgId = 0;
  rng: Rng;
  profiles = new Map<string, SpeedProfile>();
  scCar: Vehicle | null = null;
  scAi: AiDriver | null = null;
  scLapsLeft = 0;
  scEnding = false;
  vscTimer = 0;
  yellowZones: { s0: number; s1: number; until: number }[] = [];
  rainIntensity = 0;
  wetness = 0;
  rainTarget = 0;
  weatherTimer = 0;
  weather: Weather;
  fastestLap: { idx: number; time: number } | null = null;
  bestSectorsOverall: (number | null)[] = [null, null, null];
  finishOrder: number[] = [];
  playerInputFrozen = false;
  falseStartChecked = false;
  speedFactor = 1;
  totalBuckets: number;
  hits: { t: number; a: number; b: number }[] = [];
  lastPlayerOvertakeCheck: number[] = [];
  traffic: { v: Vehicle; s: number; progress: number }[] = [];
  snaps: { t: number; data: Record<string, unknown> }[] = [];
  lastSnap = -99;

  constructor(cfg: RaceConfig) {
    this.cfg = cfg;
    this.track = cfg.track;
    this.rng = new Rng(cfg.seed);
    this.weather = cfg.weather;
    this.timed = cfg.type === 'practice' || cfg.type === 'qualifying';
    this.isRace = !this.timed;
    this.remaining = cfg.minutes * 60;
    const initialRain = cfg.weather === 'chuva-forte' ? 0.9 : cfg.weather === 'chuva-leve' ? 0.45 : 0;
    this.rainIntensity = initialRain;
    this.rainTarget = initialRain;
    this.wetness = initialRain > 0 ? Math.min(1, initialRain * 1.05) : 0;
    const lapBuckets = Math.ceil(this.track.length / BUCKET);
    this.totalBuckets = lapBuckets * (this.timed ? 200 : cfg.laps + 3);
    this.setupCars();
  }

  get spec() {
    return this.cfg.category.spec;
  }

  profileFor(mods: PerfModifiers, wet: number): SpeedProfile {
    const key = `${mods.power.toFixed(3)}|${mods.grip.toFixed(3)}|${mods.drag.toFixed(3)}|${mods.downforce.toFixed(3)}|${wet.toFixed(1)}`;
    let p = this.profiles.get(key);
    if (!p) {
      const wetGrip = wet > 0.05 ? 0.86 * (1 - 0.07 * wet) * (1 - 0.06 * wet) : 1;
      p = computeSpeedProfile(this.track, this.spec, {
        grip: 0.93 * mods.grip * wetGrip,
        power: mods.power,
        drag: mods.drag,
        downforce: mods.downforce,
        brake: mods.brake,
      });
      this.profiles.set(key, p);
    }
    return p;
  }

  setupCars() {
    const t = this.track;
    const sorted = [...this.cfg.entries].sort((a, b) => a.gridPos - b.gridPos);
    const wearMult = Math.min(3.5, Math.max(1, this.cfg.fullLaps / Math.max(1, this.cfg.laps)));
    const kart = this.spec.kind === 'kart';
    const startCompound: Compound = this.wetness > 0.35 ? 'chuva' : kart ? 'medio' : this.spec.mass > 700 ? 'medio' : 'medio';
    sorted.forEach((e, i) => {
      const v = new Vehicle(this.spec, e.isPlayer ? this.cfg.playerSetup : DEFAULT_SETUP, e.mods);
      let aiCompound: Compound = startCompound;
      if (this.isRace && this.cfg.category.pitStopMandatory && startCompound !== 'chuva') {
        const r = this.rng.next();
        aiCompound = r < 0.4 ? 'macio' : r < 0.85 ? 'medio' : 'duro';
      }
      v.compound = e.isPlayer && this.cfg.playerCompound ? this.cfg.playerCompound : aiCompound;
      v.wearMult = this.isRace ? wearMult : 1;
      v.ambient = this.cfg.track.def.temperature;
      v.wetness = this.wetness;
      const opt = COMPOUNDS[v.compound].optTemp - (kart ? 32 : 0);
      const warm = this.spec.mass > 700 ? opt - 10 : v.ambient + (opt - v.ambient) * 0.55;
      v.tyreTemp = [warm, warm, warm, warm];
      v.fuel = this.isRace ? Math.min(this.spec.fuelCapacity * Math.max(1, wearMult), this.spec.fuelPerKm * (this.cfg.laps * t.length / 1000) * 1.25 * wearMult + 1.5) : this.spec.fuelCapacity * 0.35;
      const prof = this.profileFor(e.mods, this.wetness);
      const ai = new AiDriver(e.persona, prof, () => this.rng.next());
      const diff = this.cfg.difficulty;
      ai.speedScale = e.isPlayer ? 1 : 0.8 + 0.2 * (diff / 110);
      const car: RaceCar = {
        idx: i,
        entry: e,
        v,
        ai,
        isPlayer: e.isPlayer,
        lap: 0,
        progress: 0,
        lastS: 0,
        lapStart: 0,
        lapValid: true,
        lastLap: null,
        bestLap: null,
        lapTimes: [],
        sectorIdx: 0,
        sectorStart: 0,
        sectorTimes: [null, null, null],
        lastSectors: [null, null, null],
        bestSectors: [null, null, null],
        finished: false,
        finishTime: null,
        retired: false,
        dnfReason: '',
        retiredAt: 0,
        radioWear: 0,
        radioBatt: false,
        penalties: 0,
        warnings: 0,
        pit: { requested: false, state: 'none', timer: 0, s: 0, lat: 0, lat0: 0, dist: 0, mergeLen: 60, nextCompound: v.compound, repair: false, count: 0, service: 0, laneSpeed: 0 },
        position: i + 1,
        gridPos: i + 1,
        stuck: 0,
        blue: false,
        usedCompounds: new Set([v.compound]),
        buckets: new Float64Array(this.totalBuckets).fill(-1),
        failureAt: Infinity,
        plannedStopLap: 0,
        offTimer: 0,
        lastIncidentTime: -10,
        overtakes: 0,
        personalBestFlash: 0,
        outLap: this.timed,
        draft: 0,
      };
      // quebras por confiabilidade (apenas em corridas)
      if (this.isRace) {
        const raceKm = (this.cfg.laps * t.length) / 1000;
        const pFail = (1 - e.reliability) * 0.12 * Math.min(1, raceKm / 60);
        if (this.rng.next() < pFail) car.failureAt = this.rng.range(0.1, 0.95) * this.cfg.laps * t.length;
        if (this.cfg.category.pitStopMandatory) {
          // janela de parada conforme o composto de largada (macio para cedo, duro estica)
          const win = v.compound === 'macio' ? [0.26, 0.44] : v.compound === 'duro' ? [0.52, 0.72] : [0.38, 0.58];
          car.plannedStopLap = Math.max(1, Math.min(this.cfg.laps - 2, Math.round(this.cfg.laps * this.rng.range(win[0], win[1]))));
        }
      }
      this.cars.push(car);
      if (e.isPlayer) this.player = car;
    });
    this.traffic = this.cars.map((c) => ({ v: c.v, s: 0, progress: 0 }));
    this.placeCars();
  }

  gridSlot(i: number) {
    const t = this.track;
    const kart = this.spec.kind === 'kart';
    const spacing = kart ? 4.6 : 9;
    const s = t.length - 6 - i * spacing - (i % 2 === 1 ? spacing * 0.5 : 0);
    const p = sampleAt(t, s);
    const side = i % 2 === 0 ? 1 : -1;
    const lat = side * t.halfWidth * 0.42;
    return { x: p.x + p.nx * lat, z: p.z + p.nz * lat, yaw: Math.atan2(-p.tx, -p.tz), s };
  }

  placeCars() {
    const t = this.track;
    if (this.isRace) {
      for (const c of this.cars) {
        const g = this.gridSlot(c.idx);
        c.v.placeAt(g.x, g.z, g.yaw, t);
        c.lastS = c.v.proj.s;
        c.lap = -1; // a primeira passagem pela linha inicia a volta 1
        c.progress = c.lastS - t.length;
      }
      // apresentação do grid antes das luzes
      this.phase = 'formation';
      this.introTimer = 7;
      this.lightsTimer = 1.6;
      this.lightsOn = 0;
    } else {
      // sessões cronometradas: carros espalhados pela pista, jogador sai dos boxes
      const n = this.cars.length;
      this.cars.forEach((c, k) => {
        let s: number;
        if (c.isPlayer) s = this.spec.kind === 'kart' ? t.length - 40 : t.pitExitS + 5;
        else s = (t.length * (k + 0.5)) / n + 30;
        const p = sampleAt(t, s);
        const lat = c.isPlayer && this.spec.kind !== 'kart' ? 0 : p.line;
        c.v.placeAt(p.x + p.nx * lat, p.z + p.nz * lat, Math.atan2(-p.tx, -p.tz), t);
        const speed = c.isPlayer ? 0 : c.ai.profile.v[p.i] * 0.6;
        c.v.vx = p.tx * speed;
        c.v.vz = p.tz * speed;
        c.lastS = c.v.proj.s;
        c.lap = -1;
        c.progress = c.lastS - t.length;
        c.lapValid = false;
      });
      this.phase = 'green';
    }
  }

  msg(text: string, kind: RaceMessage['kind'] = 'info') {
    this.messages.push({ id: ++this.msgId, time: this.time, text, kind });
    if (this.messages.length > 30) this.messages.shift();
  }

  event(kind: RaceEvent['kind'], text: string, driverIds?: string[]) {
    this.events.push({ lap: Math.max(1, this.leaderLap + 1), kind, text, driverIds });
  }

  // ------------------------------------------------------------------
  // ----- flashback -----
  takeSnapshot() {
    this.snaps.push({ t: this.time, data: snapshotOf(this) });
    if (this.snaps.length > 10) this.snaps.shift();
    this.lastSnap = this.time;
  }
  canFlashback() {
    return this.snaps.length > 0 && this.phase !== 'formation' && this.phase !== 'lights' && this.phase !== 'done' && !this.cfg.spectate;
  }
  // volta cerca de `back` segundos; retorna quantos segundos voltou de fato
  flashback(back = 5) {
    if (!this.canFlashback()) return 0;
    const target = this.time - back;
    let i = this.snaps.length - 1;
    while (i > 0 && this.snaps[i].t > target) i--;
    const snap = this.snaps[i];
    const went = this.time - snap.t;
    const keep = this.snaps.slice(0, i + 1);
    restoreInto(this, snap.data);
    this.snaps = keep;
    this.lastSnap = this.time;
    this.msg(`Flashback: ${went.toFixed(1)} s`, 'info');
    return went;
  }

  update(dt: number, input: VehicleInput, pitRequest: boolean) {
    if (this.phase === 'done' || this.phase === 'red') return;
    if (this.isRace || this.timed) {
      const live = this.phase === 'green' || this.phase === 'sc' || this.phase === 'vsc' || this.phase === 'checkered';
      if (live && this.time - this.lastSnap >= 1.5 && !(this.player && this.player.retired)) this.takeSnapshot();
    }
    const step = 1 / 240;
    let acc = Math.min(0.1, dt) * this.speedFactor;
    while (acc > 1e-6) {
      const h = Math.min(step, acc);
      this.tick(h, input, pitRequest);
      acc -= h;
    }
  }

  private aiInput: VehicleInput = { throttle: 0, brake: 0, steer: 0, shiftUp: false, shiftDown: false };

  tick(dt: number, input: VehicleInput, pitRequest: boolean) {
    this.time += dt;
    const t = this.track;
    // ----- clima -----
    this.updateWeather(dt);
    // ----- largada -----
    if (this.phase === 'formation') {
      this.introTimer -= dt;
      if (this.introTimer <= 0) this.skipIntro();
    }
    if (this.phase === 'lights') this.updateLights(dt);
    const racing = this.phase !== 'lights' && this.phase !== 'formation';
    if (racing) this.raceTime += dt;
    if (this.timed && this.phase === 'green') {
      this.remaining -= dt;
      if (this.remaining <= 0) {
        this.remaining = 0;
        this.phase = 'checkered';
        this.msg('Bandeira quadriculada: complete sua volta', 'flag');
      }
    }
    const caution = this.phase === 'sc' || this.phase === 'vsc';
    // ----- vácuo e ar sujo -----
    this.aeroTimer -= dt;
    if (this.aeroTimer <= 0) {
      this.aeroTimer = 0.05;
      this.updateAeroWake();
    }
    // ----- condução -----
    const others = this.traffic;
    for (let i = 0; i < this.cars.length; i++) {
      others[i].s = this.cars[i].v.proj.s;
      others[i].progress = this.cars[i].progress;
    }
    for (const c of this.cars) {
      const v = c.v;
      v.wetness = this.wetness;
      if (c.pit.state !== 'none') {
        this.updatePit(c, dt);
        continue;
      }
      if (c.finished && !this.timed) {
        // volta de desaceleração
        c.ai.speedCap = c.ai.profile.v[v.proj.index] * 0.55;
      }
      let inp: VehicleInput;
      const usePlayer = c.isPlayer && !this.cfg.spectate && !c.retired && !(c.finished && this.isRace);
      if (usePlayer) {
        inp = this.phase === 'lights' ? { ...input } : input;
        if (pitRequest && !c.pit.requested && this.spec.kind !== 'kart') {
          c.pit.requested = true;
          this.msg('Box, box! Entre nos boxes nesta volta', 'radio');
        }
      } else {
        // IA
        if (!c.finished || !this.isRace) {
          planRacecraft(
            { v, ai: c.ai, s: v.proj.s, lap: c.lap, blue: c.blue, progress: c.progress },
            others,
            t,
            caution || this.phase === 'checkered',
          );
          if (this.phase === 'vsc') c.ai.speedCap = Math.min(c.ai.speedCap, c.ai.profile.v[v.proj.index] * 0.62);
          if (this.phase === 'sc') this.scFollow(c);
        }
        if (c.finished && !this.timed) c.ai.speedCap = c.ai.profile.v[v.proj.index] * 0.55;
        const pressure = this.pressureOn(c);
        inp = c.ai.drive(v, t, dt, pressure, this.aiInput);
        if (this.phase === 'lights' || this.phase === 'formation') {
          inp.throttle = this.phase === 'lights' ? 0.25 : 0;
          inp.brake = 1;
          inp.hold = true;
        } else inp.hold = false;
        this.aiPitDecision(c);
      }
      // freio assistido: se o jogador chega rápido demais na curva, o carro freia o que falta
      if (usePlayer && this.cfg.assists.brake && this.phase !== 'lights' && this.phase !== 'formation' && v.u > 10 && c.pit.state === 'none') {
        const prof = c.ai.profile.v;
        const look = Math.max(1, Math.round((v.u * 0.45) / t.ds));
        let target = Infinity;
        for (let k = 0; k <= look; k += 2) target = Math.min(target, prof[(v.proj.index + k) % t.n]);
        const over = v.u / Math.max(5, target * 1.06) - 1;
        if (over > 0) {
          const need = Math.min(1, 0.25 + over * 7);
          if (need > inp.brake) inp = { ...inp, brake: need, throttle: Math.min(inp.throttle, 0.1) };
        }
      }
      if ((this.phase === 'lights' || this.phase === 'formation') && usePlayer) {
        // no grid o carro fica segurado: o jogador só acelera o motor (a largada depende do giro)
        inp = { ...input, brake: 1, hold: true, throttle: this.phase === 'formation' ? 0 : input.throttle };
      }
      const assists: Assists = usePlayer ? this.playerAssists : AI_ASSISTS;
      v.step(dt, inp, assists, t);
      // falha mecânica
      if (!c.retired && c.progress > c.failureAt) {
        v.retired = true;
        c.dnfReason = this.rng.pick(['Motor', 'Câmbio', 'Hidráulica', 'Eletrônica', 'Freios']);
      }
      if (v.fuel <= 0 && !c.retired && this.isRace) {
        v.retired = true;
        c.dnfReason = 'Sem combustível';
      }
      if (v.retired && !c.retired) this.retire(c, c.dnfReason || 'Acidente');
    }
    if (this.scCar && this.scAi) this.updateSafetyCar(dt);
    // ----- colisões -----
    const active = this.cars.map((c) => c.pit.state === 'none' && !(c.retired && c.stuck > 8));
    resolveCarCollisions(
      this.cars.map((c) => c.v),
      active,
      (r) => this.onCollision(r.a, r.b, r.impulse, r.rearEnd),
    );
    // ----- cronometragem -----
    for (const c of this.cars) this.updateTiming(c);
    this.updatePositions();
    this.updateFlags(dt);
    this.checkEnd();
  }

  aeroTimer = 0;
  // Atrás de outro carro: menos arrasto na reta (vácuo) e menos downforce nas curvas (ar sujo).
  updateAeroWake() {
    const t = this.track;
    const kart = this.spec.kind === 'kart';
    const range = kart ? 18 : 45;
    for (const c of this.cars) {
      const v = c.v;
      let best = 0;
      if (c.pit.state === 'none' && v.speed > 15) {
        for (const o of this.cars) {
          if (o === c || o.pit.state !== 'none' || o.retired) continue;
          const d = deltaS(t, v.proj.s, o.v.proj.s);
          if (d <= 1 || d > range) continue;
          const lat = Math.abs(o.v.proj.lateral - v.proj.lateral);
          if (lat > v.spec.width * 1.1) continue;
          const f = (1 - d / range) * (1 - lat / (v.spec.width * 1.1));
          if (f > best) best = f;
        }
      }
      c.draft = best;
      // IA: modo ataque para atacar quem está logo à frente ou se defender de quem vem colado
      if (!(c.isPlayer && !this.cfg.spectate) && !kart && this.phase === 'green') {
        let ahead = Infinity;
        let behind = Infinity;
        for (const o of this.cars) {
          if (o === c || o.pit.state !== 'none' || o.retired) continue;
          const d = deltaS(t, v.proj.s, o.v.proj.s);
          if (d > 0 && d < ahead) ahead = d;
          if (d < 0 && -d < behind) behind = -d;
        }
        const want = (ahead < 40 && v.battery > 0.2) || (behind < 18 && v.battery > 0.35);
        v.engineMode = want ? 2 : v.battery < 0.25 ? 0 : 1;
      }
      const base = c.entry.mods;
      v.mods.drag = base.drag * (1 - best * (kart ? 0.22 : 0.32));
      // ar sujo só pesa em quem depende de asa
      v.mods.downforce = base.downforce * (1 - (kart ? 0 : best * 0.14));
    }
  }

  introTimer = 0;
  skipIntro() {
    if (this.phase !== 'formation') return;
    this.phase = 'lights';
    this.lightsTimer = 1.4;
    this.lightsOn = 0;
  }

  updateLights(dt: number) {
    this.lightsTimer -= dt;
    if (this.lightsTimer <= 0) {
      if (this.lightsOn < 5) {
        this.lightsOn++;
        this.lightsTimer = this.lightsOn < 5 ? 1 : this.rng.range(0.4, 2.6);
      } else {
        this.lightsOn = 0;
        this.phase = 'green';
        this.lightsOutAt = this.time;
        for (const c of this.cars) c.ai.launchDelay = this.rng.range(0.12, 0.35) + (1 - c.entry.persona.consistency) * 0.2;
        this.msg('Luzes apagadas, e lá vamos nós!', 'flag');
      }
    }
  }

  pressureOn(c: RaceCar) {
    // pressão de quem está logo atrás
    const behind = this.cars.find((o) => o.position === c.position + 1);
    if (!behind) return 0;
    const gap = c.progress - behind.progress;
    return gap < 25 ? 1 - gap / 25 : 0;
  }

  // ----- boxes -----
  aiPitDecision(c: RaceCar) {
    if (c.isPlayer && !this.cfg.spectate) return;
    if (!this.isRace || c.pit.requested || c.finished || c.retired || this.spec.kind === 'kart') return;
    const v = c.v;
    const lapsLeft = this.cfg.laps - c.lap;
    if (lapsLeft <= 1) return;
    const wrongTyre = (v.compound !== 'chuva' && this.wetness > 0.42) || (v.compound === 'chuva' && this.wetness < 0.22);
    const wear = Math.max(...v.tyreWear);
    const damaged = v.damage.frontWing > 0.45;
    const mandatory = this.cfg.category.pitStopMandatory && c.usedCompounds.size < 2 && c.pit.count === 0 && this.wetness < 0.2 && (c.lap >= c.plannedStopLap || lapsLeft <= 3);
    const scCheap = this.phase === 'sc' && this.cfg.category.pitStopMandatory && c.pit.count === 0 && c.lap > this.cfg.laps * 0.25;
    if (wrongTyre || wear > 0.78 || damaged || mandatory || scCheap) {
      c.pit.requested = true;
      const long = lapsLeft > this.cfg.laps * 0.45;
      let next: Compound;
      if (this.wetness > 0.32) next = 'chuva';
      else if (v.compound === 'chuva') next = lapsLeft < this.cfg.laps * 0.3 ? 'macio' : 'medio';
      else if (v.compound === 'macio') next = long ? 'duro' : 'medio';
      else if (v.compound === 'medio') next = long ? 'duro' : 'macio';
      else next = long ? 'medio' : 'macio';
      // na parada obrigatória precisa trocar de composto
      if (this.cfg.category.pitStopMandatory && next === v.compound) next = v.compound === 'macio' ? 'medio' : 'macio';
      c.pit.nextCompound = next;
      c.pit.repair = damaged;
    }
  }

  setPlayerPitPlan(compound: Compound, repair: boolean) {
    if (!this.player) return;
    this.player.pit.nextCompound = compound;
    this.player.pit.repair = repair;
  }

  pitLimit() {
    return 22.2; // 80 km/h
  }

  boxS(c: RaceCar) {
    const t = this.track;
    let h = 0;
    for (const ch of c.entry.teamId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const idx = h % 10;
    return (t.length + (idx - 4.5) * 17) % t.length;
  }

  updatePit(c: RaceCar, dt: number) {
    const t = this.track;
    const v = c.v;
    const p = c.pit;
    const hw = t.halfWidth;
    const laneLat = t.pitSide * (hw + PIT_OFFSET);
    const boxLat = t.pitSide * (hw + PIT_OFFSET + 2.6);
    const limit = this.pitLimit();
    const smooth = (x: number) => {
      const k = Math.max(0, Math.min(1, x));
      return k * k * (3 - 2 * k);
    };
    const boxS = this.boxS(c);
    const prevS = p.s;
    const prevLat = p.lat;
    if (p.state === 'entering') {
      // freia de forma progressiva até o limitador e entra na via
      p.laneSpeed = Math.max(limit, p.laneSpeed - 13 * dt);
      p.s = (p.s + p.laneSpeed * dt) % t.length;
      p.dist += p.laneSpeed * dt;
      const toBox = deltaS(t, p.s, boxS);
      if (toBox < 34) {
        // encosta no box: desacelera até parar na marca
        p.laneSpeed = Math.min(p.laneSpeed, Math.sqrt(2 * 6.5 * Math.max(0, toBox)) + 0.4);
        p.lat = laneLat + (boxLat - laneLat) * smooth(1 - toBox / 34);
        if (toBox < 0.35) {
          p.state = 'stopped';
          const tyres = this.spec.mass > 700 ? 2.4 : 3.6;
          p.service = tyres + (p.repair ? 6 : 0) + this.rng.range(-0.2, 0.9);
          p.timer = p.service;
          p.laneSpeed = 0;
        }
      } else {
        p.lat = p.lat0 + (laneLat - p.lat0) * smooth(p.dist / p.mergeLen);
      }
    } else if (p.state === 'stopped') {
      p.timer -= dt;
      p.lat = boxLat;
      if (p.timer <= 0) {
        v.compound = p.nextCompound;
        c.usedCompounds.add(p.nextCompound);
        v.tyreWear = [0, 0, 0, 0];
        const opt = COMPOUNDS[v.compound].optTemp;
        const warm = this.spec.mass > 700 ? opt - 12 : v.ambient + (opt - v.ambient) * 0.5;
        v.tyreTemp = [warm, warm, warm, warm];
        if (p.repair) {
          v.damage.frontWing = 0;
          v.damage.rearWing = 0;
          v.damage.steeringOffset = 0;
        }
        p.state = 'exiting';
        c.radioWear = 0;
        p.dist = 0;
        p.count++;
        p.requested = false;
        p.repair = false;
        if (c.isPlayer) this.msg(`Pit stop: ${p.service.toFixed(1)} s · ${COMPOUNDS[v.compound].label}`, 'radio');
        this.event('pit', `${c.entry.name} faz pit stop (${COMPOUNDS[v.compound].label}, ${p.service.toFixed(1)} s)`, [c.entry.driverId]);
      }
    } else if (p.state === 'exiting') {
      const toExit = deltaS(t, p.s, t.pitExitS);
      const merging = toExit < 0;
      // acelera até o limitador; depois da linha de saída, acelera de vez e volta à pista
      p.laneSpeed = merging ? Math.min(40, p.laneSpeed + 7 * dt) : Math.min(limit, p.laneSpeed + 5 * dt);
      p.s = (p.s + p.laneSpeed * dt) % t.length;
      p.dist += p.laneSpeed * dt;
      if (!merging) p.lat = boxLat + (laneLat - boxLat) * smooth(p.dist / 22);
      else {
        const mergeD = -toExit;
        const target = t.line[Math.floor(p.s / t.ds) % t.n];
        p.lat = laneLat + (target - laneLat) * smooth(mergeD / 110);
        if (mergeD > 110) {
          p.state = 'none';
          const sp = sampleAt(t, p.s);
          v.vx = sp.tx * p.laneSpeed;
          v.vz = sp.tz * p.laneSpeed;
          v.r = 0;
          v.gear = 3;
        }
      }
    }
    if (p.state !== 'none') {
      const sp = sampleAt(t, p.s);
      const ds = Math.max(0.01, Math.abs(deltaS(t, prevS, p.s)));
      const slope = (p.lat - prevLat) / ds;
      const baseYaw = Math.atan2(-sp.tx, -sp.tz);
      const targetYaw = baseYaw + Math.atan(slope);
      let dy = targetYaw - v.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      v.yaw += dy * Math.min(1, dt * 8);
      v.x = sp.x + sp.nx * p.lat;
      v.z = sp.z + sp.nz * p.lat;
      const fx = -Math.sin(v.yaw);
      const fz = -Math.cos(v.yaw);
      v.vx = fx * p.laneSpeed;
      v.vz = fz * p.laneSpeed;
      v.u = p.laneSpeed;
      v.w = 0;
      v.r = 0;
      v.y = sp.y;
      v.proj.index = sp.i;
      v.proj.s = p.s;
      v.proj.lateral = p.lat;
      for (let k = 0; k < 4; k++) v.wheelRot[k] += (p.laneSpeed / (k < 2 ? v.spec.frontWheelRadius : v.spec.wheelRadius)) * dt;
      v.throttle = p.state === 'stopped' ? 0 : p.state === 'exiting' ? 0.6 : 0.2;
      v.brake = p.state === 'entering' && p.laneSpeed > limit + 0.5 ? 0.7 : 0;
      v.limiter = p.state !== 'stopped' && Math.abs(p.laneSpeed - limit) < 0.3;
      const ratio = v.gearRatio(p.state === 'stopped' ? 1 : 2);
      v.rpm = p.state === 'stopped' ? v.spec.idleRpm * 1.2 : Math.max(v.spec.idleRpm, (p.laneSpeed * ratio * 60) / (2 * Math.PI * v.spec.wheelRadius));
      v.gear = p.state === 'stopped' ? 1 : 2;
    }
  }

  startPitIfNeeded(c: RaceCar) {
    const t = this.track;
    if (!c.pit.requested || c.pit.state !== 'none' || this.spec.kind === 'kart') return;
    const s = c.v.proj.s;
    const u = Math.max(0, c.v.u);
    const limit = this.pitLimit();
    // começa a frear a tempo de chegar no limitador na entrada da via
    const brakeDist = Math.max(40, (u * u - limit * limit) / (2 * 13) + 20);
    const toEntry = deltaS(t, s, t.pitEntryS);
    if (toEntry <= brakeDist && toEntry > -5) {
      c.pit.state = 'entering';
      c.pit.s = s;
      c.pit.lat = c.v.proj.lateral;
      c.pit.lat0 = c.v.proj.lateral;
      c.pit.dist = 0;
      c.pit.mergeLen = Math.max(60, toEntry + 50);
      c.pit.laneSpeed = Math.max(limit, u);
      if (c.isPlayer) this.msg('Entrando nos boxes (limitador ativado)', 'info');
    }
  }

  // ----- cronometragem -----
  updateTiming(c: RaceCar) {
    const t = this.track;
    const s = c.v.proj.s;
    const crossed = c.lastS > t.length * 0.75 && s < t.length * 0.25;
    const back = c.lastS < t.length * 0.25 && s > t.length * 0.75;
    this.startPitIfNeeded(c);
    if (crossed) this.onLine(c);
    else if (back) c.lap -= 1; // andou para trás pela linha
    // setores
    const sec = s < t.sectors[0] ? 0 : s < t.sectors[1] ? 1 : 2;
    if (sec !== c.sectorIdx) {
      if (sec === c.sectorIdx + 1 && c.lap >= 0) {
        const st = this.time - c.sectorStart;
        c.sectorTimes[c.sectorIdx] = st;
        this.sectorDone(c, c.sectorIdx, st);
      }
      c.sectorIdx = sec;
      c.sectorStart = this.time;
    }
    c.progress = c.lap * t.length + s;
    c.lastS = s;
    // registro para intervalos
    if (c.lap >= 0) {
      const b = Math.floor(c.progress / BUCKET);
      if (b >= 0 && b < this.totalBuckets && c.buckets[b] < 0) c.buckets[b] = this.time;
    }
    // limites de pista (jogador e IA)
    const offFully = c.v.offTrackWheels === 4 && Math.abs(c.v.proj.lateral) > t.halfWidth + 1.6;
    if (offFully && c.pit.state === 'none' && !c.finished) {
      c.offTimer += 1 / 240;
      if (c.offTimer > 0.6 && c.lapValid && c.lap >= 0 && this.timed) {
        c.lapValid = false;
        if (c.isPlayer) this.msg('Volta invalidada: limites de pista', 'warn');
      }
      if (c.offTimer > 0.6 && this.isRace && c.v.u > 15 && this.phase === 'green' && c.lastIncidentTime < this.time - 8) {
        c.lastIncidentTime = this.time;
        c.warnings++;
        if (c.isPlayer) {
          if (c.warnings >= 3) {
            c.penalties += 5;
            this.msg(`Limites de pista: +5 s (advertência ${c.warnings})`, 'penalty');
            this.event('penalty', `${c.entry.name} recebe +5 s por limites de pista`, [c.entry.driverId]);
          } else this.msg(`Advertência ${c.warnings}/3: limites de pista`, 'warn');
        }
      }
    } else c.offTimer = 0;
    // carro parado / preso
    if (c.v.speed < 1.5 && this.phase !== 'lights' && this.phase !== 'formation' && c.pit.state === 'none' && !c.finished) c.stuck += 1 / 240;
    else c.stuck = 0;
    if (!c.isPlayer || this.cfg.spectate) {
      if (c.stuck > 4 && !c.retired) this.recover(c);
    }
  }

  recover(c: RaceCar) {
    // a IA volta à pista (perde tempo, como um piloto manobrando)
    const t = this.track;
    const p = sampleAt(t, c.v.proj.s + 5);
    const lat = Math.max(-t.halfWidth + 2, Math.min(t.halfWidth - 2, p.line));
    c.v.placeAt(p.x + p.nx * lat, p.z + p.nz * lat, Math.atan2(-p.tx, -p.tz), t);
    c.stuck = 0;
  }

  resetPlayer() {
    const c = this.player;
    if (!c || c.pit.state !== 'none' || this.phase === 'lights') return;
    const t = this.track;
    const p = sampleAt(t, c.v.proj.s);
    const lat = Math.max(-t.halfWidth + 1.5, Math.min(t.halfWidth - 1.5, c.v.proj.lateral));
    const keepS = c.v.proj.s;
    c.v.placeAt(p.x + p.nx * lat, p.z + p.nz * lat, Math.atan2(-p.tx, -p.tz), t);
    c.v.proj.s = keepS;
    c.lapValid = false;
    this.msg('Carro reposicionado na pista', 'info');
  }

  onLine(c: RaceCar) {
    const t = this.track;
    c.lap += 1;
    if (c.lap >= 1) {
      const lapTime = this.time - c.lapStart;
      const valid = c.lapValid && !c.outLap;
      c.lastLap = lapTime;
      c.lapTimes.push(lapTime);
      // setor 3
      const s3 = this.time - c.sectorStart;
      c.sectorTimes[2] = s3;
      this.sectorDone(c, 2, s3);
      c.lastSectors = [...c.sectorTimes];
      if (valid || this.isRace) {
        if (c.bestLap === null || lapTime < c.bestLap) {
          c.bestLap = lapTime;
          c.personalBestFlash = 3;
          if (!this.fastestLap || lapTime < this.fastestLap.time) {
            const had = this.fastestLap;
            this.fastestLap = { idx: c.idx, time: lapTime };
            if (had && this.isRace && c.lap > 1) this.event('fastest-lap', `${c.entry.name} marca a volta mais rápida: ${fmtLap(lapTime)}`, [c.entry.driverId]);
          }
        }
      }
    }
    c.lapStart = this.time;
    c.sectorStart = this.time;
    c.sectorTimes = [null, null, null];
    c.lapValid = true;
    c.outLap = false;
    if (c.isPlayer && c.lap >= 1 && c.lastLap) {
      const isBest = c.bestLap === c.lastLap;
      this.msg(`Volta ${c.lap}: ${fmtLap(c.lastLap)}${isBest ? ' (melhor pessoal)' : ''}`, isBest ? 'good' : 'info');
    }
    if (c.lap > this.leaderLap) this.leaderLap = c.lap;
    // engenheiro: avisos de pneu e bateria para o jogador
    if (c.isPlayer && !this.cfg.spectate && this.isRace && c.lap >= 1 && !c.finished && this.spec.kind !== 'kart') {
      const wear = Math.max(...c.v.tyreWear);
      const left = this.cfg.laps - c.lap;
      if (wear > 0.85 && c.radioWear < 2 && left > 1) {
        c.radioWear = 2;
        this.msg('Pneus no limite. Box quando puder (abra o painel: Estratégia)', 'radio');
      } else if (wear > 0.68 && c.radioWear < 1 && left > 2) {
        c.radioWear = 1;
        this.msg(`Desgaste em ${Math.round(wear * 100)}%. Pense na parada`, 'radio');
      }
      if (c.v.battery > 0.95 && c.v.engineMode !== 2 && !c.radioBatt) {
        c.radioBatt = true;
        this.msg('Bateria cheia: modo Ataque disponível no painel (Carro)', 'radio');
      }
      if (c.v.battery < 0.6) c.radioBatt = false;
    }
    // parada obrigatória (F2/F1): aviso pelo rádio e punição se não cumprir
    const owesStop = this.isRace && this.cfg.category.pitStopMandatory && c.pit.count === 0 && c.usedCompounds.size < 2 && this.wetness < 0.2;
    if (owesStop && c.isPlayer && !c.finished) {
      const left = this.cfg.laps - c.lap;
      if (left === Math.min(5, Math.max(2, Math.round(this.cfg.laps * 0.3))) || left === 1) this.msg(`Box: parada obrigatória pendente (${left} volta${left > 1 ? 's' : ''})`, 'radio');
    }
    // fim
    if (this.isRace && !c.finished) {
      if (this.phase === 'checkered' || c.lap >= this.cfg.laps) {
        if (owesStop && !c.retired) {
          c.penalties += 30;
          if (c.isPlayer) this.msg('Parada obrigatória não cumprida: +30 s', 'penalty');
          this.event('penalty', `${c.entry.name} recebe +30 s por não fazer a parada obrigatória`, [c.entry.driverId]);
        }
        if (this.phase !== 'checkered') {
          this.phase = 'checkered';
          this.msg('Bandeira quadriculada!', 'flag');
        }
        c.finished = true;
        c.finishTime = this.raceTime;
        this.finishOrder.push(c.idx);
      }
    } else if (this.timed && this.phase === 'checkered' && !c.finished) {
      c.finished = true;
    }
    // jogador sob SC: volta final do SC
    if (this.phase === 'sc' && c.position === 1 && this.scEnding) {
      this.endSafetyCar();
    }
    void t;
  }

  sectorDone(c: RaceCar, i: number, time: number) {
    if (!c.lapValid || c.outLap) return;
    if (c.bestSectors[i] === null || time < (c.bestSectors[i] as number)) c.bestSectors[i] = time;
    if (this.bestSectorsOverall[i] === null || time < (this.bestSectorsOverall[i] as number)) this.bestSectorsOverall[i] = time;
  }

  updatePositions() {
    const arr = [...this.cars];
    if (this.isRace) {
      arr.sort((a, b) => {
        const fa = this.finishOrder.indexOf(a.idx);
        const fb = this.finishOrder.indexOf(b.idx);
        if (fa >= 0 && fb >= 0) return fa - fb;
        if (fa >= 0) return -1;
        if (fb >= 0) return 1;
        if (a.retired !== b.retired) return a.retired ? 1 : -1;
        return b.progress - a.progress;
      });
    } else {
      arr.sort((a, b) => (a.bestLap ?? 1e9) - (b.bestLap ?? 1e9) || b.progress - a.progress);
    }
    const prev = new Map(this.cars.map((c) => [c.idx, c.position]));
    arr.forEach((c, i) => (c.position = i + 1));
    // ultrapassagens (para eventos e penalidades sob amarela/SC)
    if (this.isRace && this.phase !== 'lights' && this.phase !== 'formation') {
      for (const c of arr) {
        const before = prev.get(c.idx)!;
        if (c.position < before && !c.retired && c.pit.state === 'none') {
          const passed = arr.filter((o) => o.position > c.position && (prev.get(o.idx) ?? 0) < before && !o.retired && o.pit.state === 'none' && !o.finished);
          for (const o of passed) {
            if (Math.abs(c.progress - o.progress) > 40) continue;
            c.overtakes++;
            const zone = this.inYellow(c.v.proj.s);
            if ((this.phase === 'sc' || zone) && c.isPlayer && !this.cfg.spectate) {
              c.penalties += 5;
              this.msg(this.phase === 'sc' ? 'Ultrapassagem sob safety car: +5 s' : 'Ultrapassagem sob bandeira amarela: +5 s', 'penalty');
              this.event('penalty', `${c.entry.name} punido: ultrapassagem sob bandeira (+5 s)`, [c.entry.driverId]);
            } else if (this.phase === 'green' && (c.isPlayer || o.isPlayer || c.position <= 3)) {
              this.event('overtake', `${c.entry.name} passa ${o.entry.name} pelo ${ordinal(c.position)} lugar`, [c.entry.driverId, o.entry.driverId]);
            }
          }
        }
      }
    }
    // bandeira azul
    const leader = arr[0];
    for (const c of this.cars) {
      c.blue = false;
      if (!this.isRace || c === leader || c.finished) continue;
      for (const o of this.cars) {
        if (o === c || o.retired) continue;
        const lapsAhead = o.progress - c.progress;
        if (lapsAhead > this.track.length * 0.5) {
          const d = deltaS(this.track, c.v.proj.s, o.v.proj.s);
          if (d < 0 && d > -60) c.blue = true;
        }
      }
    }
  }

  inYellow(s: number) {
    for (const z of this.yellowZones) {
      if (z.until < this.time) continue;
      if (z.s0 <= z.s1 ? s >= z.s0 && s <= z.s1 : s >= z.s0 || s <= z.s1) return true;
    }
    return false;
  }

  updateFlags(dt: number) {
    if (!this.isRace) return;
    this.yellowZones = this.yellowZones.filter((z) => z.until > this.time);
    const t = this.track;
    for (const c of this.cars) {
      const stopped = (c.retired || (c.v.speed < 6 && c.pit.state === 'none' && this.phase !== 'lights' && this.phase !== 'formation' && this.raceTime > 12)) && !c.finished;
      if (stopped) {
        const s = c.v.proj.s;
        this.yellowZones.push({ s0: (s - 180 + t.length) % t.length, s1: (s + 30) % t.length, until: this.time + 0.5 });
      }
    }
    if (this.phase === 'vsc') {
      this.vscTimer -= dt;
      if (this.vscTimer <= 0) {
        this.phase = 'green';
        this.msg('VSC encerrado: pista liberada', 'flag');
        this.event('vsc', 'Virtual Safety Car encerrado');
      }
    }
  }

  retire(c: RaceCar, reason: string) {
    c.retired = true;
    c.v.retired = true;
    c.dnfReason = reason;
    c.retiredAt = this.time;
    if (c.isPlayer) this.msg(`Abandono: ${reason}`, 'penalty');
    this.event('dnf', `${c.entry.name} abandona (${reason.toLowerCase()})`, [c.entry.driverId]);
    if (!this.isRace || this.phase !== 'green' || this.spec.kind === 'kart') return;
    const onTrack = Math.abs(c.v.proj.lateral) < this.track.halfWidth + 3;
    const lapsLeft = this.cfg.laps - this.leaderLap;
    if (lapsLeft < 2) return;
    const recentRetired = this.cars.filter((o) => o.retired && this.time - o.lastIncidentTime < 6).length;
    if (recentRetired >= 3 && this.rng.next() < 0.5) {
      this.redFlag();
      return;
    }
    if (onTrack || this.rng.next() < 0.35) this.deploySafetyCar();
    else this.deployVsc();
  }

  deployVsc() {
    if (this.phase !== 'green') return;
    this.phase = 'vsc';
    this.vscTimer = 30 + this.rng.range(0, 25);
    this.msg('VIRTUAL SAFETY CAR: reduza a velocidade', 'flag');
    this.event('vsc', 'Virtual Safety Car acionado');
  }

  deploySafetyCar() {
    if (this.phase !== 'green') return;
    this.phase = 'sc';
    this.scLapsLeft = 2 + this.rng.int(0, 1);
    this.scEnding = false;
    const leader = this.cars.find((c) => c.position === 1)!;
    const t = this.track;
    const sc = new Vehicle({ ...this.spec, powerKw: this.spec.powerKw * 1.4, kind: 'formula', clA: 0.2, cdA: 0.8, mass: 1600, tireMu: 1.25 }, DEFAULT_SETUP);
    const s = leader.v.proj.s + 120;
    const p = sampleAt(t, s);
    sc.placeAt(p.x + p.nx * p.line, p.z + p.nz * p.line, Math.atan2(-p.tx, -p.tz), t);
    const speed = Math.max(20, leader.v.u * 0.8);
    sc.vx = p.tx * speed;
    sc.vz = p.tz * speed;
    sc.tyreTemp = [95, 95, 95, 95];
    this.scCar = sc;
    const prof = this.profileFor({ power: 1, grip: 1, drag: 1, downforce: 1, brake: 1 }, this.wetness);
    this.scAi = new AiDriver({ pace: 0, aggression: 0, consistency: 1, defending: 0, overtaking: 0, wet: 1 }, prof, () => this.rng.next());
    this.scAi.speedScale = 0.62;
    this.msg('SAFETY CAR NA PISTA: sem ultrapassagens', 'flag');
    this.event('safety-car', 'Safety car acionado');
  }

  scFollow(c: RaceCar) {
    if (!this.scCar) return;
    if (c.position === 1 && !this.scEnding) {
      const d = deltaS(this.track, c.v.proj.s, this.scCar.proj.s);
      if (d > 0 && d < 60) c.ai.speedCap = Math.min(c.ai.speedCap, this.scCar.u + (d - 25) * 0.4);
    }
  }

  updateSafetyCar(dt: number) {
    const sc = this.scCar!;
    const ai = this.scAi!;
    const inp = ai.drive(sc, this.track, dt, 0, this.aiInput);
    sc.step(dt, inp, { abs: true, tc: true, steering: false, autoGear: true }, this.track);
    // conta voltas do SC quando passa pela linha
    const s = sc.proj.s;
    if ((sc as unknown as { _lastS?: number })._lastS !== undefined) {
      const last = (sc as unknown as { _lastS: number })._lastS;
      if (last > this.track.length * 0.75 && s < this.track.length * 0.25) {
        this.scLapsLeft--;
        // remove carros abandonados da pista
        for (const c of this.cars) if (c.retired) c.stuck = 999;
        if (this.scLapsLeft <= 0 && !this.scEnding) {
          this.scEnding = true;
          this.msg('Safety car entra nos boxes nesta volta', 'flag');
        }
      }
    }
    (sc as unknown as { _lastS: number })._lastS = s;
    if (this.scEnding && s > this.track.pitEntryS - 30 && s < this.track.pitEntryS) this.scCar = null;
  }

  endSafetyCar() {
    this.phase = 'green';
    this.scCar = null;
    this.scAi = null;
    this.msg('Relargada! Pista liberada', 'flag');
    this.event('safety-car', 'Relargada após safety car');
  }

  redFlag() {
    this.phase = 'red';
    this.msg('BANDEIRA VERMELHA: corrida suspensa', 'flag');
    this.event('red-flag', 'Bandeira vermelha: corrida suspensa');
  }

  resumeFromRed() {
    if (this.phase !== 'red') return;
    const order = [...this.cars].filter((c) => !c.retired && !c.finished).sort((a, b) => a.position - b.position);
    order.forEach((c, i) => {
      const g = this.gridSlot(i);
      c.v.placeAt(g.x, g.z, g.yaw, this.track);
      c.v.damage.frontWing = 0;
      c.v.damage.rearWing = 0;
      c.lastS = c.v.proj.s;
      c.lap = Math.max(-1, c.lap);
      c.progress = c.lap * this.track.length + c.lastS;
    });
    for (const c of this.cars) if (c.retired) c.stuck = 999;
    this.scCar = null;
    this.phase = 'lights';
    this.lightsOn = 0;
    this.lightsTimer = 2;
    this.falseStartChecked = false;
    this.msg('Relargada parada após bandeira vermelha', 'flag');
  }

  onCollision(a: number, b: number, impulse: number, rearEnd: number) {
    const A = this.cars[a];
    const B = this.cars[b];
    if (impulse > 6) {
      A.lastIncidentTime = B.lastIncidentTime = this.time;
      if (this.isRace) this.event('incident', `Toque entre ${A.entry.name} e ${B.entry.name}`, [A.entry.driverId, B.entry.driverId]);
    }
    // punição para o jogador que bate por trás com força
    if (rearEnd >= 0 && impulse > 7 && this.isRace && this.phase === 'green') {
      const culprit = this.cars[rearEnd];
      if (culprit.isPlayer && !this.cfg.spectate && this.time - (this.hits.find((h) => h.a === culprit.idx)?.t ?? -99) > 6) {
        this.hits.push({ t: this.time, a: culprit.idx, b: rearEnd === a ? b : a });
        culprit.penalties += 5;
        this.msg('Causou uma colisão: +5 s', 'penalty');
        this.event('penalty', `${culprit.entry.name} punido por causar colisão (+5 s)`, [culprit.entry.driverId]);
      }
    }
  }

  updateWeather(dt: number) {
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 45;
      // mudanças graduais: a previsão define a tendência
      const base = this.weather === 'chuva-forte' ? 0.9 : this.weather === 'chuva-leve' ? 0.45 : this.weather === 'nublado' ? 0.05 : 0;
      const r = this.rng.next();
      if (this.weather === 'nublado' && r < 0.08) this.rainTarget = this.rng.range(0.3, 0.6);
      else if (r < 0.15) this.rainTarget = Math.max(0, base + this.rng.range(-0.25, 0.25));
      else this.rainTarget = base;
    }
    this.rainIntensity += (this.rainTarget - this.rainIntensity) * Math.min(1, dt * 0.03);
    // pista molhando rápido e secando devagar (a linha seca primeiro)
    const target = Math.min(1, this.rainIntensity * 1.05);
    if (target > this.wetness) this.wetness += (target - this.wetness) * Math.min(1, dt * 0.02);
    else this.wetness += (target - this.wetness) * Math.min(1, dt * 0.004);
    if (this.wetness < 0.01) this.wetness = 0;
  }

  checkEnd() {
    if (this.phase !== 'checkered') return;
    const pending = this.cars.filter((c) => !c.finished && !c.retired);
    const player = this.player;
    const playerDone = !player || player.finished || player.retired;
    if (this.timed) {
      if (pending.length === 0 || (playerDone && this.time > 0)) {
        if (playerDone) this.phase = 'done';
      }
    } else {
      // corrida termina quando o jogador cruza a linha (os demais são resolvidos pela ordem atual)
      if (playerDone || pending.length === 0) {
        if (pending.length === 0 || this.raceTime - (this.cars[this.finishOrder[0]]?.finishTime ?? this.raceTime) > 90) this.phase = 'done';
        else if (playerDone) {
          // completa a ordem dos demais pelo progresso
          this.phase = 'done';
        }
      }
    }
  }

  // ----- intervalo entre carros -----
  gapTo(c: RaceCar, ahead: RaceCar): number | null {
    if (c.lap < 0) return null;
    const b = Math.floor(c.progress / BUCKET);
    if (b < 0 || b >= this.totalBuckets) return null;
    const ta = ahead.buckets[b];
    const tc = c.buckets[b];
    if (ta < 0 || tc < 0) return null;
    return tc - ta;
  }

  leaderboard() {
    return [...this.cars].sort((a, b) => a.position - b.position);
  }

  // ----- resultado -----
  result(): SessionResult {
    const board = this.leaderboard();
    const cat = this.cfg.category;
    const pts = this.cfg.type === 'race' ? cat.racePoints : this.cfg.type === 'sprint' ? cat.sprintPoints : this.cfg.type === 'heat' ? cat.heatPoints : [];
    let entries: SessionEntry[];
    if (this.isRace) {
      const leader = board[0];
      const leaderTime = leader.finishTime ?? this.raceTime;
      const est = (c: RaceCar) => {
        if (c.finishTime !== null) return c.finishTime;
        // estimativa para quem não cruzou a linha
        const best = c.bestLap ?? leader.bestLap ?? 90;
        const remainingDist = Math.max(0, this.cfg.laps * this.track.length - c.progress);
        return this.raceTime + (remainingDist / this.track.length) * best * 1.01;
      };
      const finishers = board.filter((c) => !c.retired).map((c) => ({ c, t: est(c) + c.penalties }));
      finishers.sort((a, b) => a.t - b.t);
      const dnfs = board.filter((c) => c.retired).sort((a, b) => b.progress - a.progress);
      const ordered = [...finishers.map((f) => f.c), ...dnfs];
      entries = ordered.map((c, i) => {
        const f = finishers.find((x) => x.c === c);
        return {
          driverId: c.entry.driverId,
          teamId: c.entry.teamId,
          position: i + 1,
          bestLap: c.bestLap,
          totalTime: f ? f.t : null,
          laps: Math.max(0, c.finished ? this.cfg.laps : Math.min(this.cfg.laps, Math.floor(c.progress / this.track.length))),
          status: c.retired ? 'dnf' : 'ok',
          dnfReason: c.retired ? c.dnfReason : undefined,
          penalties: c.penalties,
          pitStops: c.pit.count,
          points: 0,
          fastestLap: false,
          gridPosition: c.gridPos,
        } as SessionEntry;
      });
      void leaderTime;
      // pontos
      const fl = entries.filter((e) => e.status === 'ok' && e.bestLap).sort((a, b) => (a.bestLap as number) - (b.bestLap as number))[0];
      for (const e of entries) {
        if (e.status === 'ok') e.points = pts[e.position - 1] ?? 0;
        if (fl && e === fl) {
          e.fastestLap = true;
          if (cat.fastestLapPoints && e.position <= 10 && this.cfg.type === 'race') e.points += cat.fastestLapPoints;
        }
      }
    } else {
      entries = board.map((c, i) => ({
        driverId: c.entry.driverId,
        teamId: c.entry.teamId,
        position: i + 1,
        bestLap: c.bestLap,
        totalTime: null,
        laps: Math.max(0, c.lap),
        status: 'ok',
        penalties: 0,
        pitStops: c.pit.count,
        points: 0,
        fastestLap: i === 0,
      }));
    }
    return {
      type: this.cfg.type,
      weather: this.weather,
      entries,
      driven: !this.cfg.spectate,
      events: this.events,
    };
  }
}

export function fmtLap(t: number | null | undefined) {
  if (t === null || t === undefined || !isFinite(t)) return '—';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return m > 0 ? `${m}:${s.toFixed(3).padStart(6, '0')}` : s.toFixed(3);
}

export function ordinal(n: number) {
  return `${n}º`;
}
