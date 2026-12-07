// Modelo geométrico da pista (sem dependência de renderização).
// Gera amostras uniformes ao longo da linha central, zebras, áreas de escape,
// barreiras, linha ideal e consultas rápidas de projeção.
import type { TrackDef } from '../../game/data/tracks';

export type Runoff = 'grass' | 'gravel' | 'asphalt' | 'wall';

export interface TrackModel {
  def: TrackDef;
  n: number;
  ds: number;
  length: number;
  halfWidth: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  tx: Float32Array;
  tz: Float32Array;
  nx: Float32Array; // normal para a esquerda
  nz: Float32Array;
  k: Float32Array; // curvatura com sinal (positivo = curva para a esquerda)
  slope: Float32Array;
  kerbL: Uint8Array;
  kerbR: Uint8Array;
  runoffL: Uint8Array; // índice em RUNOFFS
  runoffR: Uint8Array;
  barrierL: Float32Array; // distância lateral da barreira (a partir do centro)
  barrierR: Float32Array;
  line: Float32Array; // deslocamento lateral da linha ideal
  lineK: Float32Array; // curvatura da linha ideal
  pitSide: 1 | -1; // 1 = esquerda
  pitEntryS: number;
  pitExitS: number;
  pitBoxS: number;
  sectors: [number, number];
  vertices: [number, number][]; // pontos do desenho em coordenadas do mundo (x, z)
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const RUNOFFS: Runoff[] = ['grass', 'gravel', 'asphalt', 'wall'];
export const KERB_WIDTH = 1.4;
export const PIT_OFFSET = 5.5; // da borda da pista até o centro da faixa de rolagem dos boxes
export const PIT_GARAGE = 9.5; // da borda da pista até a frente das garagens

// Constrói o traçado como retas + arcos: cada ponto do desenho vira uma curva
// com raio definido (ou estimado pelo ângulo).
function buildPath(def: TrackDef): { pts: [number, number, number][]; cum: number[]; length: number; vertices: [number, number][] } {
  const P = def.points;
  const nv = P.length;
  const elev = def.elevation ?? P.map(() => 0);
  const kart = def.kind === 'kart';
  let perim = 0;
  for (let i = 0; i < nv; i++) perim += Math.hypot(P[(i + 1) % nv][0] - P[i][0], P[(i + 1) % nv][1] - P[i][1]);
  let scale = def.length / perim;
  let result: { pts: [number, number, number][]; cum: number[]; length: number; vertices: [number, number][] } = { pts: [], cum: [], length: 0, vertices: [] };
  for (let iter = 0; iter < 4; iter++) {
    const V = P.map((p) => [p[0] * scale, p[1] * scale]);
    const corners: { A: [number, number]; B: [number, number]; c: [number, number]; r: number; a0: number; sweep: number }[] = [];
    for (let i = 0; i < nv; i++) {
      const pv = V[(i - 1 + nv) % nv];
      const v = V[i];
      const nx = V[(i + 1) % nv];
      let d1x = v[0] - pv[0];
      let d1y = v[1] - pv[1];
      const l1 = Math.hypot(d1x, d1y);
      d1x /= l1;
      d1y /= l1;
      let d2x = nx[0] - v[0];
      let d2y = nx[1] - v[1];
      const l2 = Math.hypot(d2x, d2y);
      d2x /= l2;
      d2y /= l2;
      const th = Math.atan2(d1x * d2y - d1y * d2x, d1x * d2x + d1y * d2y);
      const ath = Math.max(1e-4, Math.abs(th));
      let r = def.radii?.[i] ?? P[i][2] ?? (kart ? 11 : 34) * Math.pow(Math.PI / 2 / ath, 1.15);
      r = Math.min(r, kart ? 140 : 600);
      let t = r * Math.tan(ath / 2);
      const maxT = 0.48 * Math.min(l1, l2);
      if (t > maxT) {
        t = maxT;
        r = t / Math.tan(ath / 2);
      }
      const A: [number, number] = [v[0] - d1x * t, v[1] - d1y * t];
      const B: [number, number] = [v[0] + d2x * t, v[1] + d2y * t];
      const sg = th >= 0 ? 1 : -1;
      // normal à esquerda de d1 (no desenho, y para cima)
      const c: [number, number] = [A[0] - d1y * r * sg, A[1] + d1x * r * sg];
      const a0 = Math.atan2(A[1] - c[1], A[0] - c[0]);
      corners.push({ A, B, c, r, a0, sweep: th });
    }
    const pts: [number, number, number][] = [];
    const apexS: number[] = [];
    const step = 0.5;
    let sAcc = 0;
    const push = (px: number, py: number) => {
      if (pts.length) {
        const q = pts[pts.length - 1];
        sAcc += Math.hypot(px - q[0], py - q[1]);
      }
      pts.push([px, py, 0]);
    };
    // começa a 60% da primeira reta (entre a curva 0 e a curva 1)
    const sf = def.startFrac ?? 0.6;
    for (let e = 0; e <= nv; e++) {
      const i = e % nv;
      const j = (i + 1) % nv;
      const B = corners[i].B;
      const A = corners[j].A;
      const from = e === 0 ? sf : 0;
      const to = e === nv ? sf : 1;
      const L = Math.hypot(A[0] - B[0], A[1] - B[1]);
      const cnt = Math.max(1, Math.ceil((L * (to - from)) / step));
      for (let k = 0; k < cnt; k++) {
        const t = from + ((to - from) * k) / cnt;
        push(B[0] + (A[0] - B[0]) * t, B[1] + (A[1] - B[1]) * t);
      }
      if (e === nv) break;
      const cj = corners[j];
      const arcLen = Math.abs(cj.sweep) * cj.r;
      const ac = Math.max(1, Math.ceil(arcLen / step));
      for (let k = 0; k < ac; k++) {
        const ang = cj.a0 + (cj.sweep * k) / ac;
        push(cj.c[0] + Math.cos(ang) * cj.r, cj.c[1] + Math.sin(ang) * cj.r);
        if (k === Math.floor(ac / 2)) apexS[j] = sAcc;
      }
    }
    // fecha o laço
    const first = pts[0];
    const last = pts[pts.length - 1];
    sAcc += Math.hypot(first[0] - last[0], first[1] - last[1]);
    const cum: number[] = [];
    let acc = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i > 0) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      cum.push(acc);
    }
    pts.push([first[0], first[1], 0]);
    cum.push(sAcc);
    // elevação: interpolação suave entre os ápices
    const order = apexS.map((sv, i) => ({ s: sv, h: elev[i] })).filter((o) => o.s !== undefined).sort((a, b) => a.s - b.s);
    for (let i = 0; i < pts.length; i++) {
      const sv = cum[i];
      let k = 0;
      while (k < order.length && order[k].s <= sv) k++;
      const a = order[(k - 1 + order.length) % order.length];
      const b = order[k % order.length];
      let span = b.s - a.s;
      let off = sv - a.s;
      if (span <= 0) span += sAcc;
      if (off < 0) off += sAcc;
      const t = Math.min(1, Math.max(0, off / span));
      const tt = (1 - Math.cos(Math.PI * t)) / 2;
      pts[i][2] = a.h + (b.h - a.h) * tt;
    }
    result = { pts, cum, length: sAcc, vertices: V.map(([a, b]) => [a, -b] as [number, number]) };
    scale *= Math.pow(def.length / sAcc, 1.05);
  }
  return result;
}

