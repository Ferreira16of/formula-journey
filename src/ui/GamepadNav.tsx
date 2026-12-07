// Navegação por controle (e teclado) nos menus, estilo console:
// direcional/analógico move o foco, A confirma, B volta, LB/RB trocam de aba.
import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { sfx } from './sfx';

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function visible(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const st = getComputedStyle(el);
  if (st.visibility === 'hidden' || st.display === 'none' || st.pointerEvents === 'none') return false;
  // dentro de um modal aberto, só navega no modal
  const modal = document.querySelector('.hud-modal, [data-modal]');
  if (modal && !modal.contains(el)) return false;
  return r.bottom > -200 && r.top < window.innerHeight + 400;
}

function candidates() {
  return [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.tabIndex >= 0 && !el.closest('[data-nav-skip]') && visible(el));
}

export function moveFocus(dir: 'up' | 'down' | 'left' | 'right') {
  const cur = document.activeElement as HTMLElement | null;
  const list = candidates();
  if (!list.length) return;
  if (!cur || cur === document.body || !list.includes(cur)) {
    const first = list.find((e) => e.dataset.autofocus !== undefined) ?? list.find((e) => e.classList.contains('primary')) ?? list[0];
    first.focus();
    first.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    sfx.hover();
    return;
  }
  const r = cur.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of list) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect();
    const x = b.left + b.width / 2;
    const y = b.top + b.height / 2;
    const dx = x - cx;
    const dy = y - cy;
    let main = 0;
    let side = 0;
    if (dir === 'right') {
      if (b.left < r.right - 4 && dx <= 4) continue;
      main = Math.max(0, b.left - r.right);
      side = Math.abs(dy);
    } else if (dir === 'left') {
      if (b.right > r.left + 4 && dx >= -4) continue;
      main = Math.max(0, r.left - b.right);
      side = Math.abs(dy);
    } else if (dir === 'down') {
      if (b.top < r.bottom - 4 && dy <= 4) continue;
      main = Math.max(0, b.top - r.bottom);
      side = Math.abs(dx);
    } else {
      if (b.bottom > r.top + 4 && dy >= -4) continue;
      main = Math.max(0, r.top - b.bottom);
      side = Math.abs(dx);
    }
    const score = main + side * 2.2;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  if (best) {
    best.focus({ preventScroll: true });
    best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    sfx.hover();
  }
}

function adjustRange(el: HTMLInputElement, d: number) {
  const step = Number(el.step) || 1;
  const min = Number(el.min);
  const max = Number(el.max);
  const v = Math.min(max, Math.max(min, Number(el.value) + d * step));
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  setter.call(el, String(v));
  el.dispatchEvent(new Event('input', { bubbles: true }));
  sfx.hover();
}

function cycleSelect(el: HTMLSelectElement, d: number) {
  const n = el.options.length;
  el.selectedIndex = (el.selectedIndex + d + n) % n;
  el.dispatchEvent(new Event('change', { bubbles: true }));
  sfx.hover();
}

export function navEnabled() {
  return document.body.dataset.nav !== 'off';
}

// Linhas de ajuste (data-cycle) trocam o valor com esquerda/direita em vez de mover o foco
function tryCycle(el: Element | null, dir: string) {
  if (!(el instanceof HTMLElement) || el.dataset.cycle === undefined || (dir !== 'left' && dir !== 'right')) return false;
  const fn = (el as HTMLElement & { __cycle?: (d: 1 | -1) => void }).__cycle;
  if (!fn) return false;
  sfx.tab();
  fn(dir === 'left' ? -1 : 1);
  return true;
}

function pressBack(nav: (n: number) => void, path: string) {
  const backBtn = [...document.querySelectorAll<HTMLElement>('[data-back]')].find(visible);
  sfx.back();
  if (backBtn) backBtn.click();
  else if (path !== '/') nav(-1);
}

// Abas internas da tela (LT/RT): trocam a seção sem andar pela página
function pressSubTab(d: 1 | -1) {
  const el = [...document.querySelectorAll<HTMLElement>(d > 0 ? '[data-subtab-next]' : '[data-subtab-prev]')].pop();
  if (el) {
    sfx.tab();
    el.click();
    return true;
  }
  return false;
}

function pressTab(d: 1 | -1) {
  const el = document.querySelector<HTMLElement>(d > 0 ? '[data-tab-next]' : '[data-tab-prev]');
  if (el) {
    sfx.tab();
    el.click();
  }
}

// Botões de ação: a tela marca o alvo com data-pad-x / data-pad-y / data-pad-view / data-pad-start
function pressAction(kind: 'x' | 'y' | 'view' | 'start') {
  const list = [...document.querySelectorAll<HTMLElement>(`[data-pad-${kind}]`)].filter((el) => visible(el) && !(el as HTMLButtonElement).disabled);
  const el = list[list.length - 1]; // o mais recente (ex.: dentro de um modal)
  if (el) {
    sfx.select();
    el.click();
  }
}

