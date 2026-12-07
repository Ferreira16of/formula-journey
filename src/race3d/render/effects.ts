// Efeitos: partículas (spray, fumaça, poeira, faíscas), chuva e marcas de pneu.
import * as THREE from 'three';
import { softParticleTexture, skidTexture } from './textures';

const vert = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * (420.0 / -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const frag = /* glsl */ `
uniform sampler2D map;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec4 t = texture2D(map, gl_PointCoord);
  gl_FragColor = vec4(vColor, t.a * vAlpha);
  if (gl_FragColor.a < 0.01) discard;
}`;

export class Particles {
  points: THREE.Points;
  private cap: number;
  private pos: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private size: Float32Array;
  private grow: Float32Array;
  private alpha: Float32Array;
  private a0: Float32Array;
  private color: Float32Array;
  private drag: Float32Array;
  private grav: Float32Array;
  private next = 0;
  private geo: THREE.BufferGeometry;

  constructor(cap: number, additive = false) {
    this.cap = cap;
    this.pos = new Float32Array(cap * 3);
    this.vel = new Float32Array(cap * 3);
    this.life = new Float32Array(cap);
    this.maxLife = new Float32Array(cap);
    this.size = new Float32Array(cap);
    this.grow = new Float32Array(cap);
    this.alpha = new Float32Array(cap);
    this.a0 = new Float32Array(cap);
    this.color = new Float32Array(cap * 3);
    this.drag = new Float32Array(cap);
    this.grav = new Float32Array(cap);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.color, 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: softParticleTexture() } },
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, grow: number, life: number, alpha: number, r: number, g: number, b: number, drag = 1.5, grav = 0) {
    const i = this.next;
    this.next = (this.next + 1) % this.cap;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.size[i] = size;
    this.grow[i] = grow;
    this.a0[i] = alpha;
    this.alpha[i] = alpha;
    this.color[i * 3] = r;
    this.color[i * 3 + 1] = g;
    this.color[i * 3 + 2] = b;
    this.drag[i] = drag;
    this.grav[i] = grav;
  }

  update(dt: number) {
    for (let i = 0; i < this.cap; i++) {
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
        continue;
      }
      this.life[i] -= dt;
      const k = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= k;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k - this.grav[i] * dt;
      this.vel[i * 3 + 2] *= k;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      const f = this.life[i] / this.maxLife[i];
      this.alpha[i] = this.a0[i] * Math.min(1, f * 2.5) * Math.min(1, (1 - f) * 8 + 0.2);
    }
    this.geo.attributes.position.needsUpdate = true;
    (this.geo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}

export class Rain {
  lines: THREE.LineSegments;
  private pos: Float32Array;
  private count: number;
  private geo: THREE.BufferGeometry;
  private mat: THREE.LineBasicMaterial;
  constructor(count: number) {
    this.count = count;
    this.pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) this.reset(i, 0, 0, 0, true);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.LineBasicMaterial({ color: '#b8c6d6', transparent: true, opacity: 0.35, depthWrite: false });
    this.lines = new THREE.LineSegments(this.geo, this.mat);
    this.lines.frustumCulled = false;
  }
  private reset(i: number, cx: number, cy: number, cz: number, anyY: boolean) {
    const x = cx + (Math.random() - 0.5) * 70;
    const z = cz + (Math.random() - 0.5) * 70;
    const y = cy + (anyY ? Math.random() * 30 : 25 + Math.random() * 5);
    this.pos[i * 6] = x;
    this.pos[i * 6 + 1] = y;
    this.pos[i * 6 + 2] = z;
    this.pos[i * 6 + 3] = x + 0.05;
    this.pos[i * 6 + 4] = y + 0.7;
    this.pos[i * 6 + 5] = z;
  }
  update(dt: number, cx: number, cy: number, cz: number, intensity: number, vx: number, vz: number) {
    this.lines.visible = intensity > 0.02;
    if (!this.lines.visible) return;
    this.mat.opacity = 0.12 + intensity * 0.3;
    const active = Math.floor(this.count * Math.min(1, intensity * 1.2));
    const fall = 22 * dt;
    for (let i = 0; i < this.count; i++) {
      if (i >= active) {
        this.pos[i * 6 + 1] = -9999;
        this.pos[i * 6 + 4] = -9999;
        continue;
      }
      let y = this.pos[i * 6 + 1] - fall;
      let x = this.pos[i * 6] - vx * dt * 0.0;
      let z = this.pos[i * 6 + 2];
      if (y < cy - 3 || Math.abs(x - cx) > 36 || Math.abs(z - cz) > 36 || y < -1000) {
        this.reset(i, cx + vx * 0.4, cy, cz + vz * 0.4, y < -1000);
        continue;
      }
      x -= vx * dt * 0.0;
      this.pos[i * 6] = x;
      this.pos[i * 6 + 1] = y;
      this.pos[i * 6 + 2] = z;
      this.pos[i * 6 + 3] = x - vx * 0.02;
      this.pos[i * 6 + 4] = y + 0.75;
      this.pos[i * 6 + 5] = z - vz * 0.02;
    }
    this.geo.attributes.position.needsUpdate = true;
  }
  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}

export class SkidMarks {
  mesh: THREE.InstancedMesh;
  private next = 0;
  private cap: number;
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  constructor(cap: number) {
    this.cap = cap;
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ map: skidTexture(), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this.mesh = new THREE.InstancedMesh(g, m, cap);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
  }
  add(x: number, y: number, z: number, yaw: number, width: number, length: number) {
    const i = this.next;
    this.next = (this.next + 1) % this.cap;
    this.e.set(0, yaw, 0);
    this.q.setFromEuler(this.e);
    this.v.set(x, y + 0.09, z);
    this.s.set(width, 1, length);
    this.m4.compose(this.v, this.q, this.s);
    this.mesh.setMatrixAt(i, this.m4);
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
