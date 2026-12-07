import { useMemo, useState } from 'react';
import { CycleGroup, PickRow, cycleIn } from '../ui/components/pad';
import './weekend.css';
import { useNavigate, Link } from 'react-router-dom';
import { useStore, getSetup, setupKey } from '../store/careerStore';
import { CATEGORIES } from '../game/data/categories';
import { TRACK_MAP } from '../game/data/tracks';
import { getTrackModel } from '../race3d/track/trackModel';
import { TrackMap } from '../ui/components/TrackMap';
import { currentWeekend, gridOrder, nextSession } from '../game/career';
import { fullName, sessionTypeLabel } from '../game/core';
import type { SessionResult, SessionType } from '../game/types';
import { WEATHER_LABELS } from '../game/types';
import { Flag, PosBadge, fmtTime } from '../ui/components/kit';
import { WEATHER_ICON, TRAIT_LABELS } from './Hub';
import type { Setup } from '../race3d/vehicle/vehicle';
import { raceLaps } from '../game/sim/sessionSim';

const PROGRAMS = [
  { id: 'acerto', label: 'Acerto do carro', text: 'Mais ritmo para o resto do fim de semana.' },
  { id: 'classificacao', label: 'Simulação de classificação', text: 'Treina voltas rápidas (classificação e velocidade).' },
  { id: 'corrida', label: 'Simulação de corrida', text: 'Treina consistência, ultrapassagem e defesa.' },
];

