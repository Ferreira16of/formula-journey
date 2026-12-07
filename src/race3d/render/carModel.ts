// Modelos 3D procedurais dos carros (monoposto e kart) com pintura da equipe.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VehicleSpec } from '../../game/data/categories';
import { numberTexture, treadTexture, sidewallTexture, sponsorTexture, SPONSOR_COUNT, liveryTexture, carbonTexture } from './textures';

export interface CarColors {
  primary: string;
  secondary: string;
  accent: string;
  helmet: string;
  helmet2: string;
}

export interface CarRig {
  root: THREE.Group; // posição/rotação no mundo
  body: THREE.Group; // arfagem/rolagem
  wheels: THREE.Object3D[]; // [FL, FR, RL, RR] (giram no eixo X)
  steer: THREE.Object3D[]; // pivôs das rodas dianteiras
  rainLight: THREE.MeshStandardMaterial;
  brakeGlow: THREE.MeshStandardMaterial | null;
  steeringWheel: THREE.Object3D | null;
  helmet: THREE.Object3D;
  frontWing: THREE.Object3D | null;
  dispose: () => void;
}

// ---------- loft com seções superelípticas ----------
interface Section {
  z: number;
  w: number; // largura total
  h: number; // altura total
  y: number; // centro vertical
  x?: number; // deslocamento lateral
  n?: number; // expoente (2 = elipse, maior = mais quadrado)
}

function loft(sections: Section[], seg = 18, capStart = true, capEnd = true): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const ring = (s: Section) => {
    const pts: [number, number, number][] = [];
    const n = s.n ?? 3;
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const si = Math.sin(a);
      const px = Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * (s.w / 2);
      const py = Math.sign(si) * Math.pow(Math.abs(si), 2 / n) * (s.h / 2);
      pts.push([px + (s.x ?? 0), py + s.y, s.z]);
    }
    return pts;
  };
  const rings = sections.map(ring);
  for (let r = 0; r < rings.length - 1; r++) {
    const A = rings[r];
    const B = rings[r + 1];
    for (let k = 0; k < seg; k++) {
      const k2 = (k + 1) % seg;
      const v0 = r / (rings.length - 1);
      const v1 = (r + 1) / (rings.length - 1);
      const u0 = k / seg;
      const u1 = (k + 1) / seg;
      pos.push(...A[k], ...A[k2], ...B[k]);
      uv.push(u0, v0, u1, v0, u0, v1);
      pos.push(...A[k2], ...B[k2], ...B[k]);
      uv.push(u1, v0, u1, v1, u0, v1);
    }
  }
  const cap = (R: [number, number, number][], flip: boolean) => {
    let cx = 0,
      cy = 0,
      cz = 0;
    for (const p of R) {
      cx += p[0];
      cy += p[1];
      cz += p[2];
    }
    cx /= R.length;
    cy /= R.length;
    cz /= R.length;
    for (let k = 0; k < R.length; k++) {
      const k2 = (k + 1) % R.length;
      if (flip) pos.push(cx, cy, cz, ...R[k2], ...R[k]);
      else pos.push(cx, cy, cz, ...R[k], ...R[k2]);
      uv.push(0.5, 0.5, 0, 0, 1, 0);
    }
  };
  if (capStart) cap(rings[0], false);
  if (capEnd) cap(rings[rings.length - 1], true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.rotateX(rx);
  g.rotateY(ry);
  g.rotateZ(rz);
  g.translate(x, y, z);
  return g.toNonIndexed();
}

function cyl(r1: number, r2: number, len: number, seg: number, from: THREE.Vector3, to: THREE.Vector3) {
  const g = new THREE.CylinderGeometry(r1, r2, len, seg);
  const dir = new THREE.Vector3().subVectors(to, from);
  const l = dir.length();
  g.scale(1, l / len, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.applyQuaternion(q);
  const mid = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);
  g.translate(mid.x, mid.y, mid.z);
  return g.toNonIndexed();
}

function merge(list: THREE.BufferGeometry[]) {
  const norm = list.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.attributes.uv) {
      ng.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((ng.attributes.position.count) * 2), 2));
    }
    if (!ng.attributes.normal) ng.computeVertexNormals();
    for (const k of Object.keys(ng.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') ng.deleteAttribute(k);
    return ng;
  });
  return mergeGeometries(norm, false)!;
}

interface CarGeometries {
  paint: THREE.BufferGeometry;
  secondary: THREE.BufferGeometry;
  carbon: THREE.BufferGeometry;
  metal: THREE.BufferGeometry;
  dark: THREE.BufferGeometry;
  suit: THREE.BufferGeometry | null;
  wheelF: { tyre: THREE.BufferGeometry; rim: THREE.BufferGeometry; stripe: THREE.BufferGeometry; r: number; w: number };
  wheelR: { tyre: THREE.BufferGeometry; rim: THREE.BufferGeometry; stripe: THREE.BufferGeometry; r: number; w: number };
  decals?: { pos: [number, number, number]; rot: [number, number, number]; w: number; h: number; sponsor: number }[];
  numberPlanes: { pos: [number, number, number]; rot: [number, number, number]; size: number }[];
  helmetPos: [number, number, number];
  rainLightPos: [number, number, number];
  steeringPos: [number, number, number] | null;
  frontWing: THREE.BufferGeometry | null;
}

const geoCache = new Map<string, CarGeometries>();

