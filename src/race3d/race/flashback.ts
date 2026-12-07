// Flashback: guarda o estado da corrida a cada segundo e permite voltar alguns segundos.
// Copia profunda do estado (carros, IA, cronometragem), mantendo compartilhado o que é
// fixo e pesado: pista, configuração, especificação do carro e perfis de velocidade.

const SHARED_KEYS = new Set(['track', 'cfg', 'spec', 'profile', 'profiles', 'entry', 'snaps']);

function cloneValue(x: unknown, memo: Map<object, unknown>, key?: string): unknown {
  if (x === null || typeof x !== 'object') return x;
  if (key && SHARED_KEYS.has(key)) return x;
  const o = x as object;
  const hit = memo.get(o);
  if (hit !== undefined) return hit;
  if (ArrayBuffer.isView(o)) {
    const c = (o as unknown as Float64Array).slice();
    memo.set(o, c);
    return c;
  }
  if (Array.isArray(o)) {
    const c: unknown[] = new Array(o.length);
    memo.set(o, c);
    for (let i = 0; i < o.length; i++) c[i] = cloneValue(o[i], memo);
    return c;
  }
  if (o instanceof Set) {
    const c = new Set();
    memo.set(o, c);
    for (const v of o) c.add(cloneValue(v, memo));
    return c;
  }
  if (o instanceof Map) {
    const c = new Map();
    memo.set(o, c);
    for (const [k, v] of o) c.set(k, cloneValue(v, memo));
    return c;
  }
  const c = Object.create(Object.getPrototypeOf(o)) as Record<string, unknown>;
  memo.set(o, c);
  for (const k of Object.keys(o)) c[k] = cloneValue((o as Record<string, unknown>)[k], memo, k);
  return c;
}

export function snapshotOf(target: object): Record<string, unknown> {
  const memo = new Map<object, unknown>();
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(target)) {
    if (SHARED_KEYS.has(k)) continue;
    out[k] = cloneValue((target as Record<string, unknown>)[k], memo, k);
  }
  return out;
}

export function restoreInto(target: object, snap: Record<string, unknown>) {
  // copia de novo para que o mesmo ponto possa ser usado mais de uma vez
  const fresh = snapshotOf(snap);
  for (const k of Object.keys(fresh)) (target as Record<string, unknown>)[k] = fresh[k];
}