const cache = new Map<string, TrackModel>();

export function getTrackModel(def: TrackDef): TrackModel {
  const c = cache.get(def.id);
  if (c) return c;
  const m = buildTrack(def);
  cache.set(def.id, m);
  return m;
}

function buildTrack(def: TrackDef): TrackModel {
  const path = buildPath(def);
  const ds = def.kind === 'kart' ? 1.5 : 2.5;
  const n = Math.round(path.length / ds);
  const realDs = path.length / n;
  const trackLength = path.length;

  const x = new Float32Array(n);
  const y = new Float32Array(n);
  const z = new Float32Array(n);
  {
    let seg = 0;
    const P = path.pts;
    const cum = path.cum;
    for (let i = 0; i < n; i++) {
      const target = i * realDs;
      while (seg < P.length - 2 && cum[seg + 1] < target) seg++;
      const a = P[seg];
      const b = P[seg + 1];
      const t = (target - cum[seg]) / Math.max(1e-6, cum[seg + 1] - cum[seg]);
      x[i] = a[0] + (b[0] - a[0]) * t;
      // o desenho usa y para "cima" no mapa; no mundo isso vira -z
      z[i] = -(a[1] + (b[1] - a[1]) * t);
      y[i] = a[2] + (b[2] - a[2]) * t;
    }
  }
  // suaviza a elevação
  smoothCyclic(y, 6, 3);

  const tx = new Float32Array(n);
  const tz = new Float32Array(n);
  const nx = new Float32Array(n);
  const nz = new Float32Array(n);
  const k = new Float32Array(n);
  const slope = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n;
    const b = (i + 1) % n;
    let dx = x[b] - x[a];
    let dz = z[b] - z[a];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    tx[i] = dx;
    tz[i] = dz;
    // esquerda: rotação de +90° em torno de Y (com X à direita e -Z à frente)
    nx[i] = dz;
    nz[i] = -dx;
    slope[i] = (y[b] - y[a]) / (2 * realDs);
  }
  for (let i = 0; i < n; i++) {
    k[i] = signedCurvature(x, z, i, n, 3, realDs);
  }
  smoothCyclic(k, 3, 2);

  const hw = def.width / 2;
  // zebras: onde o raio é menor que um limite
  const kerbL = new Uint8Array(n);
  const kerbR = new Uint8Array(n);
  const kerbThresh = def.kind === 'kart' ? 1 / 45 : 1 / 230;
  for (let i = 0; i < n; i++) {
    if (Math.abs(k[i]) > kerbThresh) {
      const span = Math.round(12 / realDs);
      for (let j = -span; j <= span; j++) {
        const idx = (i + j + n) % n;
        kerbL[idx] = 1;
        kerbR[idx] = 1;
      }
    }
  }

  // escape e barreiras
  const runoffL = new Uint8Array(n);
  const runoffR = new Uint8Array(n);
  const barrierL = new Float32Array(n);
  const barrierR = new Float32Array(n);
  const street = def.theme === 'cidade';
  const baseRunoff = def.kind === 'kart' ? 7 : 18;
  // curvatura "vista à frente" para áreas de escape na saída/frenagem
  for (let i = 0; i < n; i++) {
    let kAhead = 0;
    const look = Math.round((def.kind === 'kart' ? 20 : 60) / realDs);
    for (let j = 0; j < look; j++) {
      const v = k[(i + j) % n];
      if (Math.abs(v) > Math.abs(kAhead)) kAhead = v;
    }
    const heavy = Math.abs(kAhead) > (def.kind === 'kart' ? 1 / 30 : 1 / 120);
    if (street) {
      runoffL[i] = 3;
      runoffR[i] = 3;
      barrierL[i] = hw + 1.2 + (heavy ? 4 : 0);
      barrierR[i] = hw + 1.2 + (heavy ? 4 : 0);
      continue;
    }
    // lado de fora da curva fica à direita quando a curva é para a esquerda
    const outsideRight = kAhead > 0;
    const outR = heavy && outsideRight;
    const outL = heavy && !outsideRight;
    runoffR[i] = outR ? 1 : 0;
    runoffL[i] = outL ? 1 : 0;
    barrierR[i] = hw + baseRunoff + (outR ? baseRunoff * 0.9 : 0);
    barrierL[i] = hw + baseRunoff + (outL ? baseRunoff * 0.9 : 0);
  }
  // limita barreiras para não invadir outro trecho da pista
  limitBarriers(x, z, nx, nz, n, realDs, hw, barrierL, barrierR);
  smoothMin(barrierL, 4);
  smoothMin(barrierR, 4);

  // via dos boxes ao longo da reta principal
  const pitSpan = def.kind === 'kart' ? 0 : Math.min(230, trackLength * 0.055);
  let sumL = 0;
  let sumR = 0;
  const pitSamples = Math.round(pitSpan / realDs);
  for (let j = -pitSamples; j <= pitSamples; j++) {
    const idx = (j + n) % n;
    sumL += barrierL[idx];
    sumR += barrierR[idx];
  }
  const pitSide: 1 | -1 = sumR >= sumL ? -1 : 1;
  if (pitSpan > 0) {
    for (let j = -pitSamples - 4; j <= pitSamples + 4; j++) {
      const idx = (j + n) % n;
      if (pitSide === 1) {
        runoffL[idx] = 2;
        barrierL[idx] = Math.max(barrierL[idx], hw + PIT_GARAGE + 4);
      } else {
        runoffR[idx] = 2;
        barrierR[idx] = Math.max(barrierR[idx], hw + PIT_GARAGE + 4);
      }
    }
  }

  const line = computeRacingLine(x, z, nx, nz, n, hw, def.kind === 'kart' ? 0.9 : 1.6);
  const lineK = new Float32Array(n);
  {
    const lx = new Float32Array(n);
    const lz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      lx[i] = x[i] + nx[i] * line[i];
      lz[i] = z[i] + nz[i] * line[i];
    }
    for (let i = 0; i < n; i++) lineK[i] = signedCurvature(lx, lz, i, n, 2, realDs);
    smoothCyclic(lineK, 2, 2);
  }

  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (let i = 0; i < n; i++) {
    minX = Math.min(minX, x[i]);
    maxX = Math.max(maxX, x[i]);
    minZ = Math.min(minZ, z[i]);
    maxZ = Math.max(maxZ, z[i]);
  }

  return {
    def,
    n,
    ds: realDs,
    length: trackLength,
    halfWidth: hw,
    x,
    y,
    z,
    tx,
    tz,
    nx,
    nz,
    k,
    slope,
    kerbL,
    kerbR,
    runoffL,
    runoffR,
    barrierL,
    barrierR,
    line,
    lineK,
    pitSide,
    pitEntryS: trackLength - pitSpan,
    pitExitS: pitSpan,
    pitBoxS: 0,
    sectors: [trackLength / 3, (2 * trackLength) / 3],
    vertices: path.vertices,
    minX,
    maxX,
    minZ,
    maxZ,
  };
}

