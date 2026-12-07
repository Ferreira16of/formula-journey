import { it, expect } from 'vitest';
import { TRACK_MAP } from '../game/data/tracks';
import { CATEGORIES } from '../game/data/categories';
import { getTrackModel } from '../race3d/track/trackModel';
import { RaceSession } from '../race3d/race/raceSession';
import type { RaceEntry } from '../race3d/race/raceSession';
import { DEFAULT_SETUP } from '../race3d/vehicle/vehicle';

it('carro do jogador fica parado no grid e não dá ré', () => {
  const entries: RaceEntry[] = Array.from({ length: 6 }, (_, i) => ({
    driverId: 'd' + i, teamId: 't', name: 'P' + i, shortName: 'P' + i, number: i,
    colors: { primary: '#f00', secondary: '#fff', accent: '#000', helmet: '#ff0', helmet2: '#00f' },
    persona: { pace: 0.8, aggression: 0.5, consistency: 0.8, defending: 0.5, overtaking: 0.5, wet: 0.5 },
    mods: { power: 1, grip: 1, drag: 1, downforce: 1, brake: 1 }, reliability: 1, isPlayer: i === 2, gridPos: i + 1,
  }));
  const s = new RaceSession({ track: getTrackModel(TRACK_MAP['serra-verde']), category: CATEGORIES.f4, type: 'race', laps: 2, minutes: 0, weather: 'sol', entries, difficulty: 90,
    assists: { abs: true, tc: true, steering: true, autoGear: true }, playerSetup: DEFAULT_SETUP, fullLaps: 2, seed: 1 });
  const p = s.player!;
  const x0 = p.v.x, z0 = p.v.z;
  const starts = s.cars.map((c) => [c.v.x, c.v.z]);
  let maxDrift = 0;
  // jogador segurando freio (e sem nada) durante toda a apresentação e as luzes
  let minGear = 9;
  for (let k = 0; k < 60 * 14 && s.phase !== 'green'; k++) {
    s.update(1 / 60, { throttle: k % 120 < 60 ? 0 : 1, brake: k % 200 < 100 ? 1 : 0, steer: 0, shiftUp: false, shiftDown: false }, false);
    minGear = Math.min(minGear, p.v.gear);
    if (s.phase !== 'green') s.cars.forEach((c, i) => (maxDrift = Math.max(maxDrift, Math.hypot(c.v.x - starts[i][0], c.v.z - starts[i][1]))));
  }
  expect(s.phase).toBe('green');
  expect(minGear).toBeGreaterThanOrEqual(1);
  expect(Math.hypot(p.v.x - x0, p.v.z - z0)).toBeLessThan(0.3);
  expect(maxDrift).toBeLessThan(0.02);
});
