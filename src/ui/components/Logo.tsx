import './logo.css';

// Marca: um "F" inclinado como uma reta de largada. Haste branca separada das
// duas barras vermelhas por um corte fino, e a barra de baixo mais curta,
// como linhas de velocidade.
export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg className={'logo-svg ' + (className ?? '')} width={size * 1.7} height={size} viewBox="0 0 102 60" aria-hidden>
      <polygon points="15,4 30,4 16,56 1,56" fill="#fff" />
      <polygon points="34,4 101,4 97,17 30.5,17" fill="var(--accent, #e8112d)" />
      <polygon points="28.5,24 79,24 75,37 25,37" fill="var(--accent, #e8112d)" />
    </svg>
  );
}

export function Logo({ size = 'lg', sub }: { size?: 'lg' | 'sm'; sub?: React.ReactNode }) {
  return (
    <div className={'logo2 ' + size}>
      <LogoMark size={size === 'lg' ? 54 : 26} />
      <div className="logo2-words">
        <span className="logo2-top">FORMULA</span>
        <span className="logo2-bottom">
          <i />
          JOURNEY
        </span>
        {sub && <span className="logo2-sub">{sub}</span>}
      </div>
    </div>
  );
}