function wheelGeo(r: number, w: number, rimRatio = 0.64) {
  // pneu com ombros arredondados (perfil girado)
  const ri = r * rimRatio;
  const c = Math.min(r * 0.22, w * 0.28);
  const pts: THREE.Vector2[] = [new THREE.Vector2(ri, -w / 2 + 0.004)];
  pts.push(new THREE.Vector2(r - c * 1.4, -w / 2));
  for (let k = 0; k <= 6; k++) {
    const a = -Math.PI / 2 + (k / 6) * (Math.PI / 2);
    pts.push(new THREE.Vector2(r - c + Math.cos(a) * c, -w / 2 + c + Math.sin(a) * c));
  }
  for (let k = 0; k <= 6; k++) {
    const a = (k / 6) * (Math.PI / 2);
    pts.push(new THREE.Vector2(r - c + Math.cos(a) * c, w / 2 - c + Math.sin(a) * c));
  }
  pts.push(new THREE.Vector2(r - c * 1.4, w / 2));
  pts.push(new THREE.Vector2(ri, w / 2 - 0.004));
  const tyre = new THREE.LatheGeometry(pts, 40);
  tyre.rotateZ(Math.PI / 2);
  // aro: disco recuado, raios, cubo e porca central
  const parts: THREE.BufferGeometry[] = [];
  const disk = new THREE.CylinderGeometry(ri * 0.98, ri * 0.98, w * 0.7, 28);
  disk.rotateZ(Math.PI / 2);
  parts.push(disk.toNonIndexed());
  const lip = new THREE.TorusGeometry(ri * 0.97, ri * 0.06, 6, 32);
  for (const sx of [-1, 1]) {
    const l = lip.clone();
    l.rotateY(Math.PI / 2);
    l.translate((sx * w) / 2 * 0.92, 0, 0);
    parts.push(l.toNonIndexed());
  }
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const sp = new THREE.BoxGeometry(0.012, ri * 0.9, ri * 0.16);
      sp.translate(0, ri * 0.45, 0);
      sp.rotateX(a);
      sp.translate((sx * w) / 2 * 0.86, 0, 0);
      parts.push(sp.toNonIndexed());
    }
    const hub = new THREE.CylinderGeometry(ri * 0.22, ri * 0.26, 0.03, 12);
    hub.rotateZ(Math.PI / 2);
    hub.translate((sx * w) / 2 * 0.9, 0, 0);
    parts.push(hub.toNonIndexed());
  }
  const rim = merge(parts);
  // faixa colorida do composto na lateral do pneu
  const stripeParts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    const t = new THREE.TorusGeometry(r * 0.83, r * 0.035, 4, 40);
    t.rotateY(Math.PI / 2);
    t.translate((sx * w) / 2 * 1.0, 0, 0);
    stripeParts.push(t.toNonIndexed());
  }
  const stripe = merge(stripeParts);
  return { tyre, rim, stripe, r, w };
}