function signedCurvature(x: Float32Array, z: Float32Array, i: number, n: number, span: number, ds: number) {
  const a = (i - span + n) % n;
  const b = (i + span) % n;
  const ax = x[i] - x[a];
  const az = z[i] - z[a];
  const bx = x[b] - x[i];
  const bz = z[b] - z[i];
  const h1 = Math.atan2(az, ax);
  const h2 = Math.atan2(bz, bx);
  let d = h2 - h1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  // com -Z à frente, giro anti-horário visto de cima (esquerda) tem d negativo
  return -d / (span * ds);
}

function smoothCyclic(arr: Float32Array, radius: number, passes: number) {
  const n = arr.length;
  const tmp = new Float32Array(n);
  for (let p = 0; p < passes; p++) {
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = -radius; j <= radius; j++) s += arr[(i + j + n) % n];
      tmp[i] = s / (2 * radius + 1);
    }
    arr.set(tmp);
  }
}

function smoothMin(arr: Float32Array, radius: number) {
  const n = arr.length;
  const tmp = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let m = Infinity;
    for (let j = -radius; j <= radius; j++) m = Math.min(m, arr[(i + j + n) % n]);
    tmp[i] = m;
  }
  arr.set(tmp);
}

function limitBarriers(
  x: Float32Array,
  z: Float32Array,
  nx: Float32Array,
  nz: Float32Array,
  n: number,
  ds: number,
  hw: number,
  bl: Float32Array,
  br: Float32Array,
) {
  const skip = Math.round(80 / ds);
  const step = 2;
  for (let i = 0; i < n; i++) {
    let minL = Infinity;
    let minR = Infinity;
    for (let j = 0; j < n; j += step) {
      let d = Math.abs(i - j);
      d = Math.min(d, n - d);
      if (d < skip) continue;
      const dx = x[j] - x[i];
      const dz = z[j] - z[i];
      const dist = Math.hypot(dx, dz);
      if (dist > 160) continue;
      const side = dx * nx[i] + dz * nz[i];
      // apenas pontos aproximadamente na direção lateral
      if (Math.abs(side) < dist * 0.55) continue;
      if (side > 0) minL = Math.min(minL, dist);
      else minR = Math.min(minR, dist);
    }
    if (minL < Infinity) bl[i] = Math.max(hw + 1.2, Math.min(bl[i], minL / 2 - 0.5));
    if (minR < Infinity) br[i] = Math.max(hw + 1.2, Math.min(br[i], minR / 2 - 0.5));
  }
}

