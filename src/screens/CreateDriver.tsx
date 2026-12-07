import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store/careerStore';
import { COUNTRIES } from '../game/data/names';
import { CATEGORIES } from '../game/data/categories';
import type { Appearance, AttrKey, DriverAttributes, DrivingStyle, Personality } from '../game/types';
import { ATTR_LABELS } from '../game/types';
import { PERSONALITY_INFO, STYLE_BONUS, STYLE_INFO } from '../game/core';
import { Showcase3D } from '../ui/components/Showcase3D';
import { AttrBar, Flag } from '../ui/components/kit';
import { CycleGroup, PickRow, cycleIn, useCycle } from '../ui/components/pad';
import { randomName } from '../game/data/names';
import './create.css';

const SWATCHES = ['#ff3b1f', '#ffd000', '#00b2ff', '#31d07f', '#ffffff', '#111111', '#c06bff', '#ff7a00', '#1d3c8f', '#e60060', '#00c2a8', '#9aa0a8'];
const PATTERNS: Appearance['helmetPattern'][] = ['faixa', 'estrela', 'chamas', 'divisao', 'liso'];
const PATTERN_LABEL: Record<Appearance['helmetPattern'], string> = { faixa: 'Faixa', estrela: 'Estrela', chamas: 'Chamas', divisao: 'Diagonal', liso: 'Liso' };
const BONUS_POINTS = 8;