// Monopostos: proporções e peças mudam por categoria (F4 → F1).
// tier 0 = F4 (estreito e simples), 1 = F3, 2 = F2, 3 = F1 (largo, longo e carregado de aerodinâmica).
function formulaGeometries(sp: VehicleSpec): CarGeometries {
  const L = sp.length;
  const W = sp.width;
  const wb = sp.wheelbase;
  const a = wb * (1 - sp.frontWeight); // CG até o eixo dianteiro
  const b = wb * sp.frontWeight;
  const tier = sp.powerKw > 600 ? 3 : sp.powerKw > 400 ? 2 : sp.powerKw > 200 ? 1 : 0;
  const kw = W / 1.75;
  const fo = (L - wb) * 0.6; // balanço dianteiro
  const ro = L - wb - fo; // balanço traseiro
  const front = -a - fo;
  const rear = b + ro;
  const Z = (f: number) => -a + wb * f; // 0 = eixo dianteiro, 1 = eixo traseiro
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const paint: THREE.BufferGeometry[] = [];
  const secondary: THREE.BufferGeometry[] = [];
  const carbon: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  const dark: THREE.BufferGeometry[] = [];
  const fw: THREE.BufferGeometry[] = [];

  // ---- bico e monocoque ----
  const noseTipY = tier >= 2 ? 0.2 : 0.25;
  const noseAxleY = tier === 3 ? 0.44 : tier === 2 ? 0.42 : 0.38;
  paint.push(
    loft(
      [
        { z: front + 0.04, w: tier === 3 ? 0.2 : 0.12, h: 0.08, y: noseTipY, n: 2.6 },
        { z: front + fo * 0.35, w: tier === 3 ? 0.27 : 0.2, h: 0.16, y: noseTipY + 0.06, n: 2.8 },
        { z: front + fo * 0.8, w: 0.3, h: 0.24, y: noseAxleY - 0.04, n: 3 },
        { z: -a, w: 0.34, h: 0.28, y: noseAxleY, n: 3.2 },
        { z: Z(0.18), w: 0.52, h: 0.42, y: 0.44, n: 3.4 },
        { z: Z(0.36), w: 0.64, h: 0.5, y: 0.46, n: 3.6 },
        { z: Z(0.52), w: 0.74, h: 0.5, y: 0.45, n: 3.8 },
        { z: Z(0.62), w: 0.78, h: 0.58, y: 0.47, n: 3.6 },
      ],
      24,
      true,
      false,
    ),
  );
  // ---- tampa do motor, tomada de ar e barbatana ----
  const airboxTop = tier === 3 ? 0.98 : tier === 2 ? 0.96 : 0.92;
  paint.push(
    loft(
      [
        { z: Z(0.6), w: 0.62, h: airboxTop - 0.18, y: (airboxTop + 0.18) / 2, n: 2.8 },
        { z: Z(0.72), w: 0.58, h: 0.66, y: 0.56, n: 3 },
        { z: Z(0.9), w: 0.42, h: 0.46, y: 0.45, n: 3 },
        { z: b + ro * 0.15, w: 0.3, h: 0.3, y: 0.37, n: 3 },
        { z: b + ro * 0.5, w: 0.2, h: 0.18, y: 0.32, n: 3 },
      ],
      22,
      false,
      true,
    ),
  );
  dark.push(box(0.24, 0.17, 0.04, 0, airboxTop - 0.08, Z(0.585)));
  if (tier >= 1) secondary.push(box(0.016, 0.26 + 0.03 * tier, wb * 0.3, 0, 0.66 + 0.015 * tier, Z(0.8)));
  if (tier >= 2) dark.push(box(0.1, 0.06, 0.04, 0, airboxTop - 0.02, Z(0.6) + 0.04));

  // ---- sidepods: maiores e com rampa nas categorias de cima ----
  const podW = (0.34 + 0.05 * tier) * kw;
  const podX = 0.36 + podW / 2;
  const podH = 0.36 + 0.03 * tier;
  for (const sx of [-1, 1]) {
    paint.push(
      loft(
        [
          { z: Z(0.33), w: podW * 0.9, h: podH * 0.9, y: 0.32, x: sx * podX, n: 4 },
          { z: Z(0.4), w: podW, h: podH, y: 0.34, x: sx * podX, n: 4 },
          { z: Z(0.58), w: podW * 0.92, h: podH * 0.92, y: 0.34, x: sx * (podX - 0.02), n: 3.6 },
          { z: Z(0.78), w: podW * 0.6, h: podH * (tier >= 2 ? 0.55 : 0.75), y: tier >= 2 ? 0.25 : 0.28, x: sx * (podX - 0.1), n: 3 },
          { z: b - 0.05, w: 0.14, h: 0.14, y: 0.2, x: sx * 0.3, n: 3 },
        ],
        20,
      ),
    );
    dark.push(box(podW * 0.82, podH * 0.62, 0.04, sx * podX, 0.34, Z(0.325))); // entrada de ar
    if (tier >= 2) carbon.push(box(podW * 0.7, 0.05, wb * 0.3, sx * podX, 0.14, Z(0.5))); // undercut
    carbon.push(cyl(0.012, 0.012, 1, 6, V(sx * 0.32, 0.62, Z(0.3)), V(sx * (0.48 + 0.04 * tier), 0.7, Z(0.27))));
    secondary.push(box(0.15, 0.06, 0.03, sx * (0.5 + 0.04 * tier), 0.71, Z(0.27))); // retrovisor
  }

  // ---- assoalho, bordas e difusor ----
  const floorW = W * (0.74 + 0.03 * tier);
  carbon.push(box(floorW, 0.035, wb * 0.78, 0, 0.065, Z(0.6)));
  for (const sx of [-1, 1]) {
    carbon.push(box(0.012, 0.09 + 0.02 * tier, wb * 0.7, (sx * floorW) / 2, 0.1, Z(0.6)));
    if (tier >= 2) carbon.push(box(0.12, 0.012, wb * 0.4, sx * (floorW / 2 + 0.03), 0.15, Z(0.55), 0, 0, sx * 0.3));
    carbon.push(box(0.012, 0.24, 0.42, sx * (0.46 + 0.02 * tier), 0.22, Z(0.24))); // defletor
  }
  carbon.push(box(floorW * 0.8, 0.2 + 0.03 * tier, ro * 0.7, 0, 0.16, b + ro * 0.3, -0.32)); // difusor
  for (let k2 = -2; k2 <= 2; k2++) carbon.push(box(0.01, 0.14, ro * 0.6, k2 * floorW * 0.16, 0.17, b + ro * 0.3, -0.32));

  // ---- cockpit e halo ----
  dark.push(loft([{ z: Z(0.36), w: 0.46, h: 0.06, y: 0.7, n: 2 }, { z: Z(0.56), w: 0.48, h: 0.06, y: 0.7, n: 2 }], 18));
  {
    const hz = Z(0.47);
    const halo = new THREE.TorusGeometry(0.3, 0.033, 8, 28, Math.PI);
    halo.rotateX(-Math.PI / 2);
    halo.translate(0, 0.85, hz);
    carbon.push(halo.toNonIndexed());
    carbon.push(cyl(0.03, 0.034, 1, 8, V(0, 0.85, hz - 0.3), V(0, 0.68, hz - 0.46)));
    for (const sx of [-1, 1]) carbon.push(cyl(0.03, 0.032, 1, 8, V(sx * 0.3, 0.85, hz), V(sx * 0.33, 0.66, hz + 0.18)));
  }

  // ---- asa dianteira: mais elementos e mais larga conforme a categoria ----
  const fwZ = front + 0.24;
  const fwSpan = W * (0.9 + 0.02 * tier);
  const elements = 2 + Math.min(2, tier);
  for (let e = 0; e < elements; e++) {
    const span = fwSpan * (1 - e * 0.08);
    fw.push(box(span, 0.018, (0.36 - e * 0.07) * (1 + 0.1 * tier), 0, 0.08 + e * 0.045, fwZ + e * 0.08, -0.12 - e * 0.18));
  }
  for (const sx of [-1, 1]) {
    fw.push(box(0.018, 0.2 + 0.02 * tier, 0.5, (sx * fwSpan) / 2, 0.16, fwZ + 0.05));
    fw.push(box(0.012, 0.12, 0.3, sx * fwSpan * 0.28, 0.14, fwZ + 0.06));
  }
  fw.push(box(0.05, 0.16, 0.08, 0, 0.16, fwZ - 0.02));

  // ---- asa traseira ----
  const rwZ = rear - 0.2;
  const rwSpan = W * (0.5 + 0.02 * tier);
  const rwY = 0.88 + 0.02 * tier;
  secondary.push(box(rwSpan, 0.03, 0.3 + 0.04 * tier, 0, rwY, rwZ, 0.1));
  secondary.push(box(rwSpan, 0.025, 0.2 + 0.03 * tier, 0, rwY + 0.12, rwZ + 0.12, 0.42));
  for (const sx of [-1, 1]) carbon.push(box(0.025, 0.44 + 0.04 * tier, 0.6 + 0.05 * tier, (sx * rwSpan) / 2, rwY - 0.04, rwZ + 0.03));
  if (tier >= 1) secondary.push(box(rwSpan * 0.8, 0.02, 0.16, 0, 0.5, rwZ - 0.08, 0.2)); // asa de viga
  if (tier >= 2) {
    for (const sx of [-1, 1]) carbon.push(box(0.02, 0.42, 0.06, sx * 0.08, rwY - 0.24, rwZ - 0.05)); // pescoço de cisne
  } else carbon.push(box(0.04, 0.5, 0.06, 0, rwY - 0.26, rwZ - 0.08));

  // ---- suspensão com braços perfilados ----
  for (const sx of [-1, 1]) {
    for (const [z, inner] of [
      [-a, 0.16],
      [b, 0.24],
    ] as [number, number][]) {
      const wx = sx * (sp.trackWidth / 2 - 0.1);
      for (const [y0, y1, dz] of [
        [0.4, 0.34, 0.16],
        [0.21, 0.18, 0.19],
      ]) {
        carbon.push(box(Math.abs(wx - sx * inner), 0.012, 0.04, (wx + sx * inner) / 2, (y0 + y1) / 2, z - dz * 0.5));
        carbon.push(box(Math.abs(wx - sx * inner), 0.012, 0.04, (wx + sx * inner) / 2, (y0 + y1) / 2, z + dz * 0.5));
      }
      carbon.push(cyl(0.014, 0.014, 1, 6, V(sx * inner, 0.36, z + 0.05), V(wx, 0.2, z)));
    }
  }
  metal.push(cyl(0.04, 0.045, 1, 10, V(0, 0.38, b + ro * 0.2), V(0, 0.41, b + ro * 0.55))); // escapamento
  for (const sx of [-1, 1]) carbon.push(box(0.03, 0.03, 0.12, sx * 0.1, noseTipY + 0.12, front + fo * 0.4)); // câmeras do bico
  secondary.push(box(0.1, 0.035, 0.08, 0, airboxTop + 0.04, Z(0.6))); // T-cam

  const suitG: THREE.BufferGeometry[] = [];
  {
    const sh = new THREE.CapsuleGeometry(0.11, 0.22, 4, 12);
    sh.rotateZ(Math.PI / 2);
    sh.translate(0, 0.66, Z(0.5));
    suitG.push(sh.toNonIndexed());
  }
  const tyreF = 0.23 + 0.026 * tier;
  const tyreR = 0.3 + 0.036 * tier;
  const rim = tier >= 2 ? 0.74 : 0.62; // rodas de 18" nas categorias de cima
  return {
    paint: merge(paint),
    secondary: merge(secondary),
    carbon: merge(carbon),
    metal: merge(metal),
    dark: merge(dark),
    suit: merge(suitG),
    wheelF: wheelGeo(sp.frontWheelRadius, tyreF, rim),
    wheelR: wheelGeo(sp.wheelRadius, tyreR, rim),
    decals: [
      { pos: [podX + podW / 2 + 0.012, 0.34, Z(0.5)], rot: [0, Math.PI / 2, 0], w: wb * 0.2, h: 0.12, sponsor: 0 },
      { pos: [-(podX + podW / 2 + 0.012), 0.34, Z(0.5)], rot: [0, -Math.PI / 2, 0], w: wb * 0.2, h: 0.12, sponsor: 0 },
      { pos: [rwSpan / 2 + 0.014, rwY - 0.02, rwZ + 0.03], rot: [0, Math.PI / 2, 0], w: 0.5, h: 0.13, sponsor: 3 },
      { pos: [-rwSpan / 2 - 0.014, rwY - 0.02, rwZ + 0.03], rot: [0, -Math.PI / 2, 0], w: 0.5, h: 0.13, sponsor: 3 },
      { pos: [0, rwY + 0.145, rwZ + 0.13], rot: [-Math.PI / 2 + 0.42, 0, 0], w: rwSpan * 0.92, h: 0.13, sponsor: 4 },
    ],
    numberPlanes: [
      { pos: [0, noseAxleY + 0.145, -a + 0.15], rot: [-Math.PI / 2 + 0.16, 0, 0], size: 0.2 },
      { pos: [0.3, 0.74, Z(0.74)], rot: [0, Math.PI / 2 + 0.1, 0], size: 0.26 },
      { pos: [-0.3, 0.74, Z(0.74)], rot: [0, -Math.PI / 2 - 0.1, 0], size: 0.26 },
    ],
    helmetPos: [0, 0.8, Z(0.47) + 0.06],
    rainLightPos: [0, 0.36, rear - 0.04],
    steeringPos: null,
    frontWing: merge(fw),
  };
}

