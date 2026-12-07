import { it, expect } from 'vitest';
import { TRACK_MAP } from '../game/data/tracks';
import { CATEGORIES } from '../game/data/categories';
import { getTrackModel } from '../race3d/track/trackModel';
import { RaceSession } from '../race3d/race/raceSession';
import type { RaceEntry } from '../race3d/race/raceSession';
import { DEFAULT_SETUP } from '../race3d/vehicle/vehicle';

it('flashback volta o tempo e a corrida continua normalmente', () => {
  const def = TRACK_MAP['serra-verde'];
  const entries: RaceEntry[] = Array.from({ length: 12 }, (_, i) => ({
    driverId: 'd' + i, teamId: 't' + Math.floor(i / 2), name: 'Piloto ' + i, shortName: 'P' + i, number: i + 1,
    colors: { primary: '#f00', secondary: '#fff', accent: '#000', helmet: '#ff0', helmet2: '#00f' },
    persona: { pace: 1 - i * 0.03, aggression: 0.5, consistency: 0.8, defending: 0.6, overtaking: 0.6, wet: 0.5 },
    mods: { power: 1, grip: 1, drag: 1, downforce: 1, brake: 1 }, reliability: 1, isPlayer: i === 3, gridPos: i + 1,
  }));
  const s = new RaceSession({ track: getTrackModel(def), category: CATEGORIES.f2, type: 'race', laps: 3, minutes: 0, weather: 'sol', entries, difficulty: 100,
    assists: { abs: true, tc: true, steering: true, autoGear: true }, playerSetup: DEFAULT_SETUP, fullLaps: 20, seed: 7 });
  s.skipIntro();
  const inp = { throttle: 1, brake: 0, steer: 0, shiftUp: false, shiftDown: false };
  for (let k = 0; k < 60 * 25; k++) s.update(1 / 60, inp, false);
  expect(s.snaps.length).toBeGreaterThan(3);
  const t0 = s.time;
  const leader = s.leaderboard()[0];
  const progBefore = leader.progress;
  const went = s.flashback(5);
  expect(went).toBeGreaterThanOrEqual(4.4);
  expect(s.time).toBeLessThan(t0 - 4);
  // referências continuam coerentes depois de restaurar
  expect(s.player).toBe(s.cars[s.player!.idx]);
  expect(s.traffic[0].v).toBe(s.cars[0].v);
  expect(s.leaderboard()[0].progress).toBeLessThan(progBefore);
  for (let k = 0; k < 60 * 10; k++) s.update(1 / 60, inp, false);
  expect(s.time).toBeGreaterThan(t0);
  console.log('flashback', went.toFixed(1), 's; snaps', s.snaps.length);
});
