// Texturas procedurais geradas em canvas (sem arquivos externos).
import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finish(tex: THREE.Texture, repeat = true, srgb = true) {
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function noiseFill(ctx: CanvasRenderingContext2D, w: number, h: number, base: [number, number, number], amp: number, seed: number, grain = 1) {
  const img = ctx.createImageData(w, h);
  const r = rand(seed);
  for (let i = 0; i < w * h; i++) {
    const n = (r() - 0.5) * amp * grain;
    img.data[i * 4] = Math.max(0, Math.min(255, base[0] + n));
    img.data[i * 4 + 1] = Math.max(0, Math.min(255, base[1] + n));
    img.data[i * 4 + 2] = Math.max(0, Math.min(255, base[2] + n));
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

export function asphaltTexture(): THREE.Texture {
  const k = 'asphalt';
  if (cache.has(k)) return cache.get(k)!;
  const w = 512;
  const c = canvas(w, w);
  const ctx = c.getContext('2d')!;
  noiseFill(ctx, w, w, [58, 60, 64], 26, 7);
  const r = rand(11);
  // agregados claros
  for (let i = 0; i < 9000; i++) {
    const g = 70 + r() * 70;
    ctx.fillStyle = `rgba(${g},${g},${g + 4},${0.25 + r() * 0.35})`;
    ctx.fillRect(r() * w, r() * w, 1 + r() * 1.6, 1 + r() * 1.6);
  }
  // manchas e remendos
  for (let i = 0; i < 14; i++) {
    const x = r() * w;
    const y = r() * w;
    const rad = 20 + r() * 80;
    const grd = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const dark = r() < 0.6;
    grd.addColorStop(0, dark ? 'rgba(20,20,22,0.18)' : 'rgba(120,120,125,0.08)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // fissuras finas
  ctx.strokeStyle = 'rgba(25,25,28,0.35)';
  for (let i = 0; i < 10; i++) {
    ctx.lineWidth = 0.6 + r();
    ctx.beginPath();
    let x = r() * w;
    let y = r() * w;
    ctx.moveTo(x, y);
    for (let j = 0; j < 8; j++) {
      x += (r() - 0.5) * 40;
      y += r() * 30;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const t = finish(new THREE.CanvasTexture(c));
  cache.set(k, t);
  return t;
}

export function asphaltRoughness(): THREE.Texture {
  const k = 'asphalt-r';
  if (cache.has(k)) return cache.get(k)!;
  const w = 256;
  const c = canvas(w, w);
  const ctx = c.getContext('2d')!;
  noiseFill(ctx, w, w, [215, 215, 215], 60, 3);
  const t = finish(new THREE.CanvasTexture(c), true, false);
  cache.set(k, t);
  return t;
}

export function grassTexture(theme: string): THREE.Texture {
  const k = 'grass-' + theme;
  if (cache.has(k)) return cache.get(k)!;
  const w = 512;
  const c = canvas(w, w);
  const ctx = c.getContext('2d')!;
  const base: [number, number, number] =
    theme === 'costa' ? [118, 132, 70] : theme === 'tropical' ? [62, 118, 48] : theme === 'montanha' ? [70, 108, 54] : theme === 'cidade' ? [84, 112, 60] : [76, 122, 56];
  noiseFill(ctx, w, w, base, 30, 21);
  const r = rand(5);
  for (let i = 0; i < 26000; i++) {
    const x = r() * w;
    const y = r() * w;
    const l = (r() - 0.5) * 50;
    ctx.strokeStyle = `rgba(${base[0] + l},${base[1] + l + 12},${base[2] + l},0.55)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (r() - 0.5) * 3, y - 2 - r() * 4);
    ctx.stroke();
  }
  // faixas de corte do gramado
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(0, (i * w) / 8, w, w / 8);
  }
  const t = finish(new THREE.CanvasTexture(c));
  cache.set(k, t);
  return t;
}

export function gravelTexture(): THREE.Texture {
  const k = 'gravel';
  if (cache.has(k)) return cache.get(k)!;
  const w = 256;
  const c = canvas(w, w);
  const ctx = c.getContext('2d')!;
  noiseFill(ctx, w, w, [176, 160, 132], 40, 9);
  const r = rand(3);
  for (let i = 0; i < 5000; i++) {
    const g = 120 + r() * 110;
    ctx.fillStyle = `rgb(${g},${g * 0.92},${g * 0.78})`;
    ctx.beginPath();
    ctx.arc(r() * w, r() * w, 0.6 + r() * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = finish(new THREE.CanvasTexture(c));
  cache.set(k, t);
  return t;
}

export function concreteTexture(): THREE.Texture {
  const k = 'concrete';
  if (cache.has(k)) return cache.get(k)!;
  const w = 256;
  const c = canvas(w, w);
  const ctx = c.getContext('2d')!;
  noiseFill(ctx, w, w, [168, 168, 164], 22, 13);
  ctx.strokeStyle = 'rgba(60,60,60,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.lineTo(w, 1);
  ctx.moveTo(1, 0);
  ctx.lineTo(1, w);
  ctx.stroke();
  const t = finish(new THREE.CanvasTexture(c));
  cache.set(k, t);
  return t;
}

export function tyreWallTexture(): THREE.Texture {
  const k = 'tyrewall';
  if (cache.has(k)) return cache.get(k)!;
  const w = 256;
  const h = 128;
  const c = canvas(w, h);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#121214';
  ctx.fillRect(0, 0, w, h);
  const rows = 3;
  const cols = 8;
  for (let rr = 0; rr < rows; rr++) {
    for (let cc = 0; cc < cols; cc++) {
      const cx = ((cc + (rr % 2) * 0.5) * w) / cols + w / cols / 2;
      const cy = (rr * h) / rows + h / rows / 2;
      ctx.fillStyle = '#1d1e21';
      ctx.beginPath();
      ctx.arc(cx, cy, h / rows / 2 - 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0a0a0b';
      ctx.beginPath();
      ctx.arc(cx, cy, h / rows / 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // faixa de proteção colorida
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(0, h * 0.42, w, h * 0.16);
  ctx.fillStyle = '#e02020';
  for (let i = 0; i < 4; i++) ctx.fillRect((i * w) / 4, h * 0.42, w / 8, h * 0.16);
  const t = finish(new THREE.CanvasTexture(c));
  cache.set(k, t);
  return t;
}

export function armcoTexture(): THREE.Texture {
  const k = 'armco';
  if (cache.has(k)) return cache.get(k)!;
  const w = 64;
  const h = 128;
  const c = canvas(w, h);
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#9aa1a8');
  g.addColorStop(0.25, '#e4e8ec');
  g.addColorStop(0.5, '#7f868d');
  g.addColorStop(0.75, '#e4e8ec');
  g.addColorStop(1, '#8a9097');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const t = finish(new THREE.CanvasTexture(c));
  cache.set(k, t);
  return t;
}

export function fenceTexture(): THREE.Texture {
  const k = 'fence';
  if (cache.has(k)) return cache.get(k)!;
  const w = 64;
  const c = canvas(w, w);
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, w);
  ctx.strokeStyle = 'rgba(200,205,210,0.75)';
  ctx.lineWidth = 1.4;
  for (let i = -w; i < w * 2; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + w, w);
    ctx.moveTo(i + w, 0);
    ctx.lineTo(i, w);
    ctx.stroke();
  }
  const t = finish(new THREE.CanvasTexture(c));
  cache.set(k, t);
  return t;
}

const SPONSORS = [
  { name: 'VELTRA', bg: '#0b0f1a', fg: '#ff3b1f' },
  { name: 'NORDKRAFT', bg: '#f2f2f2', fg: '#0a3d91' },
  { name: 'AURUM OIL', bg: '#1a1306', fg: '#ffc53d' },
  { name: 'HELIX', bg: '#00a36c', fg: '#ffffff' },
  { name: 'KAIZEN TIRES', bg: '#111', fg: '#f5f5f5' },
  { name: 'ORBITA', bg: '#3d1bff', fg: '#ffffff' },
  { name: 'TERRAVOLT', bg: '#0a0a0a', fg: '#7cff4d' },
  { name: 'MARE ALTA', bg: '#003b5c', fg: '#7fd6ff' },
  { name: 'CRONOS', bg: '#f7f3e8', fg: '#1a1a1a' },
  { name: 'PULSAR', bg: '#e01060', fg: '#ffffff' },
  { name: 'FORMULA JOURNEY', bg: '#07090d', fg: '#ff6a3d' },
];

export function sponsorTexture(i: number): THREE.Texture {
  const sp = SPONSORS[i % SPONSORS.length];
  const k = 'sp-' + sp.name;
  if (cache.has(k)) return cache.get(k)!;
  const w = 512;
  const h = 96;
  const c = canvas(w, h);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = sp.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = sp.fg;
  ctx.font = '800 62px "Barlow Condensed", Arial Narrow, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sp.name, w / 2, h / 2 + 3);
  const t = finish(new THREE.CanvasTexture(c), false);
  t.wrapS = THREE.RepeatWrapping;
  cache.set(k, t);
  return t;
}

export const SPONSOR_COUNT = SPONSORS.length;

export function crowdTexture(): THREE.Texture {
  const k = 'crowd';
  if (cache.has(k)) return cache.get(k)!;
  const w = 512;
  const h = 256;
  const c = canvas(w, h);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2a2e36';
  ctx.fillRect(0, 0, w, h);
  const r = rand(77);
  const colors = ['#e63946', '#f1faee', '#457b9d', '#ffb703', '#2a9d8f', '#ef476f', '#ffffff', '#1d3557', '#f4a261', '#8ecae6', '#06d6a0', '#ff6a3d'];
  const rows = 16;
  for (let row = 0; row < rows; row++) {
    const y = (row * h) / rows;
    for (let x = 0; x < w; x += 6 + r() * 3) {
      if (r() < 0.12) continue;
      ctx.fillStyle = colors[Math.floor(r() * colors.length)];
      ctx.fillRect(x, y + 4, 5, h / rows - 6);
      ctx.fillStyle = `rgb(${200 + r() * 40},${150 + r() * 50},${120 + r() * 40})`;
      ctx.beginPath();
      ctx.arc(x + 2.5, y + 3, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const t = finish(new THREE.CanvasTexture(c));
  cache.set(k, t);
  return t;
}

export function windowsTexture(seed: number): THREE.Texture {
  const k = 'win-' + seed;
  if (cache.has(k)) return cache.get(k)!;
  const w = 128;
  const h = 256;
  const c = canvas(w, h);
  const ctx = c.getContext('2d')!;
  const r = rand(seed);
  const tones = ['#c9c2b4', '#a7a29a', '#d8cfc0', '#8f99a3', '#b8b2a6', '#e0d6c4'];
  ctx.fillStyle = tones[seed % tones.length];
  ctx.fillRect(0, 0, w, h);
  for (let y = 8; y < h - 8; y += 22) {
    for (let x = 8; x < w - 8; x += 20) {
      const lit = r();
      ctx.fillStyle = lit < 0.15 ? '#ffe9a8' : lit < 0.6 ? '#2d3a48' : '#46586b';
      ctx.fillRect(x, y, 12, 14);
    }
  }
  const t = finish(new THREE.CanvasTexture(c));
  cache.set(k, t);
  return t;
}

export function numberTexture(num: number, bg: string, fg: string): THREE.Texture {
  const k = `num-${num}-${bg}-${fg}`;
  if (cache.has(k)) return cache.get(k)!;
  const w = 128;
  const c = canvas(w, w);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, w - 8, 18);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.font = '800 92px "Barlow Condensed", Arial Narrow, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), w / 2, w / 2 + 6);
  const t = finish(new THREE.CanvasTexture(c), false);
  cache.set(k, t);
  return t;
}

export function treadTexture(): THREE.Texture {
  const k = 'tread';
  if (cache.has(k)) return cache.get(k)!;
  const w = 64;
  const h = 256;
  const c = canvas(w, h);
  const ctx = c.getContext('2d')!;
  noiseFill(ctx, w, h, [26, 26, 28], 10, 4);
  const t = finish(new THREE.CanvasTexture(c));
  cache.set(k, t);
  return t;
}

export function sidewallTexture(color: string): THREE.Texture {
  const k = 'side-' + color;
  if (cache.has(k)) return cache.get(k)!;
  const w = 256;
  const c = canvas(w, w);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#18181a';
  ctx.fillRect(0, 0, w, w);
  ctx.strokeStyle = color;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(w / 2, w / 2, w * 0.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#d8d8d8';
  ctx.font = '700 22px Arial';
  ctx.textAlign = 'center';
  ctx.save();
  ctx.translate(w / 2, w / 2);
  for (let i = 0; i < 2; i++) {
    ctx.rotate(Math.PI);
    ctx.fillText('KAIZEN', 0, -w * 0.31);
  }
  ctx.restore();
  const t = finish(new THREE.CanvasTexture(c), false);
  cache.set(k, t);
  return t;
}

export function skidTexture(): THREE.Texture {
  const k = 'skid';
  if (cache.has(k)) return cache.get(k)!;
  const w = 32;
  const h = 64;
  const c = canvas(w, h);
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.2, 'rgba(0,0,0,0.85)');
  g.addColorStop(0.8, 'rgba(0,0,0,0.85)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const t = finish(new THREE.CanvasTexture(c));
  cache.set(k, t);
  return t;
}

export function softParticleTexture(): THREE.Texture {
  const k = 'particle';
  if (cache.has(k)) return cache.get(k)!;
  const w = 64;
  const c = canvas(w, w);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, w);
  const t = finish(new THREE.CanvasTexture(c), false);
  cache.set(k, t);
  return t;
}

export function checkerTexture(): THREE.Texture {
  const k = 'checker';
  if (cache.has(k)) return cache.get(k)!;
  const w = 64;
  const c = canvas(w, w);
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4';
      ctx.fillRect((x * w) / 4, (y * w) / 4, w / 4, w / 4);
    }
  const t = finish(new THREE.CanvasTexture(c));
  t.magFilter = THREE.NearestFilter;
  cache.set(k, t);
  return t;
}

// Pintura da equipe mapeada nas carenagens (u = volta da seção, v = comprimento).
// u≈0.25 é o topo, u≈0.75 a parte de baixo, u≈0 e 0.5 as laterais.
export function liveryTexture(primary: string, secondary: string, accent: string, style: number): THREE.Texture {
  const k = `liv-${primary}-${secondary}-${accent}-${style % 4}`;
  if (cache.has(k)) return cache.get(k)!;
  const w = 512;
  const h = 512;
  const c = canvas(w, h);
  const ctx = c.getContext('2d')!;
  // eixo x do canvas = u (volta), eixo y = v (comprimento)
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, w, h);
  // gradiente sutil de profundidade
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,255,255,0.06)');
  g.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const st = style % 4;
  // u: 0 = lateral direita, 0.25 = topo, 0.5 = lateral esquerda, 0.75 = fundo
  // fundo em carbono
  ctx.fillStyle = '#111317';
  ctx.fillRect(0.6 * w, 0, 0.3 * w, h);
  // faixa da cor secundária na parte baixa das laterais, afinando para a frente
  const band = (from: number, dir: 1 | -1) => {
    ctx.beginPath();
    for (let y = 0; y <= h; y += 8) {
      const t = y / h;
      const width = st === 0 ? 0.02 + 0.07 * t : st === 1 ? 0.06 : st === 2 ? 0.03 + 0.05 * Math.sin(t * Math.PI) : 0.02 + 0.08 * t * t;
      ctx.lineTo((from + dir * width) * w, y);
    }
    ctx.lineTo(from * w, h);
    ctx.lineTo(from * w, 0);
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = secondary;
  band(0.6, -1); // lateral esquerda, logo acima do fundo
  band(0.9, 1); // lateral direita
  ctx.fillRect(0.9 * w, 0, 0.1 * w, 0); // (sem efeito; mantém simetria do traço)
  // filete de destaque acima da faixa
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  for (const [from, dir] of [
    [0.6, -1],
    [0.9, 1],
  ] as [number, 1 | -1][]) {
    ctx.beginPath();
    for (let y = 0; y <= h; y += 8) {
      const t = y / h;
      const width = st === 0 ? 0.02 + 0.07 * t : st === 1 ? 0.06 : st === 2 ? 0.03 + 0.05 * Math.sin(t * Math.PI) : 0.02 + 0.08 * t * t;
      ctx.lineTo((from + dir * (width + 0.008)) * w, y);
    }
    ctx.stroke();
  }
  // faixa fina no topo
  ctx.fillStyle = accent;
  ctx.fillRect(0.25 * w - 5, 0, 10, h);
  ctx.fillStyle = secondary;
  ctx.fillRect(0.25 * w - 1.5, 0, 3, h);
  const t = finish(new THREE.CanvasTexture(c));
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(k, t);
  return t;
}

export function carbonTexture(): THREE.Texture {
  const k = 'carbon';
  if (cache.has(k)) return cache.get(k)!;
  const w = 128;
  const c = canvas(w, w);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#121317';
  ctx.fillRect(0, 0, w, w);
  const cell = 16;
  for (let y = 0; y < w; y += cell) {
    for (let x = 0; x < w; x += cell) {
      const horiz = ((x + y) / cell) % 2 === 0;
      const gr = horiz ? ctx.createLinearGradient(x, y, x, y + cell) : ctx.createLinearGradient(x, y, x + cell, y);
      gr.addColorStop(0, '#1b1d22');
      gr.addColorStop(0.5, '#2c2f36');
      gr.addColorStop(1, '#16171b');
      ctx.fillStyle = gr;
      ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }
  const t = finish(new THREE.CanvasTexture(c));
  t.repeat.set(3, 3);
  cache.set(k, t);
  return t;
}
