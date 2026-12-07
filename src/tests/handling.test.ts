import { it, expect } from 'vitest';
import { TRACK_MAP } from '../game/data/tracks';
import { CATEGORIES } from '../game/data/categories';
import { getTrackModel, sampleAt } from '../race3d/track/trackModel';
import { Vehicle, DEFAULT_SETUP } from '../race3d/vehicle/vehicle';

const assists = { abs: true, tc: true, steering: true, autoGear: true };
for (const cat of ['kart', 'f4'] as const) {
  it(`${cat}: freada forte com volante esterçado não roda`, () => {
    const t = getTrackModel(TRACK_MAP[cat === 'kart' ? 'granja' : 'porto-alto']);
    const v = new Vehicle(CATEGORIES[cat].spec, DEFAULT_SETUP);
    v.tyreTemp = [60, 60, 60, 60];
    const p = sampleAt(t, 30);
    v.placeAt(p.x, p.z, Math.atan2(-p.tx, -p.tz), t);
    const dt = 1 / 240;
    // acelera em linha reta
    for (let k = 0; k < 240 * 4; k++) v.step(dt, { throttle: 1, brake: 0, steer: 0, shiftUp: false, shiftDown: false }, assists, t);
    const yaw0 = v.yaw;
    const sp0 = v.speed;
    let maxSlide = 0;
    for (let k = 0; k < 240 * 2.5; k++) {
      v.step(dt, { throttle: 0, brake: 1, steer: 0.6, shiftUp: false, shiftDown: false }, assists, t);
      const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
      const sp = v.speed;
      if (sp > 3) maxSlide = Math.max(maxSlide, Math.acos(Math.min(1, (v.vx * fx + v.vz * fz) / sp)));
    }
    console.log(cat, 'v0', (sp0 * 3.6).toFixed(0), 'yaw change', (v.yaw - yaw0).toFixed(2), 'max slide deg', ((maxSlide * 180) / Math.PI).toFixed(1));
    expect((maxSlide * 180) / Math.PI).toBeLessThan(25);
  });
  it(`${cat}: consegue andar na brita`, () => {
    const t = getTrackModel(TRACK_MAP[cat === 'kart' ? 'granja' : 'serra-verde']);
    // acha um trecho com brita
    let idx = -1, side = 1;
    for (let i = 0; i < t.n; i++) { if (t.runoffR[i] === 1) { idx = i; side = -1; break; } if (t.runoffL[i] === 1) { idx = i; side = 1; break; } }
    expect(idx).toBeGreaterThan(-1);
    const v = new Vehicle(CATEGORIES[cat].spec, DEFAULT_SETUP);
    const lat = side * (t.halfWidth + 4);
    v.placeAt(t.x[idx] + t.nx[idx] * lat, t.z[idx] + t.nz[idx] * lat, Math.atan2(-t.tx[idx], -t.tz[idx]), t);
    for (let k = 0; k < 240 * 3; k++) v.step(1 / 240, { throttle: 1, brake: 0, steer: 0, shiftUp: false, shiftDown: false }, assists, t);
    console.log(cat, 'surface', v.surface.join(','), 'speed after 3s on gravel', (v.speed * 3.6).toFixed(0));
    expect(v.speed * 3.6).toBeGreaterThan(20);
  });
}

it('f1 sem direção assistida: esterço total em alta não faz o carro rodar', () => {
  const t = getTrackModel(TRACK_MAP['porto-alto']);
  const human = { abs: true, tc: true, steering: false, autoGear: true, human: true };
  const v = new Vehicle(CATEGORIES.f1.spec, DEFAULT_SETUP);
  v.tyreTemp = [95, 95, 95, 95];
  const p = sampleAt(t, 30);
  v.placeAt(p.x, p.z, Math.atan2(-p.tx, -p.tz), t);
  const dt = 1 / 240;
  for (let k = 0; k < 240 * 6; k++) v.step(dt, { throttle: 1, brake: 0, steer: 0, shiftUp: false, shiftDown: false }, human, t);
  const sp0 = v.speed;
  let maxSlide = 0;
  let maxAy = 0;
  for (let k = 0; k < 240 * 1.2; k++) {
    if (v.surface.some((x) => x !== 'track' && x !== 'kerb')) break; // mede só enquanto está na pista
    v.step(dt, { throttle: 0.6, brake: 0, steer: 1, shiftUp: false, shiftDown: false }, human, t);
    maxAy = Math.max(maxAy, Math.abs(v.ay) / 9.81);
    const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
    const sp = v.speed;
    if (sp > 3) maxSlide = Math.max(maxSlide, Math.acos(Math.min(1, (v.vx * fx + v.vz * fz) / sp)));
  }
  console.log('f1 v0', (sp0 * 3.6).toFixed(0), 'max slide deg', ((maxSlide * 180) / Math.PI).toFixed(1), 'ay', maxAy.toFixed(2));
  expect(sp0 * 3.6).toBeGreaterThan(180);
  // volante no fim de curso fica perto do pico de aderência: curva forte sem rodar
  expect((maxSlide * 180) / Math.PI).toBeLessThan(12);
  expect(maxAy).toBeGreaterThan(2.5);
});