// Linha ideal por "elástico": minimiza a curvatura dentro dos limites da pista.
function computeRacingLine(
  x: Float32Array,
  z: Float32Array,
  nx: Float32Array,
  nz: Float32Array,
  n: number,
  hw: number,
  margin: number,
): Float32Array {
  const off = new Float32Array(n);
  const lim = hw - margin;
  const px = new Float32Array(n);
  const pz = new Float32Array(n);
  const scales = [24, 12, 6, 3, 1];
  for (const sc of scales) {
    const iters = sc > 6 ? 60 : 90;
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < n; i++) {
        px[i] = x[i] + nx[i] * off[i];
        pz[i] = z[i] + nz[i] * off[i];
      }
      for (let i = 0; i < n; i++) {
        const a = (i - sc + n) % n;
        const b = (i + sc) % n;
        const mx = (px[a] + px[b]) / 2;
        const mz = (pz[a] + pz[b]) / 2;
        const dx = mx - px[i];
        const dz = mz - pz[i];
        const proj = dx * nx[i] + dz * nz[i];
        let o = off[i] + proj * 0.55;
        if (o > lim) o = lim;
        if (o < -lim) o = -lim;
        off[i] = o;
      }
    }
  }
  smoothCyclic(off, 2, 2);
  return off;
}

