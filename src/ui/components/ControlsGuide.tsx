// Guia visual de controles: desenho do controle com legendas e teclas do teclado.
import { useState } from 'react';
import { useInputMode } from '../GamepadNav';
import './controls.css';

type Side = 'l' | 'r';
interface Callout {
  label: string;
  sub?: string;
  glyph: string;
  cls: string;
  at: [number, number]; // ponto no controle
  side: Side;
  y: number; // altura da legenda
}

const CALLOUTS: Callout[] = [
  { label: 'Frear', glyph: 'LT', cls: 'sh', at: [306, 104], side: 'l', y: 62 },
  { label: 'Reduzir marcha', sub: 'câmbio manual', glyph: 'LB', cls: 'sh', at: [318, 128], side: 'l', y: 116 },
  { label: 'Direção', sub: 'analógico esquerdo', glyph: 'L', cls: 'st', at: [345, 214], side: 'l', y: 178 },
  { label: 'Reposicionar na pista', glyph: '⧉', cls: 'sm', at: [418, 202], side: 'l', y: 240 },
  { label: 'Navegar nos menus', sub: 'também com o analógico', glyph: '✚', cls: 'sm', at: [396, 286], side: 'l', y: 304 },
  { label: 'Acelerar', glyph: 'RT', cls: 'sh', at: [594, 104], side: 'r', y: 62 },
  { label: 'Subir marcha', sub: 'câmbio manual', glyph: 'RB', cls: 'sh', at: [582, 128], side: 'r', y: 116 },
  { label: 'Pausa', glyph: '☰', cls: 'sm', at: [482, 202], side: 'r', y: 166 },
  { label: 'Trocar câmera', glyph: 'Y', cls: 'y', at: [560, 186], side: 'r', y: 206 },
  { label: 'Olhar para trás · Voltar', glyph: 'B', cls: 'b', at: [588, 214], side: 'r', y: 246 },
  { label: 'Chamar o box', glyph: 'X', cls: 'x', at: [532, 214], side: 'r', y: 286 },
  { label: 'Confirmar · Pular intro', glyph: 'A', cls: 'a', at: [560, 242], side: 'r', y: 326 },
];