export default function Weekend() {
  const c = useStore((s) => s.career)!;
  const simulate = useStore((s) => s.simulate);
  const setProgram = useStore((s) => s.setProgram);
  const completeRound = useStore((s) => s.completeRound);
  const setPending = useStore((s) => s.setPending);
  const saveSetup = useStore((s) => s.saveSetup);
  const nav = useNavigate();
  const w = currentWeekend(c);
  const cat = c.season.category;
  const [setup, setSetup] = useState<Setup>(() => (w ? getSetup(cat, w.trackId) : getSetup(cat, '')));
  const next = w ? nextSession(w) : null;
  const [sel, setSel] = useState<SessionType | null>(null);
  if (!w) return <div className="page">Temporada encerrada.</div>;
  const track = TRACK_MAP[w.trackId];
  const tm = getTrackModel(track);
  const program = (w as typeof w & { program?: string }).program ?? 'acerto';
  const kart = cat === 'kart';
  const current: SessionType | 'fim' = sel ?? next ?? 'fim';
  const tabs: (SessionType | 'fim')[] = [...w.sessions, ...(next ? [] : ['fim' as const])];
  const pickSession = (d: 1 | -1) => setSel(cycleIn(tabs, current, d) as SessionType | null);

  const drive = (type: SessionType, mode: 'pilotar' | 'assistir') => {
    saveSetup(setupKey(cat, w.trackId), setup);
    setPending({ type, mode, setup });
    nav('/corrida');
  };
  const finish = () => {
    completeRound();
    const st = useStore.getState().career;
    nav(st?.phase === 'season-end' ? '/temporada' : '/painel');
  };

  const idx = current === 'fim' ? -1 : w.sessions.indexOf(current);
  const res = current !== 'fim' ? w.results[current] : undefined;
  const isNext = current === next;
  const weather = idx >= 0 ? w.weather[idx] : w.weather[w.weather.length - 1];

  return (
    <div className="wk">
      <header className="wk-head">
        <div className="wk-title">
          <div className="eyebrow">
            Etapa {w.round} de {c.season.rounds.length} · {CATEGORIES[cat].name}
          </div>
          <h1 className="display">{w.name}</h1>
          <div className="wk-meta">
            <Flag code={track.country} size={14} /> <span>{track.name}</span>
            <i />
            <span>{(tm.length / 1000).toFixed(2)} km</span>
            <i />
            <span>{track.temperature}°C</span>
          </div>
        </div>
        <TrackMap track={tm} size={120} color="#fff" />
      </header>

      <div className="wk-timeline">
        <button className="subtab-bump" data-subtab-prev tabIndex={-1} onClick={() => pickSession(-1)}>
          <span className="glyph g-LT only-pad">LT</span>
          <span className="kbd only-keys">Z</span>
        </button>
        {w.sessions.map((st, i) => {
          const r = w.results[st];
          const mine = r?.entries.find((e) => e.driverId === c.playerId);
          const state = r ? 'done' : st === next ? 'next' : 'locked';
          return (
            <button key={st} tabIndex={-1} className={`wk-sess ${state}` + (st === current ? ' sel' : '')} onClick={() => setSel(st)}>
              <span className="wk-sess-n">{String(i + 1).padStart(2, '0')}</span>
              <span className="wk-sess-name">{sessionTypeLabel(st, cat)}</span>
              <span className="wk-sess-st">
                {WEATHER_ICON[w.weather[i]]} {r ? (mine ? (mine.status === 'dnf' ? 'DNF' : `P${mine.position}`) : 'Concluída') : st === next ? 'Próxima' : 'Bloqueada'}
              </span>
            </button>
          );
        })}
        {!next && (
          <button tabIndex={-1} className={'wk-sess next' + (current === 'fim' ? ' sel' : '')} onClick={() => setSel(null)}>
            <span className="wk-sess-n">✓</span>
            <span className="wk-sess-name">Concluir</span>
            <span className="wk-sess-st">Fim de semana</span>
          </button>
        )}
        <button className="subtab-bump" data-subtab-next tabIndex={-1} onClick={() => pickSession(1)}>
          <span className="glyph g-RT only-pad">RT</span>
          <span className="kbd only-keys">C</span>
        </button>
      </div>

      <div className="wk-main">
        <section className="panel wk-stage" key={String(current)}>
          {current === 'fim' ? (
            <div className="wk-done">
              <div className="eyebrow">Etapa {w.round} encerrada</div>
              <div className="display wk-big">Fim de semana concluído</div>
              <p className="dim">Os pontos entram no campeonato e o paddock segue para a próxima etapa.</p>
              <button className="btn primary lg" data-pad-y data-hint="Concluir etapa" autoFocus onClick={finish}>
                Concluir etapa
              </button>
            </div>
          ) : (
            <>
              <div className="wk-stage-head">
                <div>
                  <div className="eyebrow">
                    {WEATHER_LABELS[weather]} · {current === 'practice' || current === 'qualifying' ? 'sessão cronometrada' : `${raceLaps(cat, w.trackId, current)} voltas`}
                  </div>
                  <div className="display wk-big">{sessionTypeLabel(current, cat)}</div>
                </div>
                {res && <ResultSummary res={res} />}
                {!res && !isNext && <span className="chip">Bloqueada</span>}
              </div>
              {isNext && (
                <div className="wk-actions">
                  <button className="btn primary lg" data-pad-y data-hint="Pilotar" autoFocus onClick={() => drive(current, 'pilotar')}>
                    <span className="glyph g-Y wk-gl">Y</span> Pilotar
                  </button>
                  <button className="btn lg" data-pad-x data-hint="Simular sessão" onClick={() => simulate(current)}>
                    <span className="glyph g-X wk-gl">X</span> Simular
                  </button>
                  <button className="btn lg" onClick={() => drive(current, 'assistir')} title="A IA pilota seu carro enquanto você assiste">
                    Assistir
                  </button>
                </div>
              )}
              <div className="wk-stage-body">
                {isNext && current === 'practice' && (
                  <CycleGroup label="Programa do treino" onCycle={(d) => setProgram(cycleIn(PROGRAMS.map((p) => p.id), program, d))}>
                    <div className="wk-programs">
                      {PROGRAMS.map((pg) => (
                        <button key={pg.id} tabIndex={-1} className={'pick' + (program === pg.id ? ' on' : '')} onClick={() => setProgram(pg.id)}>
                          <b>{pg.label}</b>
                          <span>{pg.text}</span>
                        </button>
                      ))}
                    </div>
                  </CycleGroup>
                )}
                {isNext && (current === 'race' || current === 'sprint' || current === 'heat') && <GridPreview type={current} />}
                {isNext && current === 'qualifying' && (
                  <p className="dim wk-note">Volta rápida define o grid. Pneus frescos e pista limpa: aproveite as primeiras voltas lançadas.</p>
                )}
                {res && <ResultTable res={res} />}
                {!res && !isNext && <p className="dim wk-note">Complete as sessões anteriores para liberar esta.</p>}
              </div>
            </>
          )}
        </section>

        <aside className="wk-side">
          <section className="panel wk-setup">
            <div className="panel-head">
              <div className="panel-title">Acerto do carro</div>
              <button className="btn sm ghost" tabIndex={-1} onClick={() => setSetup({ frontWing: 0.5, rearWing: 0.5, brakeBias: 0, stiffnessBalance: 0.5, gearing: 0, pressure: 0.5 })}>
                Padrão
              </button>
            </div>
            <div className="wk-setup-list">
              <SetupEditor setup={setup} onChange={setSetup} kart={kart} />
            </div>
          </section>
          <section className="panel wk-track">
            <div className="panel-head">
              <div className="panel-title">O circuito</div>
            </div>
            <div className="wk-track-body">
              <div className="wk-traits">
                {Object.entries(track.traits).map(([k, v]) => (
                  <div key={k} className="wk-trait">
                    <span>{TRAIT_LABELS[k]}</span>
                    <span className="wk-pips">
                      {[0, 1, 2, 3, 4].map((n) => (
                        <i key={n} className={n < v ? 'on' : ''} />
                      ))}
                    </span>
                  </div>
                ))}
              </div>
              <p className="wk-tip">
                <b>Engenheiro:</b>{' '}
                {kart
                  ? track.traits.tecnica >= 4
                    ? 'traçado travado, relação mais curta ajuda a sair forte das curvas lentas.'
                    : 'kartódromo rápido, relação mais longa e entradas de curva limpas.'
                  : track.traits.velocidade >= 4
                    ? 'pista rápida, menos asa ajuda nas retas; cuidado nas curvas de alta.'
                    : track.traits.tecnica >= 4
                      ? 'traçado técnico, mais asa e um carro estável fazem a diferença.'
                      : 'pista equilibrada, o acerto padrão é um bom ponto de partida.'}{' '}
                {w.weather.some((x) => x.startsWith('chuva')) ? 'Há previsão de chuva.' : ''}
              </p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function ResultSummary({ res }: { res: SessionResult }) {
  const c = useStore((s) => s.career)!;
  const mine = res.entries.find((e) => e.driverId === c.playerId);
  const top = res.entries.slice(0, 3);
  return (
    <div className="row" style={{ gap: 18 }}>
      <div className="row" style={{ gap: 6 }}>
        {top.map((e) => {
          const d = c.drivers[e.driverId];
          return (
            <span key={e.driverId} className="row" style={{ gap: 4, fontSize: 12.5 }}>
              <PosBadge pos={e.position} /> <span className={d?.isPlayer ? '' : 'dim'}>{d?.lastName}</span>
            </span>
          );
        })}
      </div>
      {mine && (
        <div style={{ textAlign: 'right' }}>
          <div className="eyebrow">Você</div>
          <div className="display" style={{ fontSize: 26, color: mine.status === 'dnf' ? 'var(--bad)' : mine.position <= 3 ? 'var(--gold)' : undefined }}>
            {mine.status === 'dnf' ? 'DNF' : `P${mine.position}`}
            {mine.points > 0 && <small className="good" style={{ fontSize: 14 }}> +{mine.points}</small>}
          </div>
        </div>
      )}
      <span className="chip">{res.driven ? 'Pilotado' : 'Simulado'}</span>
    </div>
  );
}

export function ResultTable({ res }: { res: SessionResult }) {
  const c = useStore((s) => s.career)!;
  const race = res.type !== 'practice' && res.type !== 'qualifying';
  const leader = res.entries[0];
  return (
    <div className="wk-result">
      <table className="table">
        <thead>
          <tr>
            <th>Pos</th>
            <th>Piloto</th>
            <th>Equipe</th>
            {race && <th className="num">Grid</th>}
            <th className="num">{race ? 'Tempo' : 'Melhor volta'}</th>
            {race && <th className="num">Melhor</th>}
            {race && <th className="num">Pts</th>}
          </tr>
        </thead>
        <tbody>
          {res.entries.map((e) => {
            const d = c.drivers[e.driverId];
            const t = c.teams[e.teamId];
            let time = '';
            if (race) {
              if (e.status === 'dnf') time = `DNF · ${e.dnfReason ?? ''}`;
              else if (e === leader) time = fmtTime(e.totalTime);
              else if (e.laps < (leader?.laps ?? 0)) time = `+${(leader?.laps ?? 0) - e.laps} volta(s)`;
              else time = `+${((e.totalTime ?? 0) - (leader?.totalTime ?? 0)).toFixed(3)}`;
            } else time = e === leader ? fmtTime(e.bestLap) : e.bestLap && leader?.bestLap ? `+${(e.bestLap - leader.bestLap).toFixed(3)}` : '—';
            return (
              <tr key={e.driverId} className={d?.isPlayer ? 'me' : ''}>
                <td>
                  <PosBadge pos={e.position} />
                </td>
                <td>
                  <Link to={`/piloto/${e.driverId}`} className="link row" style={{ gap: 6 }}>
                    {d && <Flag code={d.nationality} size={11} />} <b>{d ? fullName(d) : '?'}</b>
                  </Link>
                </td>
                <td>
                  <span className="row" style={{ gap: 6 }}>
                    <span className="team-bar" style={{ background: t?.primary }} />
                    <span className="dim">{t?.name}</span>
                  </span>
                </td>
                {race && <td className="num muted">{e.gridPosition ?? '—'}</td>}
                <td className="num mono">
                  {time}
                  {e.penalties > 0 && <small className="bad"> (+{e.penalties}s)</small>}
                </td>
                {race && <td className={'num mono' + (e.fastestLap ? ' purple' : ' muted')}>{fmtTime(e.bestLap)}</td>}
                {race && <td className="num" style={{ fontWeight: 700 }}>{e.points || ''}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      {res.events.length > 0 && (
        <div style={{ marginTop: 10, display: 'grid', gap: 4 }}>
          <div className="eyebrow">Momentos</div>
          {res.events
            .filter((e) => e.kind !== 'overtake' || e.driverIds?.includes(c.playerId))
            .slice(-12)
            .map((e, i) => (
              <div key={i} className="muted" style={{ fontSize: 12.5 }}>
                <b className="dim">V{e.lap}</b> · {e.text}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

function GridPreview({ type }: { type: SessionType }) {
  const c = useStore((s) => s.career)!;
  const w = currentWeekend(c)!;
  const order = useMemo(() => gridOrder(c, c.season, w, type), [c, w, type]);
  return (
    <div className="wk-grid">
      <div className="eyebrow">Grid de largada</div>
      <div className="wk-grid-list">
        {order.map((id, i) => {
          const d = c.drivers[id];
          const t = d?.teamId ? c.teams[d.teamId] : null;
          return (
            <div key={id} className={'wk-slot' + (d?.isPlayer ? ' me' : '')} style={{ marginTop: i % 2 ? 14 : 0 }}>
              <b className="mono" style={{ width: 20 }}>
                {i + 1}
              </b>
              <span className="team-bar" style={{ background: t?.primary }} />
              <span style={{ fontWeight: d?.isPlayer ? 700 : 500 }}>{d ? fullName(d) : id}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SetupEditor({ setup, onChange, kart }: { setup: Setup; onChange: (s: Setup) => void; kart: boolean }) {
  // cada ajuste vai de um extremo ao outro em passos: ◀ ▶ no controle, setas no teclado, clique nas setas no mouse
  const row = (label: string, key: keyof Setup, min: number, max: number, step: number, left: string, right: string) => {
    const v = setup[key];
    const k = (v - min) / (max - min);
    return (
      <PickRow
        key={key}
        label={label}
        note={k < 0.34 ? left : k > 0.66 ? right : 'Equilibrado'}
        value={
          <span className="su-bar">
            <span className="su-mid" />
            <span className="su-knob" style={{ left: `${k * 100}%` }} />
          </span>
        }
        onCycle={(d) => onChange({ ...setup, [key]: Math.round(Math.max(min, Math.min(max, v + d * step)) * 1000) / 1000 })}
      />
    );
  };
  return (
    <div className="su-list">
      {!kart && row('Asa dianteira', 'frontWing', 0, 1, 0.1, 'Menos carga', 'Mais carga')}
      {!kart && row('Asa traseira', 'rearWing', 0, 1, 0.1, 'Mais velocidade', 'Mais estabilidade')}
      {row('Balanço de freio', 'brakeBias', -0.08, 0.08, 0.02, 'Mais na traseira', 'Mais na dianteira')}
      {row('Suspensão', 'stiffnessBalance', 0, 1, 0.1, 'Mais giro', 'Mais estável')}
      {row('Marchas', 'gearing', -1, 1, 0.2, 'Curtas (aceleração)', 'Longas (velocidade)')}
      {row('Pressão dos pneus', 'pressure', 0, 1, 0.1, 'Baixa (aquece devagar)', 'Alta (aquece rápido)')}
    </div>
  );
}
