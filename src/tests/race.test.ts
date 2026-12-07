import { it, expect } from 'vitest';
import { TRACK_MAP } from '../game/data/tracks';
import { CATEGORIES } from '../game/data/categories';
import { getTrackModel } from '../race3d/track/trackModel';
import { RaceSession, fmtLap } from '../race3d/race/raceSession';
import type { RaceEntry } from '../race3d/race/raceSession';
import { DEFAULT_SETUP } from '../race3d/vehicle/vehicle';

it('corrida completa só com IA', () => {
  const trk = process.env.TRK || 'serra-verde';
  const def = TRACK_MAP[trk];
  const cat = def.kind === 'kart' ? CATEGORIES.kart : (CATEGORIES as any)[process.env.CAT || 'f4'];
  const entries: RaceEntry[] = Array.from({ length: 20 }, (_, i) => ({
    driverId: 'd' + i, teamId: 't' + Math.floor(i / 2), name: 'Piloto ' + i, shortName: 'P' + i, number: i + 1,
    colors: { primary: '#f00', secondary: '#fff', accent: '#000', helmet: '#ff0', helmet2: '#00f' },
    persona: { pace: 1 - i * 0.03, aggression: 0.5, consistency: 0.8, defending: 0.6, overtaking: 0.6, wet: 0.5 },
    mods: { power: 1 + (10 - i) * 0.002, grip: 1, drag: 1, downforce: 1, brake: 1 }, reliability: 0.95, isPlayer: i === 5, gridPos: i + 1,
  }));
  const s = new RaceSession({ track: getTrackModel(def), category: cat, type: 'race', laps: Number(process.env.LAPS || 3), minutes: 0, weather: (process.env.W as any) || 'sol', entries, difficulty: 100,
    assists: { abs: true, tc: true, steering: true, autoGear: true }, playerSetup: DEFAULT_SETUP, fullLaps: 20, seed: 42, spectate: true });
  const inp = { throttle: 0, brake: 0, steer: 0, shiftUp: false, shiftDown: false };
  let guard = 0; const t0 = performance.now();
  while (s.phase !== 'done' && guard++ < 60 * 60 * 20) { s.update(1 / 60, inp, false); if (s.phase === 'red') s.resumeFromRed(); }
  const r = s.result();
  console.log('wear', s.cars.slice(0,5).map((c)=>c.v.tyreWear.map((w)=>w.toFixed(2)).join('/')+' T'+c.v.tyreTemp.map((t)=>t.toFixed(0)).join('/')+' laps '+c.lapTimes.map((l)=>l.toFixed(1)).join(',')).join(' | '));
  console.log('car0', JSON.stringify({pit: s.cars[0].pit.state, cnt: s.cars[0].pit.count, ret: s.cars[0].retired, fin: s.cars[0].finished, u: s.cars[0].v.u, lap: s.cars[0].lap, comp: s.cars[0].v.compound}));
  console.log('sim seconds', s.time.toFixed(0), 'wall ms', (performance.now() - t0).toFixed(0), 'phase', s.phase);
  for (const e of r.entries) console.log(e.position, e.driverId, 'grid', e.gridPosition, e.status, e.dnfReason || '', 'best', fmtLap(e.bestLap), 'tot', e.totalTime?.toFixed(2), 'pts', e.points, 'pen', e.penalties);
  console.log(r.events.map((e) => `L${e.lap} ${e.text}`).join('\n'));
  console.log(s.messages.map((m) => m.text).join(' | '));
  expect(s.phase).toBe('done');
});