function kartGeometries(sp: VehicleSpec): CarGeometries {
  const a = sp.wheelbase * (1 - sp.frontWeight);
  const b = sp.wheelbase * sp.frontWeight;
  const tw = sp.trackWidth;
  const paint: THREE.BufferGeometry[] = [];
  const secondary: THREE.BufferGeometry[] = [];
  const carbon: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  const dark: THREE.BufferGeometry[] = [];
  const suit: THREE.BufferGeometry[] = [];
  // chassi tubular
  const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  for (const sx of [-1, 1]) {
    metal.push(cyl(0.016, 0.016, 1, 8, p(sx * 0.32, 0.07, -a - 0.1), p(sx * 0.32, 0.07, b + 0.05)));
    metal.push(cyl(0.016, 0.016, 1, 8, p(sx * 0.32, 0.07, -a + 0.05), p(sx * (tw / 2 - 0.1), 0.1, -a)));
  }
  metal.push(cyl(0.018, 0.018, 1, 8, p(-0.32, 0.07, -a - 0.1), p(0.32, 0.07, -a - 0.1)));
  metal.push(cyl(0.02, 0.02, 1, 8, p(-tw / 2 + 0.05, 0.12, b), p(tw / 2 - 0.05, 0.12, b))); // eixo traseiro
  // bandeja do assoalho
  carbon.push(box(0.55, 0.012, a + b - 0.2, 0, 0.06, (b - a) / 2));
  // carenagem frontal (bico largo e baixo, com caimento)
  paint.push(
    loft(
      [
        { z: -a - 0.47, w: 0.62, h: 0.05, y: 0.11, n: 5 },
        { z: -a - 0.42, w: 0.92, h: 0.13, y: 0.14, n: 5 },
        { z: -a - 0.3, w: 1.04, h: 0.17, y: 0.165, n: 6 },
        { z: -a - 0.12, w: 1.0, h: 0.15, y: 0.165, n: 6 },
        { z: -a + 0.02, w: 0.62, h: 0.07, y: 0.14, n: 5 },
      ],
      28,
    ),
  );
  // painel frontal inclinado (protege as pernas e leva o número)
  paint.push(
    loft(
      [
        { z: -a + 0.0, w: 0.46, h: 0.05, y: 0.15, n: 5 },
        { z: -a + 0.12, w: 0.42, h: 0.2, y: 0.25, n: 5 },
        { z: -a + 0.24, w: 0.38, h: 0.34, y: 0.36, n: 5 },
        { z: -a + 0.29, w: 0.36, h: 0.34, y: 0.38, n: 5 },
      ],
      24,
    ),
  );
  // pontões laterais
  for (const sx of [-1, 1]) {
    secondary.push(
      loft(
        [
          { z: -a + 0.16, w: 0.1, h: 0.06, y: 0.11, x: sx * 0.5, n: 5 },
          { z: -a + 0.3, w: 0.3, h: 0.16, y: 0.14, x: sx * 0.56, n: 5 },
          { z: b - 0.34, w: 0.33, h: 0.19, y: 0.155, x: sx * 0.58, n: 5 },
          { z: b - 0.19, w: 0.22, h: 0.12, y: 0.13, x: sx * 0.55, n: 5 },
          { z: b - 0.14, w: 0.08, h: 0.05, y: 0.11, x: sx * 0.52, n: 5 },
        ],
        24,
      ),
    );
  }
  // para-choque traseiro em peça única
  paint.push(
    loft(
      [
        { z: b + 0.15, w: tw + 0.12, h: 0.06, y: 0.12, n: 8 },
        { z: b + 0.2, w: tw + 0.18, h: 0.15, y: 0.15, n: 8 },
        { z: b + 0.32, w: tw + 0.14, h: 0.15, y: 0.16, n: 8 },
        { z: b + 0.36, w: tw + 0.06, h: 0.07, y: 0.15, n: 8 },
      ],
      28,
    ),
  );
  // banco tipo concha
  dark.push(
    loft(
      [
        { z: -0.14, w: 0.3, h: 0.08, y: 0.1, n: 3 },
        { z: 0.02, w: 0.38, h: 0.18, y: 0.15, n: 3 },
        { z: 0.14, w: 0.42, h: 0.4, y: 0.3, n: 3.4 },
        { z: 0.22, w: 0.42, h: 0.62, y: 0.42, n: 3.4 },
        { z: 0.25, w: 0.38, h: 0.56, y: 0.44, n: 3 },
      ],
      20,
    ),
  );
  // motor (lado direito, atrás do banco) com aletas e escapamento
  metal.push(box(0.18, 0.2, 0.22, 0.3, 0.2, b - 0.2));
  for (let k = 0; k < 4; k++) metal.push(box(0.2, 0.012, 0.2, 0.3, 0.32 + k * 0.025, b - 0.2));
  dark.push(box(0.1, 0.08, 0.12, 0.3, 0.43, b - 0.2));
  carbon.push(cyl(0.05, 0.05, 1, 12, p(0.18, 0.28, b - 0.32), p(0.18, 0.28, b - 0.46)));
  metal.push(cyl(0.032, 0.032, 1, 10, p(0.38, 0.18, b - 0.12), p(0.42, 0.2, b + 0.08)));
  metal.push(cyl(0.045, 0.04, 1, 12, p(0.42, 0.2, b + 0.08), p(0.3, 0.24, b + 0.14)));
  // piloto (sentado, levemente reclinado)
  const caps = (r: number, from: THREE.Vector3, to: THREE.Vector3) => {
    const len = from.distanceTo(to);
    const g = new THREE.CapsuleGeometry(r, Math.max(0.01, len), 6, 14);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    g.applyQuaternion(q);
    const mid = from.clone().add(to).multiplyScalar(0.5);
    g.translate(mid.x, mid.y, mid.z);
    return g.toNonIndexed();
  };
  {
    const torso = new THREE.CapsuleGeometry(0.15, 0.26, 6, 16);
    torso.scale(1.18, 1, 0.82);
    torso.rotateX(0.32);
    torso.translate(0, 0.47, 0.12);
    suit.push(torso.toNonIndexed());
    suit.push(caps(0.1, p(0, 0.22, 0.06), p(0, 0.22, 0.1))); // quadril
    for (const sx of [-1, 1]) {
      const sh = p(sx * 0.19, 0.64, 0.16);
      const el = p(sx * 0.22, 0.47, -0.08);
      const hand = p(sx * 0.15, 0.49, -0.29);
      suit.push(caps(0.058, sh, el));
      suit.push(caps(0.05, el, hand));
      const knee = p(sx * 0.13, 0.33, -0.36);
      const foot = p(sx * 0.11, 0.14, -a + 0.06);
      suit.push(caps(0.075, p(sx * 0.1, 0.2, 0.02), knee));
      suit.push(caps(0.06, knee, foot));
      dark.push(caps(0.045, hand, hand.clone().add(p(0, 0, -0.03)))); // luvas
      dark.push(caps(0.05, foot, foot.clone().add(p(0, 0.02, -0.06)))); // sapatilhas
    }
    dark.push(caps(0.055, p(0, 0.66, 0.17), p(0, 0.74, 0.15))); // pescoço / protetor
  }
  // coluna de direção
  metal.push(cyl(0.014, 0.014, 1, 8, p(0, 0.16, -a + 0.12), p(0, 0.45, -0.32)));
  return {
    paint: merge(paint),
    secondary: merge(secondary),
    carbon: merge(carbon),
    metal: merge(metal),
    dark: merge(dark),
    suit: merge(suit),
    wheelF: wheelGeo(sp.frontWheelRadius, 0.13),
    wheelR: wheelGeo(sp.wheelRadius, 0.2),
    numberPlanes: [{ pos: [0, 0.452, -a + 0.168], rot: [0.6, Math.PI, 0], size: 0.19 }],
    helmetPos: [0, 0.86, 0.13],
    rainLightPos: [0, 0.3, b + 0.32],
    steeringPos: [0, 0.47, -0.32],
    frontWing: null,
  };
}

