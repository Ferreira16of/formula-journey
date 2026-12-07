// Simulação rápida de sessões (treino, classificação, bateria, sprint e corrida).
// Usa o mesmo perfil de velocidade da corrida 3D para manter os tempos coerentes.
import type { CategoryId, Driver, RaceEvent, SessionEntry, SessionResult, SessionType, Team, Weather } from '../types';
import { CATEGORIES } from '../data/categories';
import { TRACK_MAP } from '../data/tracks';
import { getTrackModel } from '../../race3d/track/trackModel';
import { computeSpeedProfile } from '../../race3d/ai/speedProfile';
import { carMods, fullName } from '../core';
import { Rng, clamp } from '../rng';

export interface SimEntry {
  driver: Driver;
  team: Team;
  grid: number;
  bonus?: number; // fração de ritmo extra (ex.: acerto do treino)
}

export interface SimContext {
  category: CategoryId;
  trackId: string;
  type: SessionType;
  weather: Weather;
  entries: SimEntry[];
  seed: number;
  playerId?: string;
}

const baseCache = new Map<string, number>();

export function baseLapTime(category: CategoryId, trackId: string, team: Team, wet: number) {
  const key = `${category}|${trackId}|${team.id}|${JSON.stringify(team.car)}|${wet.toFixed(1)}`;
  const c = baseCache.get(key);
  if (c) return c;
  const def = CATEGORIES[category];
  const tm = getTrackModel(TRACK_MAP[trackId]);
  const mods = carMods(team);
  const wetGrip = wet > 0.05 ? 0.86 * (1 - 0.07 * wet) * (1 - 0.06 * wet) : 1;
  const prof = computeSpeedProfile(tm, def.spec, { grip: 0.93 * mods.grip * wetGrip, power: mods.power, drag: mods.drag, downforce: mods.downforce, brake: mods.brake });
  const calib = def.spec.kind === 'kart' ? 1.065 : 1.045;
  const t = prof.lapTime * calib;
  baseCache.set(key, t);
  return t;
}

export function wetnessOf(w: Weather) {
  return w === 'chuva-forte' ? 0.9 : w === 'chuva-leve' ? 0.45 : 0;
}

function skill(d: Driver, kind: 'q' | 'r', wet: number) {
  const a = d.attrs;
  let s = kind === 'q' ? a.pace * 0.55 + a.qualifying * 0.45 : a.pace * 0.55 + a.consistency * 0.3 + a.overtaking * 0.15;
  if (wet > 0) s = s * (1 - wet * 0.5) + a.wet * wet * 0.5;
  return s;
}

function driverFactor(d: Driver, kind: 'q' | 'r', wet: number) {
  return 1 + (70 - skill(d, kind, wet)) * 0.00042;
}

export function raceLaps(category: CategoryId, trackId: string, type: SessionType) {
  const def = CATEGORIES[category];
  const len = getTrackModel(TRACK_MAP[trackId]).length / 1000;
  const km = type === 'sprint' ? def.sprintKm : type === 'heat' ? def.heatKm : def.raceKm;
  return Math.max(3, Math.round(km / len));
}

