import type { ReactNode } from 'react';
import { COUNTRY_MAP } from '../../game/data/names';
import type { Driver, Team } from '../../game/types';
import { CATEGORIES } from '../../game/data/categories';

export function Flag({ code, size = 18 }: { code: string; size?: number }) {
  const c = COUNTRY_MAP[code];
  const w = size * 1.5;
  const h = size;
  if (!c) return <span className="chip">{code}</span>;
  const f = c.flag;
  const cols = f.colors;
  let body: ReactNode = null;
  switch (f.type) {
    case 'h':
      body = cols.map((col, i) => <rect key={i} x={0} y={(i * h) / cols.length} width={w} height={h / cols.length + 0.5} fill={col} />);
      break;
    case 'v':
      body = cols.map((col, i) => <rect key={i} x={(i * w) / cols.length} y={0} width={w / cols.length + 0.5} height={h} fill={col} />);
      break;
    case 'nordic':
      body = (
        <>
          <rect width={w} height={h} fill={cols[0]} />
          <rect x={w * 0.3} y={0} width={h * 0.22} height={h} fill={cols[1]} />
          <rect x={0} y={h * 0.39} width={w} height={h * 0.22} fill={cols[1]} />
        </>
      );
      break;
    case 'circle':
      body = (
        <>
          <rect width={w} height={h} fill={cols[0]} />
          <circle cx={w / 2} cy={h / 2} r={h * 0.3} fill={cols[1]} />
        </>
      );
      break;
    case 'diamond':
      body = (
        <>
          <rect width={w} height={h} fill={cols[0]} />
          <polygon points={`${w / 2},${h * 0.1} ${w * 0.92},${h / 2} ${w / 2},${h * 0.9} ${w * 0.08},${h / 2}`} fill={cols[1]} />
          <circle cx={w / 2} cy={h / 2} r={h * 0.22} fill={cols[2]} />
        </>
      );
      break;
    case 'cross':
      body = (
        <>
          <rect width={w} height={h} fill={cols[0]} />
          <rect x={w * 0.42} y={0} width={w * 0.16} height={h} fill={cols[1]} />
          <rect x={0} y={h * 0.38} width={w} height={h * 0.24} fill={cols[1]} />
          <rect x={w * 0.46} y={0} width={w * 0.08} height={h} fill={cols[2]} />
          <rect x={0} y={h * 0.44} width={w} height={h * 0.12} fill={cols[2]} />
        </>
      );
      break;
    case 'stripes':
      body = (
        <>
          {Array.from({ length: 9 }, (_, i) => (
            <rect key={i} x={0} y={(i * h) / 9} width={w} height={h / 9 + 0.3} fill={i % 2 ? cols[1] : cols[0]} />
          ))}
          <rect width={w * 0.38} height={h * 0.55} fill={cols[0]} />
          <circle cx={w * 0.19} cy={h * 0.27} r={h * 0.15} fill="#fcd116" />
        </>
      );
      break;
    case 'canton':
      body = (
        <>
          {Array.from({ length: 7 }, (_, i) => (
            <rect key={i} x={0} y={(i * h) / 7} width={w} height={h / 7 + 0.3} fill={i % 2 ? cols[1] : cols[0]} />
          ))}
          <rect width={w * 0.42} height={h * 0.54} fill={cols[2]} />
        </>
      );
      break;
  }
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ borderRadius: 3, flexShrink: 0, boxShadow: '0 0 0 1px rgba(255,255,255,0.12)', verticalAlign: 'middle' }}>
      <title>{c.name}</title>
      {body}
    </svg>
  );
}