function getGeometries(sp: VehicleSpec): CarGeometries {
  const key = `${sp.kind}-${sp.length}-${sp.width}-${sp.wheelbase}`;
  let g = geoCache.get(key);
  if (!g) {
    g = sp.kind === 'kart' ? kartGeometries(sp) : formulaGeometries(sp);
    geoCache.set(key, g);
  }
  return g;
}

const sharedMats = new Map<string, THREE.Material>();
function shared(key: string, make: () => THREE.Material) {
  let m = sharedMats.get(key);
  if (!m) {
    m = make();
    sharedMats.set(key, m);
  }
  return m;
}

export function buildCar(sp: VehicleSpec, colors: CarColors, num: number, castShadow: boolean): CarRig {
  const G = getGeometries(sp);
  const a = sp.wheelbase * (1 - sp.frontWeight);
  const b = sp.wheelbase * sp.frontWeight;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const owned: THREE.Material[] = [];
  let style = 0;
  for (const ch of colors.primary + colors.secondary) style = (style * 17 + ch.charCodeAt(0)) >>> 0;
  const paintMat = new THREE.MeshPhysicalMaterial({ map: liveryTexture(colors.primary, colors.secondary, colors.accent, style), roughness: 0.28, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
  const secMat = new THREE.MeshPhysicalMaterial({ color: colors.secondary, roughness: 0.35, metalness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  owned.push(paintMat, secMat);
  const carbon = shared('carbon', () => new THREE.MeshPhysicalMaterial({ map: carbonTexture(), color: '#ffffff', roughness: 0.35, metalness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2 }));
  const metal = shared('metal', () => new THREE.MeshStandardMaterial({ color: '#9aa0a8', roughness: 0.3, metalness: 0.9 }));
  const dark = shared('dark', () => new THREE.MeshStandardMaterial({ color: '#0a0b0d', roughness: 0.7 }));
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = body) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = castShadow;
    m.receiveShadow = false;
    parent.add(m);
    return m;
  };
  add(G.paint, paintMat);
  add(G.secondary, secMat);
  add(G.carbon, carbon);
  add(G.metal, metal);
  add(G.dark, dark);
  if (G.suit) {
    const suitMat = new THREE.MeshStandardMaterial({ color: colors.helmet2, roughness: 0.8 });
    owned.push(suitMat);
    add(G.suit, suitMat);
  }
  let frontWing: THREE.Object3D | null = null;
  if (G.frontWing) {
    frontWing = add(G.frontWing, secMat);
  }
  // capacete
  const helmet = new THREE.Group();
  {
    const hMat = new THREE.MeshPhysicalMaterial({ color: colors.helmet, roughness: 0.22, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 });
    const h2Mat = new THREE.MeshPhysicalMaterial({ color: colors.helmet2, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
    owned.push(hMat, h2Mat);
    const r = sp.kind === 'kart' ? 0.145 : 0.135;
    helmet.add(buildHelmet(r, hMat, h2Mat));
    helmet.position.set(...G.helmetPos);
    helmet.traverse((o) => ((o as THREE.Mesh).castShadow = castShadow));
    body.add(helmet);
  }
  // número
  for (const np of G.numberPlanes) {
    const tex = numberTexture(num, '#ffffff', '#101010');
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
    owned.push(m);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(np.size, np.size), m);
    pl.position.set(...np.pos);
    pl.rotation.set(...np.rot);
    body.add(pl);
  }
  // patrocinadores da equipe (variam pela cor da equipe)
  if (G.decals) {
    let h = 0;
    for (const ch of colors.primary) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    for (const dc of G.decals) {
      const m = new THREE.MeshStandardMaterial({ map: sponsorTexture((dc.sponsor + h) % SPONSOR_COUNT), roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 });
      owned.push(m);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(dc.w, dc.h), m);
      pl.position.set(...dc.pos);
      pl.rotation.set(...dc.rot);
      body.add(pl);
    }
  }
  // sombra de contato: escurece o asfalto logo abaixo do carro (sempre visível, a qualquer distância)
  {
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(sp.width * 1.25, sp.length * 1.12), shared('blob', () => new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 })));
    blob.rotation.x = -Math.PI / 2;
    blob.position.set(0, 0.02, (sp.wheelbase * sp.frontWeight - sp.wheelbase * (1 - sp.frontWeight)) / 2);
    blob.renderOrder = 1;
    root.add(blob);
  }
  // luz de chuva
  const rainLight = new THREE.MeshStandardMaterial({ color: '#300', emissive: '#ff1020', emissiveIntensity: 0, roughness: 0.4 });
  owned.push(rainLight);
  const rl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.03), rainLight);
  rl.position.set(...G.rainLightPos);
  body.add(rl);
  // volante (kart)
  let steeringWheel: THREE.Object3D | null = null;
  if (G.steeringPos) {
    const sw = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 8, 20), dark);
    sw.position.set(...G.steeringPos);
    sw.rotation.x = -1.05;
    body.add(sw);
    steeringWheel = sw;
  }
  // rodas
  const compound = shared('tread', () => new THREE.MeshStandardMaterial({ map: treadTexture(), color: '#3a3a3e', roughness: 0.82 }));
  const side = shared('sidewall2', () => new THREE.MeshStandardMaterial({ color: '#ffd23b', roughness: 0.6, emissive: '#3a2a00' }));
  void sidewallTexture;
  const rimMat = shared('rim-' + sp.kind, () => new THREE.MeshStandardMaterial({ color: sp.kind === 'kart' ? '#c9ced6' : '#22252c', roughness: 0.28, metalness: 0.85 }));
  const wheels: THREE.Object3D[] = [];
  const steer: THREE.Object3D[] = [];
  const positions: [number, number, boolean][] = [
    [-sp.trackWidth / 2, -a, true],
    [sp.trackWidth / 2, -a, true],
    [-sp.trackWidth / 2, b, false],
    [sp.trackWidth / 2, b, false],
  ];
  for (const [x, z, isFront] of positions) {
    const wg = isFront ? G.wheelF : G.wheelR;
    const pivot = new THREE.Group();
    pivot.position.set(x, wg.r, z);
    const spin = new THREE.Group();
    const tyre = new THREE.Mesh(wg.tyre, compound);
    tyre.castShadow = castShadow;
    const rim = new THREE.Mesh(wg.rim, rimMat);
    const stripe = new THREE.Mesh(wg.stripe, side);
    spin.add(tyre, rim, stripe);
    pivot.add(spin);
    root.add(pivot);
    wheels.push(spin);
    if (isFront) steer.push(pivot);
  }
  return {
    root,
    body,
    wheels,
    steer,
    rainLight,
    brakeGlow: null,
    steeringWheel,
    helmet,
    frontWing,
    dispose: () => {
      for (const m of owned) m.dispose();
    },
  };
}