function Pad() {
  return (
    <svg viewBox="0 0 900 400" className="cg-pad">
      <defs>
        <linearGradient id="cgBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2c3445" />
          <stop offset="1" stopColor="#161b25" />
        </linearGradient>
        <radialGradient id="cgStick" cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#3b4456" />
          <stop offset="1" stopColor="#11151d" />
        </radialGradient>
      </defs>
      {/* gatilhos e botões de ombro */}
      <path d="M284 96 q22 -18 48 -6 l-4 22 q-24 -8 -46 4 z" fill="#3a4357" />
      <path d="M616 96 q-22 -18 -48 -6 l4 22 q24 -8 46 4 z" fill="#3a4357" />
      <rect x="290" y="120" width="70" height="16" rx="8" fill="#2a3242" />
      <rect x="540" y="120" width="70" height="16" rx="8" fill="#2a3242" />
      {/* corpo */}
      <path
        d="M330 136 Q450 116 570 136 Q640 148 668 230 Q700 330 660 370 Q630 398 598 360 L560 302 Q450 286 340 302 L302 360 Q270 398 240 370 Q200 330 232 230 Q260 148 330 136 Z"
        fill="url(#cgBody)"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="2"
      />
      {/* analógicos */}
      <circle cx="345" cy="214" r="30" fill="#0c0f15" />
      <circle cx="345" cy="214" r="23" fill="url(#cgStick)" />
      <circle cx="505" cy="286" r="27" fill="#0c0f15" />
      <circle cx="505" cy="286" r="20" fill="url(#cgStick)" />
      {/* direcional */}
      <path d="M386 262 h20 v14 h14 v20 h-14 v14 h-20 v-14 h-14 v-20 h14 z" fill="#0f131b" stroke="rgba(255,255,255,0.1)" />
      {/* view / menu */}
      <rect x="408" y="194" width="20" height="14" rx="5" fill="#0f131b" />
      <rect x="472" y="194" width="20" height="14" rx="5" fill="#0f131b" />
      <circle cx="450" cy="168" r="13" fill="#0f131b" stroke="rgba(255,59,31,0.7)" strokeWidth="2" />
      {/* botões frontais */}
      {[
        ['Y', 560, 186, '#c8a42a'],
        ['X', 532, 214, '#2c64c8'],
        ['B', 588, 214, '#c8322a'],
        ['A', 560, 242, '#2e9b3f'],
      ].map(([t, x, y, c]) => (
        <g key={t as string}>
          <circle cx={x as number} cy={y as number} r="13" fill={c as string} />
          <text x={x as number} y={(y as number) + 4.5} textAnchor="middle" className="cg-btxt">
            {t}
          </text>
        </g>
      ))}
      {/* legendas */}
      {CALLOUTS.map((c) => {
        const lx = c.side === 'l' ? 230 : 670;
        const tx = c.side === 'l' ? 200 : 700;
        const anchor = c.side === 'l' ? 'end' : 'start';
        return (
          <g key={c.label} className="cg-call">
            <polyline points={`${c.at[0]},${c.at[1]} ${lx},${c.y} ${c.side === 'l' ? lx - 22 : lx + 22},${c.y}`} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
            {!['a', 'b', 'x', 'y'].includes(c.cls) && <circle cx={c.at[0]} cy={c.at[1]} r="3.5" fill="#fff" />}
            <text x={tx} y={c.y + 5} textAnchor={anchor} className="cg-label">
              {c.label}
            </text>
            {c.sub && (
              <text x={tx} y={c.y + 22} textAnchor={anchor} className="cg-sub">
                {c.sub}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="cg-keys">
      {keys.map((k, i) => (
        <span key={i} className={'cg-key' + (k.length > 3 ? ' wide' : '')}>
          {k}
        </span>
      ))}
    </span>
  );
}

const KEY_GROUPS: { title: string; rows: { keys: string[][]; label: string }[] }[] = [
  {
    title: 'Pilotar',
    rows: [
      { keys: [['W'], ['↑']], label: 'Acelerar' },
      { keys: [['S'], ['↓'], ['Espaço']], label: 'Frear (parado: ré)' },
      { keys: [['A', 'D'], ['←', '→']], label: 'Direção' },
      { keys: [['E'], ['Q']], label: 'Subir / reduzir marcha (câmbio manual)' },
    ],
  },
  {
    title: 'Na corrida',
    rows: [
      { keys: [['C']], label: 'Trocar câmera' },
      { keys: [['B']], label: 'Olhar para trás (segure)' },
      { keys: [['P']], label: 'Chamar o box na próxima volta' },
      { keys: [['R']], label: 'Reposicionar na pista' },
      { keys: [['Enter']], label: 'Pular a apresentação do grid' },
      { keys: [['Esc']], label: 'Pausa' },
    ],
  },
  {
    title: 'Menus',
    rows: [
      { keys: [['↑', '↓', '←', '→']], label: 'Navegar' },
      { keys: [['Enter']], label: 'Confirmar' },
      { keys: [['Esc']], label: 'Voltar' },
      { keys: [['Q'], ['E']], label: 'Aba anterior / próxima' },
      { keys: [['Y']], label: 'Ir para a pista' },
    ],
  },
];

export function ControlsGuide() {
  const mode = useInputMode();
  const [tab, setTab] = useState<'pad' | 'keys'>(mode === 'pad' ? 'pad' : 'keys');
  return (
    <div className="cg">
      <div className="cg-tabs">
        <button className={'cg-tab' + (tab === 'pad' ? ' on' : '')} onClick={() => setTab('pad')}>
          🎮 Controle
        </button>
        <button className={'cg-tab' + (tab === 'keys' ? ' on' : '')} onClick={() => setTab('keys')}>
          ⌨ Teclado
        </button>
        <span className="cg-note">{tab === 'pad' ? 'Xbox, PlayStation e similares · vibra ao bater e nas zebras' : 'Funciona junto com o mouse nos menus'}</span>
      </div>
      {tab === 'pad' ? (
        <Pad />
      ) : (
        <div className="cg-kgrid">
          {KEY_GROUPS.map((g) => (
            <div key={g.title} className="cg-kcol">
              <div className="cg-ktitle">{g.title}</div>
              {g.rows.map((r) => (
                <div key={r.label} className="cg-krow">
                  <span className="cg-kalt">
                    {r.keys.map((k, i) => (
                      <span key={i} className="cg-kgroup">
                        {i > 0 && <span className="cg-or">{r.label.includes(' / ') ? '/' : 'ou'}</span>}
                        <Keys keys={k} />
                      </span>
                    ))}
                  </span>
                  <span className="cg-klabel">{r.label}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
