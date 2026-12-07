import { useCallback, useRef } from 'react';
import { useInputMode } from '../GamepadNav';
import './pad.css';

type CycleFn = (d: 1 | -1) => void;

// Liga um elemento ao GamepadNav: com o foco nele, esquerda/direita chamam onCycle
export function useCycle(onCycle: CycleFn) {
  const cb = useRef(onCycle);
  cb.current = onCycle;
  return useCallback((el: HTMLElement | null) => {
    if (el) (el as HTMLElement & { __cycle?: CycleFn }).__cycle = (d) => cb.current(d);
  }, []);
}

export function cycleIn<T>(list: readonly T[], cur: T, d: 1 | -1) {
  const i = Math.max(0, list.indexOf(cur));
  return list[(i + d + list.length) % list.length];
}

// Linha de ajuste: rótulo à esquerda, ‹ valor › à direita. ◀ ▶ muda, A avança.
export function PickRow({ label, note, value, onCycle, autoFocus, disabled }: { label: string; note?: string; value: React.ReactNode; onCycle: CycleFn; autoFocus?: boolean; disabled?: boolean }) {
  const ref = useCycle(onCycle);
  return (
    <button ref={ref} className="pk-row" data-cycle autoFocus={autoFocus} disabled={disabled} onClick={() => onCycle(1)}>
      <span className="pk-label">
        {label}
        {note && <small>{note}</small>}
      </span>
      <span className="pk-value">
        <i
          className="pk-arrow"
          onClick={(e) => {
            e.stopPropagation();
            onCycle(-1);
          }}
        >
          ‹
        </i>
        <b>{value}</b>
        <i
          className="pk-arrow"
          onClick={(e) => {
            e.stopPropagation();
            onCycle(1);
          }}
        >
          ›
        </i>
      </span>
    </button>
  );
}

// Grupo de cartões que vale como uma única parada do foco: ◀ ▶ troca a escolha.
// Os cartões continuam clicáveis com o mouse, mas o controle não passa por cada um.
export function CycleGroup({ label, extra, onCycle, children, className, autoFocus }: { label: string; extra?: React.ReactNode; onCycle: CycleFn; children: React.ReactNode; className?: string; autoFocus?: boolean }) {
  const ref = useCycle(onCycle);
  return (
    <div
      ref={ref}
      className={'cg ' + (className ?? '')}
      tabIndex={0}
      data-cycle
      data-autofocus={autoFocus ? '' : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCycle(1);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) onCycle(1);
      }}
    >
      <div className="cg-head">
        <span className="eyebrow">{label}</span>
        {extra}
        <span className="cg-hint">◀ ▶</span>
      </div>
      <div className="cg-body" data-nav-skip>
        {children}
      </div>
    </div>
  );
}

export function Toggle(v: boolean) {
  return v ? 'Ligado' : 'Desligado';
}

// Abas internas com LT/RT (Z/C no teclado)
export function SubTabs<T extends string>({ tabs, value, onChange }: { tabs: [T, string][]; value: T; onChange: (v: T) => void }) {
  const keys = tabs.map(([k]) => k);
  const go = (d: 1 | -1) => onChange(cycleIn(keys, value, d));
  const pad = useInputMode() === 'pad';
  return (
    <div className="subtabs">
      <button className="subtab-bump" data-subtab-prev tabIndex={-1} onClick={() => go(-1)}>
        {pad ? <span className="glyph g-LT">LT</span> : <span className="kbd">Z</span>}
      </button>
      {tabs.map(([k, label]) => (
        <button key={k} tabIndex={-1} className={'subtab' + (k === value ? ' on' : '')} onClick={() => onChange(k)}>
          {label}
        </button>
      ))}
      <button className="subtab-bump" data-subtab-next tabIndex={-1} onClick={() => go(1)}>
        {pad ? <span className="glyph g-RT">RT</span> : <span className="kbd">C</span>}
      </button>
    </div>
  );
}