export default function CreateDriver() {
  const nav = useNavigate();
  const newCareer = useStore((s) => s.newCareer);
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [nat, setNat] = useState('BR');
  const [age, setAge] = useState(15);
  const [num, setNum] = useState(27);
  const [ap, setAp] = useState<Appearance>({ helmetPrimary: '#ffd000', helmetSecondary: '#00b2ff', helmetPattern: 'faixa', visor: '#111', suit: '#00b2ff', skin: '#c68642' });
  const [pers, setPers] = useState<Personality>('determinado');
  const [style, setStyle] = useState<DrivingStyle>('tecnico');
  const [bonus, setBonus] = useState<Partial<DriverAttributes>>({});
  const used = Object.values(bonus).reduce((a, b) => a + (b ?? 0), 0);
  const attrs = useMemo(() => {
    const base: DriverAttributes = { pace: 44, overtaking: 42, consistency: 42, wet: 40, defending: 41, qualifying: 42 };
    const sb = STYLE_BONUS[style];
    const out = { ...base };
    for (const k of Object.keys(out) as AttrKey[]) out[k] += (sb[k] ?? 0) + (bonus[k] ?? 0);
    return out;
  }, [style, bonus]);
  const colors = useMemo(() => ({ primary: '#e8e8e8', secondary: ap.suit, accent: '#111', helmet: ap.helmetPrimary, helmet2: ap.suit }), [ap]);
  const valid = first.trim().length >= 2 && last.trim().length >= 2;

  const adjust = (k: AttrKey, d: number) => {
    const cur = bonus[k] ?? 0;
    const next = cur + d;
    if (next < 0 || next > 4) return;
    if (d > 0 && used >= BONUS_POINTS) return;
    setBonus({ ...bonus, [k]: next });
  };

  const randomize = () => {
    const n = randomName(nat, Math.random);
    setFirst(n.first);
    setLast(n.last);
  };

  const create = () => {
    if (!valid) return;
    newCareer({ firstName: first.trim(), lastName: last.trim(), nationality: nat, age, number: num, appearance: ap, personality: pers, style, bonus });
    nav('/propostas');
  };

  return (
    <div className="create">
      <header className="cr-head">
        <button className="btn ghost sm" data-back onClick={() => nav('/')}>
          ← Voltar
        </button>
        <div>
          <div className="eyebrow">Nova carreira</div>
          <h1 className="display">Crie seu piloto</h1>
        </div>
        <p className="dim cr-sub">Você começa como um desconhecido no kart. O resto da história é com você.</p>
      </header>

      <div className="cr-grid">
        {/* identidade e visual */}
        <section className="cr-col panel">
          <div className="cr-title">Identidade</div>
          <div className="cf-grid2">
            <label className="field">
              <span>Nome</span>
              <input value={first} maxLength={18} onChange={(e) => setFirst(e.target.value)} placeholder="Ex.: Lucas" />
            </label>
            <label className="field">
              <span>Sobrenome</span>
              <input value={last} maxLength={20} onChange={(e) => setLast(e.target.value)} placeholder="Ex.: Moraes" />
            </label>
          </div>
          <label className="field">
            <span>Nacionalidade</span>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <Flag code={nat} size={20} />
              <select value={nat} onChange={(e) => setNat(e.target.value)} style={{ flex: 1 }}>
                {[...COUNTRIES].sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </label>
          <div className="cf-grid2">
            <PickRow label="Idade" value={`${age} anos`} onCycle={(d) => setAge(Math.max(14, Math.min(17, age + d)))} />
            <PickRow label="Número" value={`#${num}`} onCycle={(d) => setNum(((num - 2 + d + 98) % 98) + 2)} />
          </div>
          <button className="btn sm ghost cr-random" data-pad-x data-hint="Nome aleatório" onClick={randomize}>
            Nome aleatório
          </button>
          <div className="cr-title" style={{ marginTop: 4 }}>
            Capacete e macacão
          </div>
          <div className="ap-rows">
            <SwatchRow label="Capacete" value={ap.helmetPrimary} onChange={(c) => setAp({ ...ap, helmetPrimary: c })} />
            <SwatchRow label="Detalhe" value={ap.helmetSecondary} onChange={(c) => setAp({ ...ap, helmetSecondary: c })} />
            <SwatchRow label="Macacão" value={ap.suit} onChange={(c) => setAp({ ...ap, suit: c })} />
            <CycleGroup label="Desenho do capacete" onCycle={(d) => setAp({ ...ap, helmetPattern: cycleIn(PATTERNS, ap.helmetPattern, d) })}>
              <div className="seg-row">
                {PATTERNS.map((p) => (
                  <button key={p} tabIndex={-1} className={'seg-btn' + (ap.helmetPattern === p ? ' on' : '')} onClick={() => setAp({ ...ap, helmetPattern: p })}>
                    {PATTERN_LABEL[p]}
                  </button>
                ))}
              </div>
            </CycleGroup>
          </div>
        </section>

        {/* prévia 3D */}
        <section className="create-preview">
          <Showcase3D spec={CATEGORIES.kart.spec} colors={colors} number={num} />
          <div className="preview-name">
            <span className="num display">{num}</span>
            <div>
              <div className="display" style={{ fontSize: 28 }}>
                {first || 'Seu'} <span style={{ color: 'var(--accent)' }}>{last || 'Nome'}</span>
              </div>
              <div className="dim" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Flag code={nat} /> {COUNTRIES.find((c) => c.code === nat)?.name} · {age} anos
              </div>
            </div>
          </div>
        </section>

        {/* perfil e atributos */}
        <section className="cr-col panel">
          <CycleGroup label="Personalidade" onCycle={(d) => setPers(cycleIn(Object.keys(PERSONALITY_INFO) as Personality[], pers, d))}>
            <div className="chips">
              {(Object.keys(PERSONALITY_INFO) as Personality[]).map((p) => (
                <button key={p} tabIndex={-1} className={'seg-btn' + (pers === p ? ' on' : '')} onClick={() => setPers(p)}>
                  {PERSONALITY_INFO[p].label}
                </button>
              ))}
            </div>
            <div className="cr-desc">{PERSONALITY_INFO[pers].text}</div>
          </CycleGroup>
          <CycleGroup label="Estilo de pilotagem" onCycle={(d) => setStyle(cycleIn(Object.keys(STYLE_INFO) as DrivingStyle[], style, d))}>
            <div className="chips">
              {(Object.keys(STYLE_INFO) as DrivingStyle[]).map((p) => (
                <button key={p} tabIndex={-1} className={'seg-btn' + (style === p ? ' on' : '')} onClick={() => setStyle(p)}>
                  {STYLE_INFO[p].label}
                </button>
              ))}
            </div>
            <div className="cr-desc">{STYLE_INFO[style].text}</div>
          </CycleGroup>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div className="cr-title">Atributos</div>
            <span className="chip">{BONUS_POINTS - used} pontos livres</span>
          </div>
          <div className="cr-attrs">
            {(Object.keys(ATTR_LABELS) as AttrKey[]).map((k) => (
              <AttrRow key={k} onCycle={(d) => adjust(k, d)}>
                <AttrBar label={ATTR_LABELS[k]} value={attrs[k]} />
                <button className="mini" tabIndex={-1} onClick={() => adjust(k, -1)} disabled={!(bonus[k] ?? 0)}>
                  −
                </button>
                <button className="mini" tabIndex={-1} onClick={() => adjust(k, 1)} disabled={used >= BONUS_POINTS || (bonus[k] ?? 0) >= 4}>
                  +
                </button>
              </AttrRow>
            ))}
          </div>
          <div style={{ flex: 1 }} />
          <button className="btn primary lg cr-go" data-pad-y data-hint="Começar a jornada" disabled={!valid} onClick={create}>
            Começar a jornada
          </button>
          {!valid && (
            <span className="muted" style={{ fontSize: 12, textAlign: 'center' }}>
              Preencha nome e sobrenome para continuar.
            </span>
          )}
        </section>
      </div>
    </div>
  );
}

function SwatchRow({ label, value, onChange }: { label: string; value: string; onChange: (c: string) => void }) {
  const ref = useCycle((d) => onChange(cycleIn(SWATCHES, value, d)));
  return (
    <div className="sw-row cyc" ref={ref} tabIndex={0} data-cycle>
      <span className="dim">{label}</span>
      <div className="swatches" data-nav-skip>
        {SWATCHES.map((c) => (
          <button key={c} tabIndex={-1} className={'sw' + (c === value ? ' on' : '')} style={{ background: c }} onClick={() => onChange(c)} aria-label={c} />
        ))}
      </div>
    </div>
  );
}

// Atributo: esquerda tira um ponto, direita põe um ponto
function AttrRow({ onCycle, children }: { onCycle: (d: 1 | -1) => void; children: React.ReactNode }) {
  const ref = useCycle(onCycle);
  return (
    <div className="cr-attr cyc" ref={ref} tabIndex={0} data-cycle>
      {children}
    </div>
  );
}