// Rola o painel do elemento em foco (ou o maior painel rolável visível)
function scrollable(el: HTMLElement | null): HTMLElement | null {
  while (el && el !== document.body) {
    const st = getComputedStyle(el);
    if ((st.overflowY === 'auto' || st.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 4) return el;
    el = el.parentElement;
  }
  return null;
}
export function scrollPanel(dy: number) {
  let target = scrollable(document.activeElement as HTMLElement | null);
  if (!target) {
    const all = [...document.querySelectorAll<HTMLElement>('.scroll-y, .content, .cr-col')].filter((e) => e.scrollHeight > e.clientHeight + 4 && visible(e));
    all.sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth);
    target = all[0] ?? null;
  }
  target?.scrollBy({ top: dy });
}

// Lê da tela quais ações extras existem, para mostrar as dicas certas no rodapé
export function useActionHints() {
  const [hints, setHints] = useState<{ x?: string; y?: string; view?: string; start?: string }>({});
  useEffect(() => {
    const read = () => {
      const label = (k: string) => {
        const list = [...document.querySelectorAll<HTMLElement>(`[data-pad-${k}]`)].filter(visible);
        const el = list[list.length - 1];
        return el ? el.dataset.hint ?? el.textContent?.trim() ?? '' : undefined;
      };
      const next = { x: label('x'), y: label('y'), view: label('view'), start: label('start') };
      setHints((h) => (JSON.stringify(h) === JSON.stringify(next) ? h : next));
    };
    read();
    const id = setInterval(read, 400);
    return () => clearInterval(id);
  }, []);
  return hints;
}

// Usa o modo de entrada para mostrar foco e dicas de botões certas
export function useInputMode() {
  const [mode, setMode] = useState<'mouse' | 'pad' | 'keys'>(() => (document.body.dataset.input as 'pad') ?? 'mouse');
  useEffect(() => {
    const obs = new MutationObserver(() => setMode((document.body.dataset.input as 'pad') ?? 'mouse'));
    obs.observe(document.body, { attributes: true, attributeFilter: ['data-input'] });
    return () => obs.disconnect();
  }, []);
  return mode;
}

