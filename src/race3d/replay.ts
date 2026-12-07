// Gravação compacta dos últimos minutos para o replay pós-sessão.
export const REC_HZ = 20;
const FIELDS = 9; // x, y, z, yaw, steer, pitch, roll, wheelF, wheelR

export class ReplayBuffer {
  cars: number;
  cap: number;
  data: Float32Array;
  times: Float64Array;
  hidden: Uint8Array;
  sc: Float32Array; // x, y, z, yaw, ativo
  count = 0;
  head = 0;
  lastT = -1;

  constructor(cars: number, seconds = 180) {
    this.cars = cars;
    this.cap = seconds * REC_HZ;
    this.data = new Float32Array(this.cap * cars * FIELDS);
    this.times = new Float64Array(this.cap);
    this.hidden = new Uint8Array(this.cap * cars);
    this.sc = new Float32Array(this.cap * 5);
  }

  push(t: number, cars: { x: number; y: number; z: number; yaw: number; steerAngle: number; pitch: number; roll: number; wheelRot: number[]; hidden: boolean }[], sc: { x: number; y: number; z: number; yaw: number } | null) {
    if (t - this.lastT < 1 / REC_HZ) return;
    this.lastT = t;
    const f = this.head;
    this.times[f] = t;
    for (let i = 0; i < this.cars; i++) {
      const c = cars[i];
      const o = (f * this.cars + i) * FIELDS;
      this.data[o] = c.x;
      this.data[o + 1] = c.y;
      this.data[o + 2] = c.z;
      this.data[o + 3] = c.yaw;
      this.data[o + 4] = c.steerAngle;
      this.data[o + 5] = c.pitch;
      this.data[o + 6] = c.roll;
      this.data[o + 7] = c.wheelRot[0];
      this.data[o + 8] = c.wheelRot[2];
      this.hidden[f * this.cars + i] = c.hidden ? 1 : 0;
    }
    const so = f * 5;
    this.sc[so + 4] = sc ? 1 : 0;
    if (sc) {
      this.sc[so] = sc.x;
      this.sc[so + 1] = sc.y;
      this.sc[so + 2] = sc.z;
      this.sc[so + 3] = sc.yaw;
    }
    this.head = (this.head + 1) % this.cap;
    this.count = Math.min(this.cap, this.count + 1);
  }

  get start() {
    return this.count < this.cap ? this.times[0] : this.times[this.head];
  }
  get end() {
    return this.times[(this.head - 1 + this.cap) % this.cap];
  }

  private frameAt(t: number) {
    // busca binária no anel
    const n = this.count;
    const base = this.count < this.cap ? 0 : this.head;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.times[(base + mid) % this.cap] <= t) lo = mid;
      else hi = mid - 1;
    }
    const a = (base + lo) % this.cap;
    const b = (base + Math.min(n - 1, lo + 1)) % this.cap;
    const ta = this.times[a];
    const tb = this.times[b];
    const k = tb > ta ? Math.min(1, Math.max(0, (t - ta) / (tb - ta))) : 0;
    return { a, b, k };
  }

  sample(t: number, car: number, out: Float32Array) {
    const { a, b, k } = this.frameAt(t);
    const oa = (a * this.cars + car) * FIELDS;
    const ob = (b * this.cars + car) * FIELDS;
    for (let i = 0; i < FIELDS; i++) {
      let va = this.data[oa + i];
      let vb = this.data[ob + i];
      if (i === 3) {
        // ângulo
        let d = vb - va;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        vb = va + d;
      }
      if (i >= 7 && Math.abs(vb - va) > 50) vb = va;
      out[i] = va + (vb - va) * k;
    }
    return this.hidden[a * this.cars + car] === 1;
  }

  sampleSc(t: number, out: Float32Array) {
    const { a, b, k } = this.frameAt(t);
    if (!this.sc[a * 5 + 4]) return false;
    for (let i = 0; i < 4; i++) out[i] = this.sc[a * 5 + i] + (this.sc[b * 5 + i] - this.sc[a * 5 + i]) * k;
    return true;
  }
}