export function simulateSession(ctx: SimContext): SessionResult {
  const rng = new Rng(ctx.seed);
  const def = CATEGORIES[ctx.category];
  const wet = wetnessOf(ctx.weather);
  const events: RaceEvent[] = [];
  const name = (d: Driver) => fullName(d);
  if (ctx.type === 'practice' || ctx.type === 'qualifying') {
    const kind = ctx.type === 'qualifying' ? 'q' : 'r';
    const rows = ctx.entries.map((e) => {
      const base = baseLapTime(ctx.category, ctx.trackId, e.team, wet) * driverFactor(e.driver, kind, wet) * (1 - (e.bonus ?? 0));
      const attempts = ctx.type === 'qualifying' ? 3 : 4;
      let best = Infinity;
      const sd = 0.0028 * (1.45 - e.driver.attrs.consistency / 100) * (1 + wet);
      for (let k = 0; k < attempts; k++) {
        let t = base * (1 + Math.abs(rng.gauss(0, sd)) + (ctx.type === 'practice' ? 0.004 : 0));
        if (rng.chance(0.06 * (1.3 - e.driver.attrs.consistency / 100))) t += rng.range(0.5, 4); // erro na volta
        best = Math.min(best, t);
      }
      const laps = ctx.type === 'qualifying' ? rng.int(5, 9) : rng.int(10, 22);
      return { e, best, laps };
    });
    rows.sort((a, b) => a.best - b.best);
    const entries: SessionEntry[] = rows.map((r, i) => ({
      driverId: r.e.driver.id,
      teamId: r.e.team.id,
      position: i + 1,
      bestLap: r.best,
      totalTime: null,
      laps: r.laps,
      status: 'ok',
      penalties: 0,
      pitStops: 0,
      points: 0,
      fastestLap: i === 0,
    }));
    if (ctx.type === 'qualifying') events.push({ lap: 0, kind: 'info', text: `${name(rows[0].e.driver)} conquista a pole position`, driverIds: [rows[0].e.driver.id] });
    return { type: ctx.type, weather: ctx.weather, entries, driven: false, events };
  }

  // ---------- corrida ----------
  const laps = raceLaps(ctx.category, ctx.trackId, ctx.type);
  const track = TRACK_MAP[ctx.trackId];
  const overtakeEase = track.traits.ultrapassagem / 5;
  const degTrait = track.traits.desgaste / 3;
  const formula = def.spec.kind === 'formula';
  interface Car {
    e: SimEntry;
    base: number;
    cum: number;
    lap: number;
    best: number;
    out: boolean;
    reason: string;
    tyreLaps: number;
    stops: number;
    stopLap: number;
    failLap: number;
    penalties: number;
  }
  const cars: Car[] = ctx.entries
    .slice()
    .sort((a, b) => a.grid - b.grid)
    .map((e, i) => {
      const reliability = e.team.car.reliability / 100;
      const failP = (1 - reliability) * 0.16 * Math.min(1, (laps * getTrackModel(track).length) / 60000);
      return {
        e,
        base: baseLapTime(ctx.category, ctx.trackId, e.team, wet) * driverFactor(e.driver, 'r', wet) * (1 - (e.bonus ?? 0)),
        cum: i * (formula ? 0.22 : 0.15),
        lap: 0,
        best: Infinity,
        out: false,
        reason: '',
        tyreLaps: 0,
        stops: 0,
        stopLap: def.pitStopMandatory ? Math.round(laps * rng.range(0.35, 0.62)) : -1,
        failLap: rng.chance(failP) ? rng.int(1, laps) : -1,
        penalties: 0,
      };
    });
  let scLaps = 0;
  const pitLoss = formula ? (def.spec.mass > 700 ? 21 : 24) : 0;
  for (let lap = 1; lap <= laps; lap++) {
    const alive = cars.filter((c) => !c.out);
    // tempos da volta
    for (const c of alive) {
      const d = c.e.driver;
      const cons = d.attrs.consistency / 100;
      let t = c.base * (1 + rng.gauss(0, 0.0035 * (1.4 - cons)));
      t += c.tyreLaps * c.base * 0.00035 * degTrait;
      t -= lap * c.base * 0.00012; // carro mais leve com menos combustível
      if (lap === 1) t += rng.gauss(0, 0.6) * (1.3 - cons) + 1.5;
      if (scLaps > 0) t = c.base * 1.45;
      // incidentes
      const incP = (formula ? 0.0016 : 0.0022) * (1.6 - cons) * (1 + wet * 2.2) * (lap === 1 ? 4 : 1) * (d.personality === 'agressivo' ? 1.3 : 1);
      if (scLaps === 0 && rng.chance(incP)) {
        if (rng.chance(0.42)) {
          c.out = true;
          c.reason = 'Acidente';
          events.push({ lap, kind: 'dnf', text: `${name(d)} bate e abandona`, driverIds: [d.id] });
          if (formula && rng.chance(0.55) && lap < laps - 2) {
            scLaps = rng.int(2, 4);
            events.push({ lap, kind: 'safety-car', text: 'Safety car na pista' });
          }
          continue;
        } else {
          t += rng.range(4, 14);
          events.push({ lap, kind: 'incident', text: `${name(d)} roda e perde posições`, driverIds: [d.id] });
        }
      }
      if (c.failLap === lap) {
        c.out = true;
        c.reason = rng.pick(['Motor', 'Câmbio', 'Hidráulica', 'Eletrônica', 'Suspensão']);
        events.push({ lap, kind: 'dnf', text: `${name(d)} abandona com problema de ${c.reason.toLowerCase()}`, driverIds: [d.id] });
        continue;
      }
      if (c.stopLap === lap || (scLaps > 0 && def.pitStopMandatory && c.stops === 0 && lap > laps * 0.3)) {
        t += scLaps > 0 ? pitLoss * 0.55 : pitLoss;
        c.stops++;
        c.tyreLaps = 0;
        c.stopLap = -1;
      }
      c.tyreLaps++;
      c.lap = lap;
      c.best = Math.min(c.best, scLaps > 0 ? Infinity : t);
      c.cum += t;
    }
    // ultrapassagens: ordena e aplica resistência do carro da frente
    const order = cars.filter((c) => !c.out).sort((a, b) => a.cum - b.cum);
    for (let i = 1; i < order.length; i++) {
      const ahead = order[i - 1];
      const me = order[i];
      if (me.cum < ahead.cum + 0.35 && scLaps === 0) {
        // tentativa de ultrapassagem
        const p = clamp(0.3 + (me.e.driver.attrs.overtaking - ahead.e.driver.attrs.defending) / 160 + overtakeEase * 0.25 + (ahead.base - me.base) / ahead.base * 40, 0.05, 0.9);
        if (!rng.chance(p)) me.cum = ahead.cum + rng.range(0.25, 0.6);
      }
    }
    if (scLaps > 0) {
      scLaps--;
      const ord = cars.filter((c) => !c.out).sort((a, b) => a.cum - b.cum);
      for (let i = 1; i < ord.length; i++) ord[i].cum = ord[0].cum + i * 0.8;
      if (scLaps === 0) events.push({ lap, kind: 'safety-car', text: 'Relargada!' });
    }
  }
  // pilotos que não pararam na parada obrigatória são punidos
  if (def.pitStopMandatory) for (const c of cars) if (!c.out && c.stops === 0) c.penalties += 30;
  const finishers = cars.filter((c) => !c.out).sort((a, b) => a.cum + a.penalties - (b.cum + b.penalties));
  const dnfs = cars.filter((c) => c.out).sort((a, b) => b.lap - a.lap);
  const pts = ctx.type === 'race' ? def.racePoints : ctx.type === 'sprint' ? def.sprintPoints : ctx.type === 'heat' ? def.heatPoints : [];
  const fl = finishers.reduce<Car | null>((m, c) => (!m || c.best < m.best ? c : m), null);
  const entries: SessionEntry[] = [...finishers, ...dnfs].map((c, i) => ({
    driverId: c.e.driver.id,
    teamId: c.e.team.id,
    position: i + 1,
    bestLap: isFinite(c.best) ? c.best : null,
    totalTime: c.out ? null : c.cum + c.penalties,
    laps: c.out ? c.lap : laps,
    status: c.out ? 'dnf' : 'ok',
    dnfReason: c.out ? c.reason : undefined,
    penalties: c.penalties,
    pitStops: c.stops,
    points: c.out ? 0 : pts[i] ?? 0,
    fastestLap: c === fl,
    gridPosition: c.e.grid,
  }));
  if (fl && def.fastestLapPoints && ctx.type === 'race') {
    const e = entries.find((x) => x.driverId === fl.e.driver.id)!;
    if (e.position <= 10) e.points += def.fastestLapPoints;
  }
  if (finishers[0]) events.push({ lap: laps, kind: 'info', text: `${name(finishers[0].e.driver)} vence`, driverIds: [finishers[0].e.driver.id] });
  return { type: ctx.type, weather: ctx.weather, entries, driven: false, events };
}
