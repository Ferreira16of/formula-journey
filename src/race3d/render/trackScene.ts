// Constrói toda a cena estática do circuito: asfalto, zebras, áreas de escape,
// terreno, barreiras, alambrados, pórtico de largada, boxes, arquibancadas,
// árvores, prédios, água, placas e postos de fiscais.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TrackModel } from '../track/trackModel';
import { KERB_WIDTH, PIT_OFFSET, PIT_GARAGE, RUNOFFS, deltaS } from '../track/trackModel';
import {
  asphaltTexture,
  asphaltRoughness,
  grassTexture,
  gravelTexture,
  concreteTexture,
  tyreWallTexture,
  armcoTexture,
  fenceTexture,
  sponsorTexture,
  SPONSOR_COUNT,
  crowdTexture,
  windowsTexture,
  checkerTexture,
} from './textures';

export type Quality = 'baixo' | 'medio' | 'alto' | 'ultra';

export interface TrackSceneHandles {
  group: THREE.Group;
  startLights: THREE.MeshStandardMaterial[];
  marshalPanels: { s: number; mat: THREE.MeshStandardMaterial }[];
  roadMat: THREE.MeshStandardMaterial;
  runoffAsphaltMat: THREE.MeshStandardMaterial;
  waterLevel: number | null;
  setWetness: (w: number) => void;
  dispose: () => void;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- utilitários de geometria ----------

interface RibbonOpts {
  inner: (i: number) => number; // deslocamento lateral (positivo = esquerda)
  outer: (i: number) => number;
  y?: (i: number, side: 0 | 1) => number;
  include?: (i: number) => boolean;
  uScale?: number; // metros por repetição na largura (0 = 0..1)
  vScale: number; // metros por repetição ao longo
  colors?: (i: number) => [number, number, number];
  range?: [number, number]; // índices (pode passar do n para fechar)
}

function ribbon(t: TrackModel, o: RibbonOpts): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const nrm: number[] = [];
  const n = t.n;
  const [a, b] = o.range ?? [0, n];
  for (let k = a; k < b; k++) {
    const i = ((k % n) + n) % n;
    const j = (i + 1) % n;
    if (o.include && !o.include(i)) continue;
    const pts: number[][] = [];
    for (const idx of [i, j]) {
      const li = o.inner(idx);
      const lo = o.outer(idx);
      const yi = t.y[idx] + (o.y ? o.y(idx, 0) : 0);
      const yo = t.y[idx] + (o.y ? o.y(idx, 1) : 0);
      pts.push([t.x[idx] + t.nx[idx] * li, yi, t.z[idx] + t.nz[idx] * li, li]);
      pts.push([t.x[idx] + t.nx[idx] * lo, yo, t.z[idx] + t.nz[idx] * lo, lo]);
    }
    const sI = k * t.ds;
    const sJ = (k + 1) * t.ds;
    const v0 = sI / o.vScale;
    const v1 = sJ / o.vScale;
    const uOf = (lat: number, edge: number) => (o.uScale ? lat / o.uScale : edge);
    // tri 1: i_in, i_out, j_in ; tri 2: i_out, j_out, j_in (ordem para normal +Y)
    const quad = [
      [pts[0], uOf(pts[0][3], 0), v0],
      [pts[2], uOf(pts[2][3], 0), v1],
      [pts[1], uOf(pts[1][3], 1), v0],
      [pts[1], uOf(pts[1][3], 1), v0],
      [pts[2], uOf(pts[2][3], 0), v1],
      [pts[3], uOf(pts[3][3], 1), v1],
    ] as [number[], number, number][];
    // garante normal para cima
    const p0 = quad[0][0];
    const p1 = quad[1][0];
    const p2 = quad[2][0];
    const cy = (p1[2] - p0[2]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[2] - p0[2]);
    const order = cy >= 0 ? [0, 1, 2, 3, 4, 5] : [0, 2, 1, 3, 5, 4];
    const c = o.colors ? o.colors(i) : null;
    for (const q of order) {
      const [p, u, v] = quad[q];
      pos.push(p[0], p[1], p[2]);
      uv.push(u, v);
      nrm.push(0, 1, 0);
      if (c) col.push(c[0], c[1], c[2]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  if (o.colors) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

interface WallOpts {
  lat: (i: number) => number;
  height: number;
  base?: number;
  include: (i: number) => boolean;
  vScale: number;
  step?: number;
}

function wall(t: TrackModel, o: WallOpts): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const n = t.n;
  const step = o.step ?? 1;
  for (let i = 0; i < n; i += step) {
    const j = (i + step) % n;
    if (!o.include(i)) continue;
    const la = o.lat(i);
    const lb = o.lat(j);
    const ax = t.x[i] + t.nx[i] * la;
    const az = t.z[i] + t.nz[i] * la;
    const bx = t.x[j] + t.nx[j] * lb;
    const bz = t.z[j] + t.nz[j] * lb;
    const ya = t.y[i] + (o.base ?? 0);
    const yb = t.y[j] + (o.base ?? 0);
    const u0 = (i * t.ds) / o.vScale;
    const u1 = ((i + step) * t.ds) / o.vScale;
    pos.push(ax, ya, az, bx, yb, bz, ax, ya + o.height, az, bx, yb, bz, bx, yb + o.height, bz, ax, ya + o.height, az);
    uv.push(u0, 0, u1, 0, u0, 1, u1, 0, u1, 1, u0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function mesh(g: THREE.BufferGeometry, m: THREE.Material, shadows: { cast?: boolean; receive?: boolean } = {}) {
  const me = new THREE.Mesh(g, m);
  me.castShadow = !!shadows.cast;
  me.receiveShadow = shadows.receive ?? true;
  me.matrixAutoUpdate = false;
  me.updateMatrix();
  return me;
}

// copas de árvore com várias partes e superfície irregular
function treeCrown(kind: 'pine' | 'palm' | 'round'): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  if (kind === 'pine') {
    const layers: [number, number, number][] = [
      [1, 1.0, -0.6],
      [0.8, 0.9, -0.12],
      [0.6, 0.8, 0.34],
      [0.36, 0.62, 0.76],
    ];
    for (const [r, h, y] of layers) {
      const c = new THREE.ConeGeometry(r, h, 10, 2);
      c.translate(0, y, 0);
      parts.push(c.toNonIndexed());
    }
  } else if (kind === 'palm') {
    for (let k = 0; k < 9; k++) {
      const f = new THREE.PlaneGeometry(0.34, 1.5, 1, 4);
      const pa = f.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pa.count; i++) {
        const yy = pa.getY(i) + 0.75; // 0..1.5 ao longo da folha
        pa.setZ(i, -yy * yy * 0.28); // curva caindo
        pa.setX(i, pa.getX(i) * (1 - yy / 1.9));
      }
      f.translate(0, 0.75, 0);
      f.rotateX(-1.15 + (k % 3) * 0.12);
      f.rotateY((k / 9) * Math.PI * 2);
      parts.push(f.toNonIndexed());
    }
  } else {
    const blobs: [number, number, number, number][] = [
      [0, 0, 0, 0.78],
      [0.42, -0.12, 0.18, 0.58],
      [-0.38, -0.05, -0.22, 0.6],
      [0.05, 0.38, -0.1, 0.55],
      [-0.12, -0.2, 0.42, 0.5],
    ];
    for (const [x, y, z, r] of blobs) {
      const b = new THREE.IcosahedronGeometry(r, 1);
      b.translate(x, y, z);
      parts.push(b.toNonIndexed());
    }
  }
  const g = mergeGeometries(parts.map((p) => {
    for (const k of Object.keys(p.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') p.deleteAttribute(k);
    if (!p.attributes.uv) p.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.attributes.position.count * 2), 2));
    return p;
  }))!;
  if (kind !== 'palm') {
    // irregularidade orgânica
    const pa = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i);
      const y = pa.getY(i);
      const z = pa.getZ(i);
      const n = 1 + Math.sin(x * 7.3 + y * 3.1) * 0.07 + Math.sin(z * 6.1 - y * 5.3) * 0.06;
      pa.setXYZ(i, x * n, y, z * n);
    }
  }
  g.computeVertexNormals();
  return g;
}

// borracha da linha ideal: suave nas bordas (sem parecer sombra)
function rubberAlpha(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 4;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0, '#000');
  g.addColorStop(0.3, '#999');
  g.addColorStop(0.5, '#fff');
  g.addColorStop(0.7, '#999');
  g.addColorStop(1, '#000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 4);
  const t = new THREE.CanvasTexture(c);
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- cena ----------

export function buildTrackScene(t: TrackModel, quality: Quality, showGrid: boolean, gridCount: number): TrackSceneHandles {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const theme = t.def.theme;
  const hw = t.halfWidth;
  const R = rng(t.def.id.length * 977 + t.n);
  const hi = quality === 'alto' || quality === 'ultra';

  // ---- materiais ----
  const asphalt = asphaltTexture();
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphalt,
    roughnessMap: asphaltRoughness(),
    roughness: 0.92,
    metalness: 0.0,
    color: new THREE.Color('#9a9da3'),
    envMapIntensity: 0.4,
  });
  const runoffAsphaltMat = new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.95, color: new THREE.Color('#7f8389'), envMapIntensity: 0.3 });
  const grassMat = new THREE.MeshStandardMaterial({ map: grassTexture(theme), roughness: 0.95, color: '#a7b896' });
  const gravelMat = new THREE.MeshStandardMaterial({ map: gravelTexture(), roughness: 1 });
  const lineMat = new THREE.MeshStandardMaterial({ color: '#f2f2f2', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  const kerbMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: '#000000', alphaMap: rubberAlpha(), transparent: true, opacity: 0.13, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const tyreMat = new THREE.MeshStandardMaterial({ map: tyreWallTexture(), roughness: 0.9 });
  const armcoMat = new THREE.MeshStandardMaterial({ map: armcoTexture(), roughness: 0.35, metalness: 0.75 });
  const concMat = new THREE.MeshStandardMaterial({ map: concreteTexture(), roughness: 0.9 });
  const fenceMat = new THREE.MeshStandardMaterial({ map: fenceTexture(), transparent: true, alphaTest: 0.2, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6 });
  disposables.push(roadMat, runoffAsphaltMat, grassMat, gravelMat, lineMat, kerbMat, rubberMat, tyreMat, armcoMat, concMat, fenceMat);

  // ---- terreno ----
  const margin = 450;
  const minX = t.minX - margin;
  const maxX = t.maxX + margin;
  const minZ = t.minZ - margin;
  const maxZ = t.maxZ + margin;
  const res = quality === 'baixo' ? 90 : quality === 'medio' ? 130 : 170;
  const gw = res;
  const gh = Math.max(20, Math.round((res * (maxZ - minZ)) / (maxX - minX)));
  const distGrid = new Float32Array((gw + 1) * (gh + 1));
  const heightGrid = new Float32Array((gw + 1) * (gh + 1));
  let avgY = 0;
  let minY = Infinity;
  for (let i = 0; i < t.n; i++) {
    avgY += t.y[i];
    minY = Math.min(minY, t.y[i]);
  }
  avgY /= t.n;
  const stepS = 3;
  for (let gy = 0; gy <= gh; gy++) {
    for (let gx = 0; gx <= gw; gx++) {
      const x = minX + ((maxX - minX) * gx) / gw;
      const z = minZ + ((maxZ - minZ) * gy) / gh;
      let best = Infinity;
      let bi = 0;
      for (let i = 0; i < t.n; i += stepS) {
        const dx = x - t.x[i];
        const dz = z - t.z[i];
        const d = dx * dx + dz * dz;
        if (d < best) {
          best = d;
          bi = i;
        }
      }
      const d = Math.sqrt(best);
      const k = gy * (gw + 1) + gx;
      distGrid[k] = d;
      const near = t.y[bi];
      const blend = Math.min(1, Math.max(0, (d - 60) / 260));
      let h = near * (1 - blend) + avgY * blend;
      // colinas ao longe
      h += Math.max(0, d - 140) * 0.02 * (Math.sin(x * 0.006) + Math.cos(z * 0.005) + 1.2) * (theme === 'montanha' ? 2.4 : 0.8);
      if (d < 140) h -= 0.25;
      heightGrid[k] = h;
    }
  }
  // água
  let waterLevel: number | null = null;
  if (theme === 'costa' || theme === 'lago') {
    waterLevel = minY - 1.6;
    for (let gy = 0; gy <= gh; gy++) {
      for (let gx = 0; gx <= gw; gx++) {
        const x = minX + ((maxX - minX) * gx) / gw;
        const z = minZ + ((maxZ - minZ) * gy) / gh;
        const k = gy * (gw + 1) + gx;
        const inWater = theme === 'costa' ? z > t.maxZ + 70 : x < t.minX - 90;
        if (inWater && distGrid[k] > 70) heightGrid[k] = Math.min(heightGrid[k], waterLevel - 3 - Math.min(10, (distGrid[k] - 70) * 0.05));
      }
    }
  }
  {
    const g = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ, gw, gh);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    const uvs = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const gx = i % (gw + 1);
      const gy = Math.floor(i / (gw + 1));
      p.setXYZ(i, minX + ((maxX - minX) * gx) / gw, heightGrid[gy * (gw + 1) + gx], minZ + ((maxZ - minZ) * gy) / gh);
      uvs.setXY(i, ((maxX - minX) * gx) / gw / 18, ((maxZ - minZ) * gy) / gh / 18);
    }
    g.computeVertexNormals();
    const terrainMat = new THREE.MeshStandardMaterial({ map: grassTexture(theme), roughness: 1, color: theme === 'costa' ? '#cbbf97' : '#97a886' });
    disposables.push(g, terrainMat);
    group.add(mesh(g, terrainMat));
  }
  const terrainDist = (x: number, z: number) => {
    const gx = Math.round(((x - minX) / (maxX - minX)) * gw);
    const gy = Math.round(((z - minZ) / (maxZ - minZ)) * gh);
    if (gx < 0 || gy < 0 || gx > gw || gy > gh) return 0;
    return distGrid[gy * (gw + 1) + gx];
  };
  const terrainH = (x: number, z: number) => {
    const fx = ((x - minX) / (maxX - minX)) * gw;
    const fz = ((z - minZ) / (maxZ - minZ)) * gh;
    const gx = Math.max(0, Math.min(gw - 1, Math.floor(fx)));
    const gy = Math.max(0, Math.min(gh - 1, Math.floor(fz)));
    const tx = fx - gx;
    const tz = fz - gy;
    const h00 = heightGrid[gy * (gw + 1) + gx];
    const h10 = heightGrid[gy * (gw + 1) + gx + 1];
    const h01 = heightGrid[(gy + 1) * (gw + 1) + gx];
    const h11 = heightGrid[(gy + 1) * (gw + 1) + gx + 1];
    return h00 * (1 - tx) * (1 - tz) + h10 * tx * (1 - tz) + h01 * (1 - tx) * tz + h11 * tx * tz;
  };
  if (waterLevel !== null) {
    const g = new THREE.PlaneGeometry(6000, 6000);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshStandardMaterial({ color: theme === 'costa' ? '#1f6f8b' : '#1d3f4f', roughness: 0.08, metalness: 0.2, envMapIntensity: 1.2, transparent: true, opacity: 0.92 });
    disposables.push(g, m);
    const w = mesh(g, m);
    w.position.set((t.minX + t.maxX) / 2, waterLevel, (t.minZ + t.maxZ) / 2);
    w.updateMatrix();
    group.add(w);
  }

  // ---- asfalto ----
  const road = ribbon(t, { inner: () => -hw, outer: () => hw, y: () => 0.06, uScale: 8, vScale: 8 });
  disposables.push(road);
  group.add(mesh(road, roadMat));
  // linha emborrachada
  const rub = ribbon(t, { inner: (i) => t.line[i] - 1.3, outer: (i) => t.line[i] + 1.3, y: () => 0.075, vScale: 10, uScale: 0 });
  disposables.push(rub);
  group.add(mesh(rub, rubberMat));
  // faixas brancas de borda
  for (const side of [1, -1]) {
    const g = ribbon(t, { inner: () => side * (hw - 0.45), outer: () => side * (hw - 0.15), y: () => 0.08, vScale: 10 });
    disposables.push(g);
    group.add(mesh(g, lineMat));
  }
  // linha de largada (quadriculada) e grid
  {
    const checker = new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3 });
    checker.map!.repeat.set(hw * 2 / 1.2, 1);
    const g = ribbon(t, { inner: () => -hw, outer: () => hw, y: () => 0.085, vScale: t.ds, range: [0, 1], uScale: 0 });
    disposables.push(g, checker);
    const m = mesh(g, checker);
    group.add(m);
    if (showGrid) {
      const kart = t.def.kind === 'kart';
      const spacing = kart ? 4.6 : 9;
      for (let i = 0; i < gridCount; i++) {
        const s = t.length - 6 - i * spacing - (i % 2 === 1 ? spacing * 0.5 : 0);
        const idx = Math.floor(s / t.ds) % t.n;
        const side = i % 2 === 0 ? 1 : -1;
        const lat = side * hw * 0.42;
        const w = kart ? 1.5 : 2.1;
        const g2 = new THREE.PlaneGeometry(w, 0.28);
        g2.rotateX(-Math.PI / 2);
        disposables.push(g2);
        const mk = new THREE.Mesh(g2, lineMat);
        const fwd = (kart ? 1.2 : 2.6) / t.ds;
        const j = (idx + Math.round(fwd)) % t.n;
        mk.position.set(t.x[j] + t.nx[j] * lat, t.y[j] + 0.085, t.z[j] + t.nz[j] * lat);
        mk.rotation.y = Math.atan2(-t.tx[j], -t.tz[j]);
        mk.receiveShadow = true;
        group.add(mk);
      }
    }
  }
  // zebras
  for (const side of [1, -1]) {
    const flags = side === 1 ? t.kerbL : t.kerbR;
    const g = ribbon(t, {
      inner: () => side * (hw - 0.05),
      outer: () => side * (hw + KERB_WIDTH),
      y: (_i, s) => (s === 0 ? 0.075 : 0.13),
      include: (i) => flags[i] === 1,
      vScale: 4,
      colors: (i) => (Math.floor((i * t.ds) / 2) % 2 === 0 ? [0.85, 0.08, 0.06] : [0.95, 0.95, 0.95]),
    });
    disposables.push(g);
    group.add(mesh(g, kerbMat));
  }
  // áreas de escape
  for (const side of [1, -1]) {
    const kerb = side === 1 ? t.kerbL : t.kerbR;
    const run = side === 1 ? t.runoffL : t.runoffR;
    const bar = side === 1 ? t.barrierL : t.barrierR;
    const inner = (i: number) => side * (hw + (kerb[i] ? KERB_WIDTH - 0.05 : 0));
    const outer = (i: number) => side * (bar[i] + 1.5);
    for (const [type, mat] of [
      [0, grassMat],
      [1, gravelMat],
      [2, runoffAsphaltMat],
      [3, runoffAsphaltMat],
    ] as [number, THREE.Material][]) {
      const g = ribbon(t, { inner, outer, y: () => 0.03, include: (i) => run[i] === type, uScale: 10, vScale: 10 });
      if ((g.attributes.position as THREE.BufferAttribute).count === 0) continue;
      disposables.push(g);
      group.add(mesh(g, mat));
    }
    void RUNOFFS;
  }
  // faixa pintada depois das zebras (padrão de circuitos modernos)
  if (theme !== 'cidade') {
    const apronMat = new THREE.MeshStandardMaterial({ color: t.def.kind === 'kart' ? '#2a6fb5' : '#2f7d4a', roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -1 });
    disposables.push(apronMat);
    for (const side of [1, -1]) {
      const kerb = side === 1 ? t.kerbL : t.kerbR;
      const run = side === 1 ? t.runoffL : t.runoffR;
      const w = t.def.kind === 'kart' ? 1.2 : 2.2;
      const g = ribbon(t, {
        inner: () => side * (hw + KERB_WIDTH - 0.05),
        outer: () => side * (hw + KERB_WIDTH + w),
        y: () => 0.05,
        include: (i) => kerb[i] === 1 && run[i] !== 2,
        vScale: 10,
      });
      if ((g.attributes.position as THREE.BufferAttribute).count) {
        disposables.push(g);
        group.add(mesh(g, apronMat));
      }
    }
  }
  // placas de distância (200/100/50 m) antes das freadas fortes
  {
    const boardTex = (n: number) => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#f4f4f4';
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 120, 120);
      ctx.fillStyle = '#111';
      ctx.font = '800 64px "Barlow Condensed", Arial Narrow, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(n), 64, 68);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      return tx;
    };
    const dists = t.def.kind === 'kart' ? [50] : [200, 100, 50];
    const mats = new Map<number, THREE.MeshStandardMaterial>();
    for (const d of dists) {
      const m = new THREE.MeshStandardMaterial({ map: boardTex(d), roughness: 0.6 });
      mats.set(d, m);
      disposables.push(m);
    }
    const boardGeo = new THREE.PlaneGeometry(1.3, 1.3);
    const postGeo = new THREE.BoxGeometry(0.08, 1.2, 0.08);
    const postMat = new THREE.MeshStandardMaterial({ color: '#777', roughness: 0.6 });
    disposables.push(boardGeo, postGeo, postMat);
    // curvas que vêm depois de uma reta
    const straight = Math.round((t.def.kind === 'kart' ? 60 : 220) / t.ds);
    const tight = t.def.kind === 'kart' ? 1 / 22 : 1 / 90;
    for (let i = 0; i < t.n; i++) {
      if (Math.abs(t.k[i]) < tight) continue;
      let calm = true;
      for (let j = 1; j <= straight; j++) {
        if (Math.abs(t.k[(i - j + t.n) % t.n]) > tight * 0.35) {
          calm = false;
          break;
        }
      }
      if (!calm) continue;
      const outside = t.k[i] > 0 ? -1 : 1; // lado de fora da curva
      for (const d of dists) {
        const j = (i - Math.round(d / t.ds) + t.n) % t.n;
        const bar = outside === 1 ? t.barrierL[j] : t.barrierR[j];
        const lat = outside * Math.min(bar - 0.6, hw + 6);
        const x = t.x[j] + t.nx[j] * lat;
        const z = t.z[j] + t.nz[j] * lat;
        const b = new THREE.Mesh(boardGeo, mats.get(d)!);
        b.position.set(x, t.y[j] + 1.65, z);
        b.rotation.y = Math.atan2(-t.tx[j], -t.tz[j]); // de frente para quem chega
        group.add(b);
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(x, t.y[j] + 0.6, z);
        group.add(post);
      }
      i += straight; // uma série de placas por curva
    }
  }

  // ---- barreiras ----
  const street = theme === 'cidade';
  for (const side of [1, -1]) {
    const bar = side === 1 ? t.barrierL : t.barrierR;
    const run = side === 1 ? t.runoffL : t.runoffR;
    const lat = (i: number) => side * (bar[i] + 0.2);
    const isPit = (i: number) => run[i] === 2;
    const tyreAt = (i: number) => !street && run[i] === 1;
    const concAt = (i: number) => street || isPit(i);
    const armcoAt = (i: number) => !street && !tyreAt(i) && !isPit(i);
    const gT = wall(t, { lat, height: 1.0, include: tyreAt, vScale: 3 });
    const gA = wall(t, { lat, height: 0.95, base: 0.05, include: armcoAt, vScale: 4 });
    const gC = wall(t, { lat, height: 1.1, include: concAt, vScale: 6 });
    disposables.push(gT, gA, gC);
    group.add(mesh(gT, tyreMat, { cast: hi }));
    group.add(mesh(gA, armcoMat, { cast: hi }));
    group.add(mesh(gC, concMat, { cast: hi }));
    // alambrado
    const fenceAt = (i: number) => street || isPit(i) || (i * t.ds) % 600 < 220;
    const gF = wall(t, { lat: (i) => side * (bar[i] + 0.5), height: 3.2, base: 1.0, include: fenceAt, vScale: 3, step: 2 });
    disposables.push(gF);
    if (quality !== 'baixo') group.add(mesh(gF, fenceMat, { receive: false }));
  }

  // muro dos boxes e via dos boxes
  if (t.pitExitS > 0) {
    const ps = t.pitSide;
    const spanIdx = Math.round(t.pitExitS / t.ds);
    const range: [number, number] = [-spanIdx - 2, spanIdx + 2];
    const pitLane = ribbon(t, { inner: () => ps * (hw + 2.4), outer: () => ps * (hw + PIT_GARAGE), y: () => 0.05, uScale: 8, vScale: 8, range });
    disposables.push(pitLane);
    group.add(mesh(pitLane, roadMat));
    const pitLine = ribbon(t, { inner: () => ps * (hw + PIT_OFFSET + 1.7), outer: () => ps * (hw + PIT_OFFSET + 1.95), y: () => 0.07, vScale: 10, range });
    disposables.push(pitLine);
    group.add(mesh(pitLine, lineMat));
    const inPit = (i: number) => Math.abs(deltaS(t, 0, i * t.ds)) < t.pitExitS - 10;
    const pw = wall(t, { lat: () => ps * (hw + 2.6), height: 1.05, include: inPit, vScale: 6 });
    disposables.push(pw);
    group.add(mesh(pw, concMat, { cast: hi }));
    // prédio dos boxes
    const boxDepth = 14;
    const garages = Math.floor((t.pitExitS * 2 - 40) / 10);
    const garageMat = new THREE.MeshStandardMaterial({ color: '#1a1f27', roughness: 0.6 });
    const shellMat = new THREE.MeshStandardMaterial({ color: '#d7dbe0', roughness: 0.5, metalness: 0.1 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#203040', roughness: 0.05, metalness: 0.6, envMapIntensity: 1.5 });
    disposables.push(garageMat, shellMat, glassMat);
    const teamColors = ['#c8102e', '#003da5', '#ff8000', '#00a19c', '#006f62', '#2b2d42', '#ffd100', '#7b2cbf', '#e5e5e5', '#00b2ff'];
    for (let g = 0; g < garages; g++) {
      const s = -t.pitExitS + 20 + g * 10 + 5;
      const i = Math.floor((((s % t.length) + t.length) % t.length) / t.ds);
      const lat = ps * (hw + PIT_GARAGE + boxDepth / 2);
      const cx = t.x[i] + t.nx[i] * lat;
      const cz = t.z[i] + t.nz[i] * lat;
      const yaw = Math.atan2(-t.tx[i], -t.tz[i]);
      const box = new THREE.Mesh(new THREE.BoxGeometry(9.7, 6, boxDepth), shellMat);
      box.position.set(cx, t.y[i] + 3, cz);
      box.rotation.y = yaw + Math.PI / 2;
      box.castShadow = hi;
      box.receiveShadow = true;
      group.add(box);
      disposables.push(box.geometry);
      const doorLat = ps * (hw + PIT_GARAGE - 0.02);
      const door = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.6), garageMat);
      door.position.set(t.x[i] + t.nx[i] * doorLat, t.y[i] + 2.4, t.z[i] + t.nz[i] * doorLat);
      door.rotation.y = yaw + (ps === 1 ? -Math.PI / 2 : Math.PI / 2) + Math.PI;
      group.add(door);
      disposables.push(door.geometry);
      const stripeMat = new THREE.MeshStandardMaterial({ color: teamColors[g % teamColors.length], roughness: 0.4 });
      disposables.push(stripeMat);
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(9.7, 0.9), stripeMat);
      stripe.position.set(t.x[i] + t.nx[i] * (doorLat + ps * -0.01), t.y[i] + 5.3, t.z[i] + t.nz[i] * (doorLat + ps * -0.01));
      stripe.rotation.y = door.rotation.y;
      group.add(stripe);
      disposables.push(stripe.geometry);
    }
    // andar superior envidraçado
    {
      const midI = 0;
      const lat = ps * (hw + PIT_GARAGE + boxDepth / 2);
      const len = Math.max(40, garages * 10);
      const g = new THREE.BoxGeometry(len, 4, boxDepth * 0.9);
      const m = new THREE.Mesh(g, glassMat);
      m.position.set(t.x[midI] + t.nx[midI] * lat, t.y[midI] + 8, t.z[midI] + t.nz[midI] * lat);
      m.rotation.y = Math.atan2(-t.tx[midI], -t.tz[midI]) + Math.PI / 2;
      m.castShadow = hi;
      group.add(m);
      disposables.push(g);
    }
  }

  // ---- pórtico de largada ----
  const startLights: THREE.MeshStandardMaterial[] = [];
  {
    const i = Math.round(t.length - 2 / t.ds) % t.n;
    const yaw = Math.atan2(-t.tx[i], -t.tz[i]);
    const gantry = new THREE.Group();
    gantry.position.set(t.x[i], t.y[i], t.z[i]);
    gantry.rotation.y = yaw;
    const steel = new THREE.MeshStandardMaterial({ color: '#2a2f38', roughness: 0.4, metalness: 0.7 });
    const panelMat = new THREE.MeshStandardMaterial({ color: '#0b0d10', roughness: 0.6 });
    disposables.push(steel, panelMat);
    const span = hw + 2.5;
    for (const sd of [1, -1]) {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7.5, 0.5), steel);
      pole.position.set(-sd * span, 3.75, 0);
      pole.castShadow = true;
      gantry.add(pole);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.5, 0.8, 0.8), steel);
    beam.position.set(0, 7.2, 0);
    beam.castShadow = true;
    gantry.add(beam);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.5, 0.4), panelMat);
    panel.position.set(0, 6.1, 0.3);
    gantry.add(panel);
    const bulbGeo = new THREE.CircleGeometry(0.22, 20);
    for (let k = 0; k < 5; k++) {
      const m = new THREE.MeshStandardMaterial({ color: '#300', emissive: '#ff1a1a', emissiveIntensity: 0, roughness: 0.3 });
      startLights.push(m);
      disposables.push(m);
      for (const row of [0.3, -0.3]) {
        const b = new THREE.Mesh(bulbGeo, m);
        b.position.set(-2.4 + k * 1.2, 6.1 + row, 0.51);
        gantry.add(b);
      }
    }
    // faixa de patrocínio
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(span * 2, 1.1), new THREE.MeshStandardMaterial({ map: sponsorTexture(10), roughness: 0.6 }));
    banner.position.set(0, 7.9, 0.41);
    gantry.add(banner);
    const banner2 = banner.clone();
    banner2.rotation.y = Math.PI;
    banner2.position.z = -0.41;
    gantry.add(banner2);
    group.add(gantry);
  }

  // ---- placas de patrocínio ----
  {
    const geo = new THREE.PlaneGeometry(9, 1.6);
    disposables.push(geo);
    const mats = Array.from({ length: SPONSOR_COUNT }, (_, k) => new THREE.MeshStandardMaterial({ map: sponsorTexture(k), roughness: 0.6 }));
    disposables.push(...mats);
    let k = 0;
    const every = Math.round((t.def.kind === 'kart' ? 45 : 90) / t.ds);
    for (let i = 0; i < t.n; i += every) {
      if (Math.abs(t.k[i]) > 1 / 150) continue;
      for (const side of [1, -1]) {
        if (R() < 0.35) continue;
        const bar = side === 1 ? t.barrierL[i] : t.barrierR[i];
        const lat = side * (bar + 0.15);
        const b = new THREE.Mesh(geo, mats[k++ % mats.length]);
        b.position.set(t.x[i] + t.nx[i] * lat, t.y[i] + 1.9, t.z[i] + t.nz[i] * lat);
        // vira para a pista
        b.lookAt(t.x[i], t.y[i] + 1.9, t.z[i]);
        group.add(b);
      }
    }
  }

  // ---- arquibancadas ----
  {
    const crowd = new THREE.MeshStandardMaterial({ map: crowdTexture(), roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#e8ebef', roughness: 0.5, metalness: 0.3 });
    const structMat = new THREE.MeshStandardMaterial({ color: '#8b929c', roughness: 0.7 });
    disposables.push(crowd, roofMat, structMat);
    const spots: { i: number; side: number }[] = [];
    const opp = (t.pitSide * -1) as 1 | -1;
    spots.push({ i: Math.floor(t.n * 0.985) % t.n, side: opp });
    spots.push({ i: Math.floor(t.n * 0.03), side: opp });
    // mais arquibancadas em freadas fortes
    const count = quality === 'baixo' ? 3 : 7;
    for (let i = 0; i < t.n && spots.length < count; i += Math.round(60 / t.ds)) {
      if (Math.abs(t.k[i]) > 1 / 60 && R() < 0.5) spots.push({ i, side: t.k[i] > 0 ? -1 : 1 });
    }
    for (const sp of spots) {
      const i = sp.i;
      const bar = sp.side === 1 ? t.barrierL[i] : t.barrierR[i];
      if (bar < hw + 6) continue;
      const len = t.def.kind === 'kart' ? 30 : 70;
      const depth = 14;
      const lat = sp.side * (bar + 4 + depth / 2);
      const cx = t.x[i] + t.nx[i] * lat;
      const cz = t.z[i] + t.nz[i] * lat;
      if (terrainDist(cx, cz) < bar - 1) continue;
      const g = new THREE.Group();
      g.position.set(cx, t.y[i], cz);
      g.lookAt(t.x[i], t.y[i], t.z[i]);
      // degraus inclinados com público
      const seats = new THREE.Mesh(new THREE.PlaneGeometry(len, Math.hypot(depth, 9)), crowd);
      seats.position.set(0, 5, 0);
      seats.rotation.x = -Math.atan2(9, depth);
      seats.receiveShadow = true;
      g.add(seats);
      const back = new THREE.Mesh(new THREE.BoxGeometry(len, 10, 0.6), structMat);
      back.position.set(0, 5, -depth / 2);
      back.castShadow = hi;
      g.add(back);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 2, 0.35, depth + 3), roofMat);
      roof.position.set(0, 13, 0.5);
      roof.rotation.x = 0.08;
      roof.castShadow = hi;
      g.add(roof);
      for (const sx of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.5, 13, 0.5), structMat);
        col.position.set((sx * len) / 2, 6.5, -depth / 2 + 0.6);
        g.add(col);
      }
      group.add(g);
    }
  }

  // ---- postos de fiscais ----
  const marshalPanels: { s: number; mat: THREE.MeshStandardMaterial }[] = [];
  {
    const hut = new THREE.BoxGeometry(2.2, 2.4, 2.2);
    const hutMat = new THREE.MeshStandardMaterial({ color: '#f0f0f0', roughness: 0.6 });
    const pGeo = new THREE.PlaneGeometry(1.4, 0.9);
    disposables.push(hut, hutMat, pGeo);
    const every = Math.round((t.def.kind === 'kart' ? 140 : 260) / t.ds);
    for (let i = Math.round(every / 2); i < t.n; i += every) {
      const side = t.k[i] > 0 ? -1 : 1; // lado de fora
      const bar = side === 1 ? t.barrierL[i] : t.barrierR[i];
      const lat = side * (bar + 2.2);
      const h = new THREE.Mesh(hut, hutMat);
      h.position.set(t.x[i] + t.nx[i] * lat, t.y[i] + 1.2, t.z[i] + t.nz[i] * lat);
      h.lookAt(t.x[i], t.y[i] + 1.2, t.z[i]);
      group.add(h);
      const m = new THREE.MeshStandardMaterial({ color: '#111', emissive: '#00ff55', emissiveIntensity: 0, roughness: 0.4 });
      disposables.push(m);
      const p = new THREE.Mesh(pGeo, m);
      const plat = side * (bar - 0.05);
      p.position.set(t.x[i] + t.nx[i] * plat, t.y[i] + 2.4, t.z[i] + t.nz[i] * plat);
      p.lookAt(t.x[(i + 8) % t.n], t.y[i] + 2.4, t.z[(i + 8) % t.n]);
      group.add(p);
      marshalPanels.push({ s: i * t.ds, mat: m });
    }
  }

  // ---- árvores / prédios ----
  {
    const treeCount = quality === 'baixo' ? 450 : quality === 'medio' ? 1000 : quality === 'alto' ? 1600 : 2400;
    const kind = theme === 'tropical' || theme === 'costa' ? 'palm' : theme === 'montanha' || theme === 'lago' ? 'pine' : 'round';
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.32, 1, 6);
    trunkGeo.translate(0, 0.5, 0);
    const crownGeo = treeCrown(kind);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5a4030', roughness: 1 });
    const crownMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, side: kind === 'palm' ? THREE.DoubleSide : THREE.FrontSide });
    disposables.push(trunkGeo, crownGeo, trunkMat, crownMat);
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    trunks.castShadow = quality === 'ultra';
    crowns.castShadow = quality === 'ultra';
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const col = new THREE.Color();
    let placed = 0;
    let tries = 0;
    const palette = kind === 'pine' ? ['#1f4d2b', '#2a5b34', '#17402a', '#2f6a3c'] : kind === 'palm' ? ['#3d7a2a', '#4f8a2f', '#2f6a22'] : ['#3f7d32', '#5a8f3a', '#2f6a2a', '#6b9a40', '#4d7f2e'];
    while (placed < treeCount && tries < treeCount * 12) {
      tries++;
      const x = minX + R() * (maxX - minX);
      const z = minZ + R() * (maxZ - minZ);
      const d = terrainDist(x, z);
      const minD = (t.def.kind === 'kart' ? 18 : 45) + R() * 30;
      if (d < minD) continue;
      if (theme === 'cidade' && d < 160) continue;
      const hgt = terrainH(x, z);
      if (waterLevel !== null && hgt < waterLevel + 0.3) continue;
      // grupos naturais
      if (Math.sin(x * 0.013) * Math.cos(z * 0.011) < -0.35 && R() < 0.8) continue;
      const size = kind === 'pine' ? 5 + R() * 9 : kind === 'palm' ? 7 + R() * 6 : 4 + R() * 6;
      sc.set(1, size * (kind === 'palm' ? 1 : 0.45), 1);
      v.set(x, hgt, z);
      q.identity();
      m4.compose(v, q, sc);
      trunks.setMatrixAt(placed, m4);
      const cs = kind === 'pine' ? size * 0.32 : kind === 'palm' ? size * 0.35 : size * 0.42;
      v.set(x, hgt + size * (kind === 'palm' ? 1 : kind === 'pine' ? 0.62 : 0.6), z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28);
      sc.set(cs, kind === 'pine' ? cs * 1.6 : cs * (0.85 + R() * 0.3), cs);
      m4.compose(v, q, sc);
      crowns.setMatrixAt(placed, m4);
      col.set(palette[Math.floor(R() * palette.length)]);
      col.offsetHSL(0, 0, (R() - 0.5) * 0.06);
      crowns.setColorAt(placed, col);
      placed++;
    }
    trunks.count = placed;
    crowns.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    group.add(trunks, crowns);

    // prédios (cidade) ou estruturas de apoio
    const bCount = theme === 'cidade' ? (quality === 'baixo' ? 120 : 260) : 30;
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    bGeo.translate(0, 0.5, 0);
    disposables.push(bGeo);
    const bMats = [0, 1, 2, 3, 4].map((k) => new THREE.MeshStandardMaterial({ map: windowsTexture(k + 3), roughness: 0.7 }));
    disposables.push(...bMats);
    let bPlaced = 0;
    tries = 0;
    const bMatrices: THREE.Matrix4[][] = bMats.map(() => []);
    const bObj = new THREE.Object3D();
    while (bPlaced < bCount && tries < bCount * 30) {
      tries++;
      const x = minX + margin * 0.4 + R() * (maxX - minX - margin * 0.8);
      const z = minZ + margin * 0.4 + R() * (maxZ - minZ - margin * 0.8);
      const d = terrainDist(x, z);
      const near = theme === 'cidade' ? 14 : 120;
      if (d < near || d > near + (theme === 'cidade' ? 140 : 300)) continue;
      const hgt = terrainH(x, z);
      if (waterLevel !== null && hgt < waterLevel + 0.5) continue;
      const wdt = 14 + R() * 22;
      const dep = 14 + R() * 22;
      const ht = theme === 'cidade' ? 12 + R() * (d < 60 ? 22 : 45) : 6 + R() * 8;
      if (d < Math.max(wdt, dep) * 0.75) continue;
      bObj.position.set(x, hgt - 0.5, z);
      bObj.scale.set(wdt, ht, dep);
      bObj.rotation.set(0, Math.round(R() * 4) * (Math.PI / 2) + (theme === 'cidade' ? 0 : R()), 0);
      bObj.updateMatrix();
      bMatrices[Math.floor(R() * bMats.length)].push(bObj.matrix.clone());
      bPlaced++;
    }
    // prédios instanciados: poucas chamadas de desenho
    bMats.forEach((mat, k) => {
      const list = bMatrices[k];
      if (!list.length) return;
      const im = new THREE.InstancedMesh(bGeo, mat, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = hi;
      im.receiveShadow = true;
      im.instanceMatrix.needsUpdate = true;
      group.add(im);
    });
  }

  // ---- montanhas ao fundo ----
  {
    const mGeo = new THREE.ConeGeometry(1, 1, 28, 8);
    {
      // relevo irregular nas encostas
      const pa = mGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pa.count; i++) {
        const x = pa.getX(i);
        const y = pa.getY(i);
        const z = pa.getZ(i);
        const n = Math.sin(x * 9.1 + z * 3.3) * 0.08 + Math.sin(z * 11.7 - x * 5.2) * 0.06 + Math.sin(Math.atan2(z, x) * 5) * 0.05;
        const k = 1 + n * (0.5 - y);
        pa.setXYZ(i, x * k, y + (y > 0.45 ? 0 : n * 0.15), z * k);
      }
      mGeo.computeVertexNormals();
    }
    const mMat = new THREE.MeshStandardMaterial({ color: theme === 'montanha' ? '#55665d' : '#667a68', roughness: 1 });
    disposables.push(mGeo, mMat);
    const cx = (t.minX + t.maxX) / 2;
    const cz = (t.minZ + t.maxZ) / 2;
    const rad = Math.max(t.maxX - t.minX, t.maxZ - t.minZ) / 2 + 1400;
    const cnt = theme === 'cidade' ? 0 : theme === 'montanha' ? 26 : 14;
    for (let k = 0; k < cnt; k++) {
      const a = (k / cnt) * Math.PI * 2 + R() * 0.3;
      if ((theme === 'costa' && Math.sin(a) > 0.1) || (theme === 'lago' && Math.cos(a) < -0.2)) continue;
      const r = rad + R() * 900;
      const h = theme === 'montanha' ? 380 + R() * 700 : 120 + R() * 260;
      const m = new THREE.Mesh(mGeo, mMat);
      m.position.set(cx + Math.cos(a) * r, avgY + h / 2 - 40, cz + Math.sin(a) * r);
      m.scale.set(h * 1.6, h, h * 1.6);
      m.rotation.y = R() * 3;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      group.add(m);
    }
  }

  const setWetness = (w: number) => {
    // asfalto escurece e reflete quando molhado
    roadMat.roughness = 0.92 - 0.62 * w;
    roadMat.color.setRGB(0.6 - 0.24 * w, 0.62 - 0.25 * w, 0.64 - 0.25 * w);
    roadMat.envMapIntensity = 0.4 + 1.6 * w;
    runoffAsphaltMat.roughness = 0.95 - 0.5 * w;
    rubberMat.opacity = 0.13 * (1 - w * 0.8);
  };
  setWetness(0);

  return {
    group,
    startLights,
    marshalPanels,
    roadMat,
    runoffAsphaltMat,
    waterLevel,
    setWetness,
    dispose: () => {
      for (const d of disposables) d.dispose();
      group.traverse((o) => {
        const me = o as THREE.Mesh;
        if (me.geometry) me.geometry.dispose();
      });
    },
  };
}
