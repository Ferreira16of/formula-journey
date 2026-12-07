import { describe, it, expect } from 'vitest';
import { TRACKS } from '../game/data/tracks';
import { CATEGORIES } from '../game/data/categories';
import { getTrackModel, sampleAt } from '../race3d/track/trackModel';
import { computeSpeedProfile } from '../race3d/ai/speedProfile';
import { Vehicle, DEFAULT_SETUP } from '../race3d/vehicle/vehicle';
import { AiDriver } from '../race3d/ai/aiDriver';

function minClearance(t: ReturnType<typeof getTrackModel>) {
  let min = Infinity;
  const skip = Math.round(80 / t.ds);
  for (let i = 0; i < t.n; i += 3) for (let j = 0; j < t.n; j += 3) {
    let d = Math.abs(i - j); d = Math.min(d, t.n - d);
    if (d < skip) continue;
    min = Math.min(min, Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]));
  }
  return min;
}

describe('pistas e física', () => {
  for (const def of TRACKS) {
    it(def.id, () => {
      const t = getTrackModel(def);
      const cat = def.kind === 'kart' ? CATEGORIES.kart : (CATEGORIES as any)[process.env.CAT || 'f4'];
      const prof = computeSpeedProfile(t, cat.spec, { grip: Number(process.env.GRIP||0.93), power: 1, drag: 1, downforce: 1, brake: 1 });
      const v = new Vehicle(cat.spec, DEFAULT_SETUP);
      v.tyreTemp = [90, 90, 90, 90];
      const st = sampleAt(t, 5);
      v.placeAt(st.x + st.nx * st.line, st.z + st.nz * st.line, Math.atan2(-st.tx, -st.tz), t);
      const ai = new AiDriver({ pace: 1, aggression: 0.5, consistency: 1, defending: 0.5, overtaking: 0.5, wet: 0.5 }, prof, Math.random);
      const inp = { throttle: 0, brake: 0, steer: 0, shiftUp: false, shiftDown: false };
      const dt = 1 / 240;
      let time = 0, lastS = v.proj.s, laps = 0, lapStart = 0, lapTimes: number[] = [], maxOff = 0, impacts = 0, topSpeed = 0;
      while (time < 600 && laps < 3) {
        ai.drive(v, t, dt, 0, inp);
        v.step(dt, inp, { abs: true, tc: true, steering: false, autoGear: true }, t);
        time += dt;
        const s = v.proj.s;
        if (lastS > t.length - 50 && s < 50) { laps++; lapTimes.push(time - lapStart); lapStart = time; }
        lastS = s;
        maxOff = Math.max(maxOff, v.offTrackWheels);
        if (v.impactTimer > 0.29) impacts++;
        topSpeed = Math.max(topSpeed, v.u);
      }
      console.log(def.id, 'len', t.length, 'n', t.n, 'clear', minClearance(t).toFixed(1), 'profile', prof.lapTime.toFixed(2), 'laps', lapTimes.map(x=>x.toFixed(2)).join(' '), 'top', (topSpeed*3.6).toFixed(0), 'profTop', (prof.topSpeed*3.6).toFixed(0), 'maxOff', maxOff, 'impacts', impacts, 'retired', v.retired);
      expect(laps).toBeGreaterThanOrEqual(2);
    });
  }
});