export function AttrBar({ label, value, max = 100, color, delta }: { label: string; value: number; max?: number; color?: string; delta?: number }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  // barra em segmentos, branca; nota alta ganha o vermelho de destaque
  const tone = color ?? (value >= 80 ? 'var(--accent)' : '#f2f2f5');
  return (
    <div className="attr" style={{ display: 'grid', gridTemplateColumns: '120px 1fr 44px', alignItems: 'center', gap: 10 }}>
      <span className="dim attr-label" style={{ fontSize: 13 }}>
        {label}
      </span>
      <div className="attr-track">
        <div className="attr-fill" style={{ width: `${pct}%`, background: tone }} />
      </div>
      <span className="mono attr-val" style={{ fontWeight: 700, textAlign: 'right' }}>
        {Math.round(value)}
        {delta ? <small className={delta > 0 ? 'good' : 'bad'}> {delta > 0 ? '+' : ''}{delta.toFixed(1)}</small> : null}
      </span>
    </div>
  );
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: string }) {
  return (
    <div className="panel" style={{ padding: '14px 16px', display: 'grid', gap: 4 }}>
      <span className="eyebrow">{label}</span>
      <span className="display" style={{ fontSize: 34, color: accent }}>
        {value}
      </span>
      {sub && <span className="muted" style={{ fontSize: 12 }}>{sub}</span>}
    </div>
  );
}

export function TeamBadge({ team, size = 34 }: { team: Team; size?: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        background: `linear-gradient(135deg, ${team.primary} 0 55%, ${team.secondary} 55% 72%, ${team.accent} 72%)`,
        display: 'grid',
        placeItems: 'center',
        fontFamily: 'var(--font-display)',
        fontWeight: 800,
        fontSize: size * 0.34,
        color: '#fff',
        textShadow: '0 1px 3px rgba(0,0,0,.7)',
        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.15)',
        flexShrink: 0,
      }}
    >
      {team.shortName}
    </div>
  );
}

export function Helmet({ driver, size = 56 }: { driver: Driver; size?: number }) {
  const a = driver.appearance;
  const id = `hg-${driver.id}`;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ flexShrink: 0 }}>
      <defs>
        <clipPath id={id}>
          <path d="M14 58 C14 28 34 10 58 10 C80 10 92 28 92 52 L92 70 C92 80 86 86 76 86 L30 86 C20 86 14 78 14 70 Z" />
        </clipPath>
        <linearGradient id={id + 'g'} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect width="100" height="100" fill={a.helmetPrimary} />
        {a.helmetPattern === 'faixa' && <rect x="0" y="30" width="100" height="14" fill={a.helmetSecondary} />}
        {a.helmetPattern === 'divisao' && <polygon points="0,100 100,20 100,100" fill={a.helmetSecondary} />}
        {a.helmetPattern === 'estrela' && <polygon points="50,14 57,32 76,32 61,43 67,62 50,50 33,62 39,43 24,32 43,32" fill={a.helmetSecondary} />}
        {a.helmetPattern === 'chamas' && <path d="M0 80 Q20 40 30 70 Q40 30 55 66 Q65 26 78 64 Q88 36 100 60 L100 100 L0 100 Z" fill={a.helmetSecondary} />}
        <rect width="100" height="100" fill={`url(#${id}g)`} />
      </g>
      <path d="M40 46 L90 46 L92 62 L46 64 C40 64 38 56 40 46 Z" fill="#0d1117" />
      <path d="M44 48 L86 48 L87 52 L45 53 Z" fill="rgba(140,180,255,.35)" />
    </svg>
  );
}

export function CategoryTag({ cat }: { cat: keyof typeof CATEGORIES }) {
  const c = CATEGORIES[cat];
  return (
    <span className="chip" style={{ background: c.accent + '22', borderColor: c.accent + '66', color: c.accent }}>
      {c.shortName}
    </span>
  );
}

export function PosBadge({ pos }: { pos: number }) {
  return <span className={'pos' + (pos <= 3 ? ` p${pos}` : '')}>{pos}</span>;
}

export function Section({ title, right, children, style }: { title: ReactNode; right?: ReactNode; children: ReactNode; style?: React.CSSProperties }) {
  return (
    <section className="panel" style={style}>
      <div className="panel-head">
        <div className="panel-title">{title}</div>
        {right}
      </div>
      <div className="panel-body">{children}</div>
    </section>
  );
}

export function fmtMoney(k: number) {
  if (k >= 1000) return `€ ${(k / 1000).toFixed(1)} mi`;
  return `€ ${k} mil`;
}

export function fmtTime(t: number | null | undefined) {
  if (t === null || t === undefined || !isFinite(t)) return '—';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return m > 0 ? `${m}:${s.toFixed(3).padStart(6, '0')}` : s.toFixed(3);
}
