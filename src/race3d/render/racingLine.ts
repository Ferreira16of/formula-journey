// Linha ideal desenhada na pista: verde (acelere), amarelo (alivie), vermelho (freie).
import * as THREE from 'three';
import type { TrackModel } from '../track/trackModel';
import type { SpeedProfile } from '../ai/speedProfile';

export function buildRacingLine(t: TrackModel, prof: SpeedProfile, mode: 'curvas' | 'completa'): THREE.Mesh {
  const pos: number[] = [];
  const col: number[] = [];
  const n = t.n;
  const w = t.def.kind === 'kart' ? 0.35 : 0.55;
  const near = new Uint8Array(n);
  if (mode === 'curvas') {
    // marca trechos de frenagem e curvas (com antecedência)
    const ahead = Math.round((t.def.kind === 'kart' ? 25 : 70) / t.ds);
    for (let i = 0; i < n; i++) {
      if (prof.brakeZone[i] || Math.abs(t.lineK[i]) > (t.def.kind === 'kart' ? 1 / 40 : 1 / 160)) {
        for (let j = -ahead; j <= ahead / 2; j++) near[(i + j + n) % n] = 1;
      }
    }
  }
  const color = (i: number): [number, number, number] => {
    const v = prof.v[i];
    const vn = prof.v[(i + 3) % n];
    if (prof.brakeZone[i] && vn < v - 0.25) return [0.95, 0.12, 0.1];
    if (Math.abs(t.lineK[i]) > (t.def.kind === 'kart' ? 1 / 45 : 1 / 180) && vn <= v + 0.05) return [1, 0.75, 0.05];
    return [0.15, 0.85, 0.3];
  };
  for (let i = 0; i < n; i++) {
    if (mode === 'curvas' && !near[i]) continue;
    const j = (i + 1) % n;
    const pts = [i, j].map((k) => {
      const c = t.line[k];
      return [
        [t.x[k] + t.nx[k] * (c - w), t.y[k] + 0.095, t.z[k] + t.nz[k] * (c - w)],
        [t.x[k] + t.nx[k] * (c + w), t.y[k] + 0.095, t.z[k] + t.nz[k] * (c + w)],
      ];
    });
    const ci = color(i);
    const cj = color(j);
    const quad = [pts[0][0], pts[0][1], pts[1][0], pts[0][1], pts[1][1], pts[1][0]];
    const cols = [ci, ci, cj, ci, cj, cj];
    for (let k = 0; k < 6; k++) {
      pos.push(...quad[k]);
      col.push(...cols[k]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5 });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 2;
  return mesh;
}