export function GamepadNav() {
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => {
    let raf = 0;
    const prev: boolean[] = [];
    let repeatAt = 0;
    let heldDir = '';
    const trig = { lt: false, rt: false };
    const setInput = (m: string) => {
      if (document.body.dataset.input !== m) document.body.dataset.input = m;
    };
    const onMouse = () => setInput('mouse');
    const onKey = (e: KeyboardEvent) => {
      if (!navEnabled()) {
        setInput('keys');
        return;
      }
      const tag = (document.activeElement?.tagName ?? '').toLowerCase();
      const typing = tag === 'input' && (document.activeElement as HTMLInputElement).type !== 'range' && (document.activeElement as HTMLInputElement).type !== 'checkbox';
      if (e.key === 'Escape') {
        if (document.querySelector('.hud')) return; // a corrida trata o Esc
        e.preventDefault();
        pressBack(nav, loc.pathname);
        return;
      }
      if (typing) return;
      const map: Record<string, 'up' | 'down' | 'left' | 'right'> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
      if (map[e.key] && !document.querySelector('.hud:not(:has(.hud-modal))')) {
        const el = document.activeElement as HTMLElement | null;
        if (el instanceof HTMLInputElement && el.type === 'range' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
        e.preventDefault();
        setInput('keys');
        if (!tryCycle(el, map[e.key])) moveFocus(map[e.key]);
      }
      if ((e.key === 'q' || e.key === 'Q') && !typing) pressTab(-1);
      if ((e.key === 'e' || e.key === 'E') && !typing && !document.querySelector('.hud')) pressTab(1);
      if (!typing && !document.querySelector('.hud')) {
        const k = e.key.toLowerCase();
        if (k === 'y') pressAction('y');
        if (k === 'x') pressAction('x');
        if (k === 'tab') {
          e.preventDefault();
          pressAction('view');
        }
        if (k === 'm') pressAction('start');
        if (k === 'z') pressSubTab(-1);
        if (k === 'c') pressSubTab(1);
        if (k === 'pagedown') scrollPanel(220);
        if (k === 'pageup') scrollPanel(-220);
      }
    };
    const onClick = (e: MouseEvent) => {
      const t = (e.target as HTMLElement).closest('button, a');
      if (t && !t.closest('.hud')) sfx.select();
    };
    const onOver = (e: MouseEvent) => {
      const t = (e.target as HTMLElement).closest('button:not([disabled]), a[href]');
      if (t && t !== (onOver as unknown as { last?: Element }).last) {
        (onOver as unknown as { last?: Element }).last = t;
        if (!t.closest('.hud')) sfx.hover();
      }
    };
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const gp = [...pads].find((p) => p && p.connected);
      if (!gp) return;
      const b = (i: number) => !!gp.buttons[i]?.pressed;
      const edge = (i: number) => b(i) && !prev[i];
      const ax = gp.axes[0] ?? 0;
      const ay = gp.axes[1] ?? 0;
      let dir = '';
      if (b(12) || ay < -0.6) dir = 'up';
      else if (b(13) || ay > 0.6) dir = 'down';
      else if (b(14) || ax < -0.6) dir = 'left';
      else if (b(15) || ax > 0.6) dir = 'right';
      const any = gp.buttons.some((x) => x.pressed) || Math.abs(ax) > 0.5 || Math.abs(ay) > 0.5;
      if (any) setInput('pad');
      if (navEnabled()) {
        const now = performance.now();
        if (dir) {
          if (dir !== heldDir || now > repeatAt) {
            const el = document.activeElement as HTMLElement | null;
            if (el instanceof HTMLInputElement && el.type === 'range' && (dir === 'left' || dir === 'right')) adjustRange(el, dir === 'left' ? -1 : 1);
            else if (el instanceof HTMLSelectElement && (dir === 'left' || dir === 'right')) cycleSelect(el, dir === 'left' ? -1 : 1);
            else if (!tryCycle(el, dir)) moveFocus(dir as 'up');
            repeatAt = now + (dir === heldDir ? 110 : 360);
            heldDir = dir;
          }
        } else heldDir = '';
        if (edge(0)) {
          const el = document.activeElement as HTMLElement | null;
          if (el && el !== document.body) {
            if (el instanceof HTMLInputElement && el.type === 'checkbox') el.click();
            else if (!(el instanceof HTMLInputElement) && !(el instanceof HTMLSelectElement)) el.click();
          } else moveFocus('down');
        }
        if (edge(1)) pressBack(nav, loc.pathname);
        if (edge(4)) pressTab(-1);
        if (edge(5)) pressTab(1);
        if (edge(2)) pressAction('x');
        if (edge(3)) pressAction('y');
        if (edge(8)) pressAction('view');
        if (edge(9)) pressAction('start');
        // gatilhos: trocam as abas internas da tela quando existem; senão rolam o painel
        const hasSub = !!document.querySelector('[data-subtab-next]');
        const lt = (gp.buttons[6]?.value ?? 0) > 0.6;
        const rt = (gp.buttons[7]?.value ?? 0) > 0.6;
        if (hasSub) {
          if (rt && !trig.rt) pressSubTab(1);
          if (lt && !trig.lt) pressSubTab(-1);
        }
        trig.lt = lt;
        trig.rt = rt;
        const ry = gp.axes[3] ?? 0;
        const tv = hasSub ? 0 : (gp.buttons[7]?.value ?? 0) - (gp.buttons[6]?.value ?? 0);
        const amount = (Math.abs(ry) > 0.15 ? ry : 0) + (Math.abs(tv) > 0.1 ? tv : 0);
        if (amount) scrollPanel(amount * 16);
      }
      for (let i = 0; i < gp.buttons.length; i++) prev[i] = !!gp.buttons[i]?.pressed;
    };
    raf = requestAnimationFrame(loop);
    window.addEventListener('mousemove', onMouse);
    window.addEventListener('keydown', onKey);
    window.addEventListener('click', onClick, true);
    window.addEventListener('mouseover', onOver);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', onMouse);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('mouseover', onOver);
    };
  }, [nav, loc.pathname]);
  return null;
}

// Dicas de botões no rodapé (glifos de controle ou teclas)
export function PadHints({ items }: { items: { pad: 'A' | 'B' | 'X' | 'Y' | 'LB' | 'RB' | 'LT' | 'RT' | 'START' | 'VIEW' | 'RS'; key: string; label: string }[] }) {
  const mode = useInputMode();
  const glyph = (p: string) => (p === 'START' ? '☰' : p === 'VIEW' ? '⧉' : p);
  return (
    <div className="pad-hints">
      {items.map((it) => (
        <span key={it.label} className="pad-hint">
          {mode === 'pad' ? <span className={'glyph g-' + it.pad}>{glyph(it.pad)}</span> : <span className="kbd">{it.key}</span>}
          {it.label}
        </span>
      ))}
    </div>
  );
}

// Aviso quando um controle é conectado/desconectado
export function PadToast() {
  const [msg, setMsg] = useState<{ title: string; sub: string } | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const show = (title: string, sub: string) => {
      setMsg({ title, sub });
      clearTimeout(t);
      t = setTimeout(() => setMsg(null), 3600);
    };
    const on = (e: GamepadEvent) => {
      document.body.dataset.input = 'pad';
      sfx.confirm();
      show('Controle conectado', e.gamepad.id.replace(/\(.*?\)/g, '').trim().slice(0, 48) || 'Pronto para jogar');
    };
    const off = () => show('Controle desconectado', 'Use teclado e mouse ou reconecte o controle');
    window.addEventListener('gamepadconnected', on);
    window.addEventListener('gamepaddisconnected', off);
    return () => {
      window.removeEventListener('gamepadconnected', on);
      window.removeEventListener('gamepaddisconnected', off);
      clearTimeout(t);
    };
  }, []);
  if (!msg) return null;
  return (
    <div className="pad-toast">
      <span className="glyph g-A" style={{ width: 30, height: 30 }}>🎮</span>
      <div>
        {msg.title}
        <span>{msg.sub}</span>
      </div>
    </div>
  );
}
