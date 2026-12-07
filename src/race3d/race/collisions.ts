// Colisões carro × carro com círculos ao longo do comprimento e impulso de corpo rígido.
import type { Vehicle } from '../vehicle/vehicle';

export interface CollisionReport {
  a: number;
  b: number;
  impulse: number;
  rearEnd: number; // índice do carro que bateu por trás (-1 se lateral)
}

function circles(v: Vehicle, out: number[]) {
  const kart = v.spec.kind === 'kart';
  const fx = -Math.sin(v.yaw);
  const fz = -Math.cos(v.yaw);
  const L = v.spec.length;
  const offs = kart ? [-0.42, 0.42] : [-0.36, 0, 0.36];
  out.length = 0;
  for (const o of offs) {
    out.push(v.x + fx * o * L * 0.92, v.z + fz * o * L * 0.92);
  }
  return out;
}

const ca: number[] = [];
const cb: number[] = [];

export function resolveCarCollisions(cars: Vehicle[], active: boolean[], onHit: (r: CollisionReport) => void) {
  const n = cars.length;
  for (let i = 0; i < n; i++) {
    if (!active[i]) continue;
    const A = cars[i];
    for (let j = i + 1; j < n; j++) {
      if (!active[j]) continue;
      const B = cars[j];
      const dx0 = B.x - A.x;
      const dz0 = B.z - A.z;
      const maxR = (A.spec.length + B.spec.length) * 0.55;
      if (dx0 * dx0 + dz0 * dz0 > maxR * maxR) continue;
      const ra = A.spec.width * (A.spec.kind === 'kart' ? 0.42 : 0.4);
      const rb = B.spec.width * (B.spec.kind === 'kart' ? 0.42 : 0.4);
      circles(A, ca);
      circles(B, cb);
      let best = 0;
      let px = 0;
      let pz = 0;
      let nx = 0;
      let nz = 0;
      for (let p = 0; p < ca.length; p += 2) {
        for (let q = 0; q < cb.length; q += 2) {
          const dx = cb[q] - ca[p];
          const dz = cb[q + 1] - ca[p + 1];
          const d = Math.hypot(dx, dz);
          const pen = ra + rb - d;
          if (pen > best && d > 1e-4) {
            best = pen;
            nx = dx / d;
            nz = dz / d;
            px = ca[p] + nx * ra;
            pz = ca[p + 1] + nz * ra;
          }
        }
      }
      if (best <= 0) continue;
      // separa
      const mA = A.mass;
      const mB = B.mass;
      const tot = mA + mB;
      A.x -= nx * best * (mB / tot);
      A.z -= nz * best * (mB / tot);
      B.x += nx * best * (mA / tot);
      B.z += nz * best * (mA / tot);
      // velocidade relativa no ponto de contato
      const rAx = px - A.x;
      const rAz = pz - A.z;
      const rBx = px - B.x;
      const rBz = pz - B.z;
      // v = v_cm + ω × r  (ω em Y: (ωy*rz, -ωy*rx) no plano XZ)
      const vAx = A.vx + A.r * rAz;
      const vAz = A.vz - A.r * rAx;
      const vBx = B.vx + B.r * rBz;
      const vBz = B.vz - B.r * rBx;
      const rvx = vBx - vAx;
      const rvz = vBz - vAz;
      const vn = rvx * nx + rvz * nz;
      if (vn >= 0) continue;
      const e = 0.25;
      const IA = mA * A.spec.wheelbase * A.spec.wheelbase * 0.3;
      const IB = mB * B.spec.wheelbase * B.spec.wheelbase * 0.3;
      const crossA = rAx * nz - rAz * nx;
      const crossB = rBx * nz - rBz * nx;
      const denom = 1 / mA + 1 / mB + (crossA * crossA) / IA + (crossB * crossB) / IB;
      const jn = (-(1 + e) * vn) / denom;
      A.vx -= (jn * nx) / mA;
      A.vz -= (jn * nz) / mA;
      B.vx += (jn * nx) / mB;
      B.vz += (jn * nz) / mB;
      // torque: r × J (componente Y) = rz*Jx - rx*Jz
      A.r -= (rAz * (jn * nx) - rAx * (jn * nz)) / IA;
      B.r += (rBz * (jn * nx) - rBx * (jn * nz)) / IB;
      // atrito tangencial leve
      const tx = -nz;
      const tz = nx;
      const vt = rvx * tx + rvz * tz;
      const jt = Math.max(-jn * 0.3, Math.min(jn * 0.3, -vt / denom));
      A.vx -= (jt * tx) / mA;
      A.vz -= (jt * tz) / mA;
      B.vx += (jt * tx) / mB;
      B.vz += (jt * tz) / mB;
      const relSpeed = -vn;
      if (relSpeed > 2.5) {
        // quem bateu por trás?
        const afx = -Math.sin(A.yaw);
        const afz = -Math.cos(A.yaw);
        const along = dx0 * afx + dz0 * afz;
        const rearEnd = Math.abs(along) > A.spec.length * 0.6 ? (along > 0 ? i : j) : -1;
        onHit({ a: i, b: j, impulse: relSpeed, rearEnd });
        if (relSpeed > 9) {
          A.applyDamage(relSpeed * 0.7);
          B.applyDamage(relSpeed * 0.7);
        }
        A.impact = Math.max(A.impact, relSpeed);
        B.impact = Math.max(B.impact, relSpeed);
        A.impactTimer = B.impactTimer = 0.3;
      }
    }
  }
}