// Safety car: sedã esportivo simples com barra de luzes
export function buildSafetyCar(): { root: THREE.Group; lights: THREE.MeshStandardMaterial[] } {
  const root = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color: '#c8ccd2', metalness: 0.7, roughness: 0.25, clearcoat: 1 });
  const glass = new THREE.MeshStandardMaterial({ color: '#0d1218', roughness: 0.05, metalness: 0.8 });
  const bodyG = loft(
    [
      { z: -2.3, w: 1.7, h: 0.35, y: 0.45, n: 4 },
      { z: -1.6, w: 1.9, h: 0.6, y: 0.55, n: 5 },
      { z: 1.6, w: 1.95, h: 0.7, y: 0.6, n: 5 },
      { z: 2.3, w: 1.8, h: 0.6, y: 0.62, n: 4 },
    ],
    20,
  );
  const cab = loft(
    [
      { z: -0.9, w: 1.5, h: 0.1, y: 0.92, n: 4 },
      { z: -0.3, w: 1.45, h: 0.6, y: 1.12, n: 4 },
      { z: 0.9, w: 1.4, h: 0.55, y: 1.12, n: 4 },
      { z: 1.5, w: 1.4, h: 0.1, y: 0.95, n: 4 },
    ],
    18,
  );
  root.add(new THREE.Mesh(bodyG, paint), new THREE.Mesh(cab, glass));
  const lights: THREE.MeshStandardMaterial[] = [];
  for (const [x, c] of [
    [-0.35, '#ffb000'],
    [0.35, '#ffb000'],
  ] as [number, string][]) {
    const m = new THREE.MeshStandardMaterial({ color: '#331', emissive: c, emissiveIntensity: 2 });
    lights.push(m);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.25), m);
    l.position.set(x, 1.46, 0.1);
    root.add(l);
  }
  const tyre = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.9 });
  for (const [x, z] of [
    [-0.85, -1.4],
    [0.85, -1.4],
    [-0.85, 1.4],
    [0.85, 1.4],
  ]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.28, 20).rotateZ(Math.PI / 2), tyre);
    w.position.set(x, 0.34, z);
    root.add(w);
  }
  root.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  return { root, lights };
}