// ---------- Consultas ----------

export interface TrackProjection {
  index: number;
  s: number; // distância ao longo da linha central
  lateral: number; // positivo = esquerda
  height: number;
  slope: number;
}

export function projectOnTrack(m: TrackModel, px: number, pz: number, hint: number, out: TrackProjection): TrackProjection {
  const n = m.n;
  let best = -1;
  let bestD = Infinity;
  const win = 40;
  if (hint >= 0) {
    for (let j = -win; j <= win; j++) {
      const i = (hint + j + n) % n;
      const dx = px - m.x[i];
      const dz = pz - m.z[i];
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  if (best < 0 || bestD > 60 * 60) {
    for (let i = 0; i < n; i++) {
      const dx = px - m.x[i];
      const dz = pz - m.z[i];
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  const i = best;
  const dx = px - m.x[i];
  const dz = pz - m.z[i];
  const along = dx * m.tx[i] + dz * m.tz[i];
  const lateral = dx * m.nx[i] + dz * m.nz[i];
  let s = i * m.ds + along;
  if (s < 0) s += m.length;
  if (s >= m.length) s -= m.length;
  // altura interpolada
  const f = along / m.ds;
  const j = (i + (f >= 0 ? 1 : -1) + n) % n;
  const t = Math.min(1, Math.abs(f));
  out.index = i;
  out.s = s;
  out.lateral = lateral;
  out.height = m.y[i] + (m.y[j] - m.y[i]) * t;
  out.slope = m.slope[i];
  return out;
}

export function sampleAt(m: TrackModel, s: number) {
  let ss = s % m.length;
  if (ss < 0) ss += m.length;
  const f = ss / m.ds;
  const i = Math.floor(f) % m.n;
  const j = (i + 1) % m.n;
  const t = f - Math.floor(f);
  return {
    i,
    x: m.x[i] + (m.x[j] - m.x[i]) * t,
    y: m.y[i] + (m.y[j] - m.y[i]) * t,
    z: m.z[i] + (m.z[j] - m.z[i]) * t,
    tx: m.tx[i] + (m.tx[j] - m.tx[i]) * t,
    tz: m.tz[i] + (m.tz[j] - m.tz[i]) * t,
    nx: m.nx[i] + (m.nx[j] - m.nx[i]) * t,
    nz: m.nz[i] + (m.nz[j] - m.nz[i]) * t,
    line: m.line[i] + (m.line[j] - m.line[i]) * t,
  };
}

export function surfaceAt(m: TrackModel, index: number, lateral: number): { surface: Runoff | 'track' | 'kerb'; barrier: number } {
  const hw = m.halfWidth;
  const left = lateral > 0;
  const a = Math.abs(lateral);
  const barrier = left ? m.barrierL[index] : m.barrierR[index];
  if (a <= hw) return { surface: 'track', barrier };
  const kerb = left ? m.kerbL[index] : m.kerbR[index];
  if (kerb && a <= hw + KERB_WIDTH) return { surface: 'kerb', barrier };
  // faixa pintada depois da zebra: asfalto (aderência boa, mas conta como fora dos limites)
  const apron = m.def.theme === 'cidade' ? 0 : m.def.kind === 'kart' ? 1.2 : 2.2;
  const rIdx = left ? m.runoffL[index] : m.runoffR[index];
  if (kerb && rIdx !== 2 && a <= hw + KERB_WIDTH + apron) return { surface: 'asphalt', barrier };
  const r = RUNOFFS[left ? m.runoffL[index] : m.runoffR[index]];
  return { surface: r, barrier };
}

export function deltaS(m: TrackModel, a: number, b: number) {
  // b - a no intervalo [-L/2, L/2]
  let d = b - a;
  const L = m.length;
  if (d > L / 2) d -= L;
  if (d < -L / 2) d += L;
  return d;
}