let blobTex: THREE.Texture | null = null;
function blobTexture() {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 64, 4, 32, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.9)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.55)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.scale(1, 1);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);
  ctx.restore();
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
}

// ---------- capacete de corrida ----------
// Casco alongado para trás, queixeira avançada, viseira espelhada com vedação,
// dobradiças, entrada de ar, aerofólio traseiro e colar HANS. Frente = -Z.
function helmetDeform(x: number, y: number, z: number, r: number): [number, number, number] {
  let nx = x * 0.9;
  let ny = y * (y > 0 ? 0.97 : 1);
  let nz = z * (z > 0 ? 1.17 : 1.04);
  // queixeira projetada para a frente
  if (y < -0.12 * r && z < 0) nz -= (-y / r - 0.12) * 0.34 * r;
  // nuca levemente alargada
  if (z > 0 && y < -0.2 * r) nz += 0.05 * r;
  // abertura inferior plana
  if (ny < -0.64 * r) ny = -0.64 * r;
  return [nx, ny, nz];
}

function helmetPatch(r: number, phiStart: number, phiLen: number, thStart: number, thLen: number, base: number) {
  const g = new THREE.SphereGeometry(r, 48, 32, phiStart, phiLen, thStart, thLen);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = helmetDeform(p.getX(i), p.getY(i), p.getZ(i), base);
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

function helmetPoint(theta: number, phi: number, rr: number, base: number) {
  const x = -rr * Math.cos(phi) * Math.sin(theta);
  const y = rr * Math.cos(theta);
  const z = rr * Math.sin(phi) * Math.sin(theta);
  return new THREE.Vector3(...helmetDeform(x, y, z, base));
}

const helmetShared = new Map<string, THREE.Material>();
function hm(key: string, make: () => THREE.Material) {
  let m = helmetShared.get(key);
  if (!m) {
    m = make();
    helmetShared.set(key, m);
  }
  return m;
}

function buildHelmet(r: number, shellMat: THREE.Material, accentMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const FRONT = -Math.PI / 2; // phi que aponta para -Z
  const rubber = hm('rubber', () => new THREE.MeshStandardMaterial({ color: '#0c0d10', roughness: 0.7 }));
  const visorMat = hm(
    'visor-iri',
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#2a3446',
        metalness: 0.85,
        roughness: 0.04,
        clearcoat: 1,
        iridescence: 1,
        iridescenceIOR: 1.7,
        iridescenceThicknessRange: [180, 640],
        envMapIntensity: 2.2,
      }),
  );
  // casco
  const shell = new THREE.Mesh(helmetPatch(r, 0, Math.PI * 2, 0, Math.PI, r), shellMat);
  g.add(shell);
  // faixa central do topo (frente e trás)
  g.add(new THREE.Mesh(helmetPatch(r * 1.004, FRONT - 0.2, 0.4, 0, 1.08, r), accentMat));
  g.add(new THREE.Mesh(helmetPatch(r * 1.004, -FRONT - 0.2, 0.4, 0, 2.05, r), accentMat));
  // vedação de borracha e viseira
  g.add(new THREE.Mesh(helmetPatch(r * 1.008, FRONT - 1.16, 2.32, 1.04, 0.66, r), rubber));
  g.add(new THREE.Mesh(helmetPatch(r * 1.022, FRONT - 1.08, 2.16, 1.08, 0.56, r), visorMat));
  // dobradiças da viseira (discos rentes ao casco, nas laterais)
  for (const sx of [-1, 1]) {
    const pos = helmetPoint(1.36, FRONT + sx * 1.32, r * 1.0, r);
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.1, r * 0.11, r * 0.035, 20).rotateZ(Math.PI / 2), rubber);
    hinge.position.copy(pos);
    g.add(hinge);
  }
  // entrada de ar discreta no topo, na cor do casco
  {
    const pos = helmetPoint(0.5, FRONT, r * 0.985, r);
    const intake = new THREE.Mesh(new THREE.BoxGeometry(r * 0.3, r * 0.045, r * 0.12), rubber);
    intake.position.copy(pos);
    intake.rotation.x = 0.5;
    g.add(intake);
  }
  // respiros na queixeira
  for (const sx of [-1, 1]) {
    const pos = helmetPoint(1.95, FRONT + sx * 0.22, r * 1.0, r);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(r * 0.12, r * 0.035, r * 0.03), rubber);
    vent.position.copy(pos);
    vent.lookAt(pos.clone().multiplyScalar(2));
    g.add(vent);
  }
  // pequeno aerofólio traseiro integrado
  {
    const pos = helmetPoint(1.12, -FRONT, r * 0.99, r);
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(r * 0.62, r * 0.035, r * 0.22), accentMat);
    spoiler.position.set(pos.x, pos.y + r * 0.03, pos.z + r * 0.04);
    spoiler.rotation.x = -0.55;
    g.add(spoiler);
  }
  // colar HANS
  {
    const hans = new THREE.Mesh(new THREE.TorusGeometry(r * 0.72, r * 0.13, 10, 28), rubber);
    hans.rotation.x = Math.PI / 2;
    hans.position.set(0, -r * 0.72, r * 0.12);
    hans.scale.set(1, 1.15, 1);
    g.add(hans);
  }
  return g;
}
