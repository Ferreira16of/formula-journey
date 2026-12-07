import { ControlsGuide } from '../ui/components/ControlsGuide';
import { PickRow, SubTabs, Toggle, cycleIn } from '../ui/components/pad';
import { PadHints } from '../ui/GamepadNav';
import './options.css';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useStore } from '../store/careerStore';
import { CATEGORIES } from '../game/data/categories';
import { CATEGORY_ORDER } from '../game/types';
import type { CareerState, CategoryId, Settings } from '../game/types';
import { fullName, sortStandings } from '../game/core';
import { canStay } from '../game/career';
import type { SeasonSummary } from '../game/career';
import { CategoryTag, Flag, PosBadge, Section, Stat } from '../ui/components/kit';
import { OfferCard } from './Offers';
import { MiniStandings } from './Hub';

export function News() {
  const c = useStore((s) => s.career)!;
  const [filter, setFilter] = useState<'todas' | CategoryId>('todas');
  const list = c.news.filter((n) => filter === 'todas' || n.category === filter);
  return (
    <div className="page fade-in" style={{ maxWidth: 900 }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Paddock</div>
          <h1 className="display">Notícias</h1>
        </div>
        <div className="row">
          <button className={'btn sm' + (filter === 'todas' ? ' primary' : '')} onClick={() => setFilter('todas')}>
            Todas
          </button>
          {CATEGORY_ORDER.map((k) => (
            <button key={k} className={'btn sm' + (filter === k ? ' primary' : '')} onClick={() => setFilter(k)}>
              {CATEGORIES[k].shortName}
            </button>
          ))}
        </div>
      </div>
      <div style={{ display: 'grid', gap: 10 }}>
        {list.map((n) => (
          <div key={n.id} className="panel" style={{ padding: 16, display: 'grid', gridTemplateColumns: '5px 1fr', gap: 14 }}>
            <span style={{ borderRadius: 3, background: n.tone === 'positivo' ? 'var(--good)' : n.tone === 'negativo' ? 'var(--bad)' : n.tone === 'mercado' ? 'var(--info)' : 'var(--line-2)' }} />
            <div>
              <div className="row" style={{ gap: 8 }}>
                <CategoryTag cat={n.category} />
                <span className="muted" style={{ fontSize: 12 }}>
                  {n.year} · etapa {n.round}
                </span>
              </div>
              <div style={{ fontWeight: 700, fontSize: 16, marginTop: 6 }}>{n.title}</div>
              <div className="dim" style={{ fontSize: 13.5 }}>
                {n.body}
              </div>
            </div>
          </div>
        ))}
        {list.length === 0 && <div className="muted">Nada por aqui ainda.</div>}
      </div>
    </div>
  );
}

export function SeasonEnd() {
  const c = useStore((s) => s.career)!;
  const accept = useStore((s) => s.startNextSeason);
  const nav = useNavigate();
  const sum = (c as CareerState & { lastSummary?: SeasonSummary }).lastSummary;
  const p = c.drivers[c.playerId];
  const list = sortStandings(c.season.driverStandings);
  const champ = c.drivers[list[0]?.id];
  const stay = canStay(c);
  const go = (id: string | 'stay') => {
    accept(id);
    nav('/painel');
  };
  return (
    <div className="page fade-in">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel" style={{ padding: 28, background: sum?.champion ? 'linear-gradient(110deg, rgba(255,197,61,.25), transparent 60%)' : 'linear-gradient(110deg, rgba(255,59,31,.15), transparent 60%)' }}>
        <div className="eyebrow">
          Fim da temporada {c.year} · {CATEGORIES[c.season.category].name}
        </div>
        <h1 className="display" style={{ fontSize: 56, margin: '8px 0' }}>
          {sum?.champion ? `${p.lastName}, campeão!` : `${sum?.position ?? '—'}º no campeonato`}
        </h1>
        <div className="dim">
          {sum?.points ?? 0} pontos · Campeão: {champ ? fullName(champ) : '—'} · Objetivo: {sum?.objectiveMet ? <b className="good">cumprido</b> : <b className="bad">não cumprido</b>} ({sum?.objectiveText})
        </div>
        {sum?.fired && <div className="bad" style={{ marginTop: 10, fontWeight: 700 }}>A equipe rescindiu seu contrato. Escolha um novo caminho.</div>}
      </motion.div>
      <div className="cols-main">
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="page-head">
            <div>
              <div className="eyebrow">Mercado para {c.year + 1}</div>
              <h2 className="display" style={{ fontSize: 30, margin: '4px 0 0' }}>
                Propostas
              </h2>
            </div>
            {stay && (
              <button className="btn primary" onClick={() => go('stay')}>
                Continuar na {c.teams[p.teamId!]?.name} ({c.contract?.endYear})
              </button>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 16 }}>
            {c.offers.map((o) => (
              <OfferCard key={o.id} c={c} offer={o} onAccept={() => go(o.id)} highlight={o.id.startsWith('renew')} />
            ))}
          </div>
          {c.offers.length === 0 && !stay && <div className="muted">Nenhuma proposta. Isso não deveria acontecer.</div>}
        </div>
        <Section title="Classificação final">
          <MiniStandings c={c} season={c.season} limit={12} />
        </Section>
      </div>
    </div>
  );
}

export function Legacy() {
  const c = useStore((s) => s.career)!;
  const p = c.drivers[c.playerId];
  const records = useMemo(() => {
    const all = Object.values(c.drivers);
    const top = (k: keyof typeof p.stats) => [...all].sort((a, b) => b.stats[k] - a.stats[k]).slice(0, 5);
    return { wins: top('wins'), titles: top('titles'), poles: top('poles') };
  }, [c, p]);
  const champs = [...c.pastChampions].reverse();
  const myTitles = c.pastChampions.filter((x) => x.driverId === p.id);
  return (
    <div className="page fade-in">
      <div className="page-head">
        <div>
          <div className="eyebrow">Sua história</div>
          <h1 className="display">Carreira e legado</h1>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
        <Stat label="Temporadas" value={p.stats.seasons} />
        <Stat label="Títulos" value={p.stats.titles} accent={p.stats.titles ? 'var(--gold)' : undefined} sub={myTitles.map((t) => `${CATEGORIES[t.category].shortName} ${t.year}`).join(' · ') || 'nenhum ainda'} />
        <Stat label="Vitórias" value={p.stats.wins} />
        <Stat label="Pódios" value={p.stats.podiums} />
        <Stat label="Pontos" value={p.stats.points} />
      </div>
      <div className="panel" style={{ padding: 20 }}>
        <div className="eyebrow">A jornada</div>
        <div className="row" style={{ marginTop: 12, gap: 0 }}>
          {CATEGORY_ORDER.map((k, i) => {
            const reached = p.history.some((h) => h.category === k) || c.season.category === k;
            const won = myTitles.some((t) => t.category === k);
            return (
              <div key={k} style={{ flex: 1, display: 'grid', justifyItems: 'center', gap: 6, position: 'relative' }}>
                {i > 0 && <span style={{ position: 'absolute', left: '-50%', right: '50%', top: 22, height: 3, background: reached ? 'var(--accent)' : 'var(--line)' }} />}
                <span style={{ zIndex: 1, width: 46, height: 46, borderRadius: '50%', display: 'grid', placeItems: 'center', background: reached ? 'var(--accent)' : 'var(--panel-3)', fontFamily: 'var(--font-display)', fontWeight: 800 }}>
                  {won ? '🏆' : CATEGORIES[k].shortName}
                </span>
                <span className={reached ? '' : 'muted'} style={{ fontSize: 12 }}>
                  {CATEGORIES[k].name}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="cols-3">
        <RecordList title="Mais vitórias (pilotos do jogo)" list={records.wins} k="wins" />
        <RecordList title="Mais títulos" list={records.titles} k="titles" />
        <RecordList title="Mais poles" list={records.poles} k="poles" />
      </div>
      <Section title="Galeria de campeões">
        {champs.length === 0 ? (
          <span className="muted">Os campeões aparecem ao fim de cada temporada.</span>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Ano</th>
                <th>Categoria</th>
                <th>Campeão</th>
                <th>Equipe</th>
              </tr>
            </thead>
            <tbody>
              {champs.map((x, i) => {
                const d = c.drivers[x.driverId];
                return (
                  <tr key={i} className={x.driverId === p.id ? 'me' : ''}>
                    <td>{x.year}</td>
                    <td>
                      <CategoryTag cat={x.category} />
                    </td>
                    <td>{d ? <Link className="link" to={`/piloto/${d.id}`}>{fullName(d)}</Link> : <span className="muted">aposentado</span>}</td>
                    <td className="dim">{c.teams[x.teamId]?.name ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Section>
    </div>
  );
}

function RecordList({ title, list, k }: { title: string; list: CareerState['drivers'][string][]; k: 'wins' | 'titles' | 'poles' }) {
  return (
    <Section title={title}>
      <div style={{ display: 'grid', gap: 8 }}>
        {list.map((d, i) => (
          <div key={d.id} className="row" style={{ justifyContent: 'space-between', fontWeight: d.isPlayer ? 700 : 500 }}>
            <span className="row" style={{ gap: 8 }}>
              <PosBadge pos={i + 1} /> <Flag code={d.nationality} size={11} />
              <Link to={`/piloto/${d.id}`} className="link">
                {fullName(d)}
              </Link>
            </span>
            <b>{d.stats[k]}</b>
          </div>
        ))}
      </div>
    </Section>
  );
}

export function Options({ inCareer }: { inCareer?: boolean }) {
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const nav = useNavigate();
  const [tab, setTab] = useState<'jogo' | 'ajudas' | 'video' | 'som' | 'calibracao' | 'controles' | 'sobre'>('jogo');
  // ao trocar de aba, o foco vai para o primeiro ajuste (quando o jogador usa controle/teclado)
  useEffect(() => {
    if (document.body.dataset.input === 'mouse' || !document.body.dataset.input) return;
    document.querySelector<HTMLElement>('.opt-body .pk-row')?.focus();
  }, [tab]);
  const pick = <K extends keyof Settings>(key: K, label: string, opts: [Settings[K], string][], note?: string) => (
    <PickRow
      label={label}
      note={note}
      value={opts.find(([v]) => v === settings[key])?.[1] ?? String(settings[key])}
      onCycle={(d) => update({ [key]: cycleIn(opts.map(([v]) => v), settings[key], d) } as Partial<Settings>)}
    />
  );
  const onOff = (key: keyof Settings, label: string, note: string) => (
    <PickRow label={label} note={note} value={Toggle(!!settings[key])} onCycle={() => update({ [key]: !settings[key] } as Partial<Settings>)} />
  );
  const vol = (key: 'masterVolume' | 'engineVolume' | 'effectsVolume' | 'ambienceVolume' | 'uiVolume', label: string, note?: string) => {
    const v = Math.round(settings[key] * 10);
    return (
      <PickRow
        label={label}
        note={note}
        disabled={!settings.soundOn}
        value={
          <>
            <span className="pk-bar">
              <span style={{ width: `${v * 10}%` }} />
            </span>
            <span style={{ minWidth: 28, textAlign: 'right' }}>{v * 10}</span>
          </>
        }
        onCycle={(d) => update({ [key]: Math.max(0, Math.min(10, v + d)) / 10 } as Partial<Settings>)}
      />
    );
  };
  const diffs = [50, 60, 70, 75, 80, 85, 90, 95, 100, 105, 110];
  const diffName = (n: number) => (n < 65 ? 'Iniciante' : n < 80 ? 'Amador' : n < 92 ? 'Experiente' : n < 103 ? 'Profissional' : 'Lenda');
  return (
    <div className={'opt' + (inCareer ? ' in-career' : '')}>
      <header className="opt-head">
        <div>
          <div className="eyebrow">Configurações</div>
          <h1 className="display">Opções</h1>
        </div>
        {!inCareer && (
          <button className="btn" data-back onClick={() => nav('/')}>
            ← Menu
          </button>
        )}
      </header>
      <SubTabs
        tabs={[
          ['jogo', 'Jogo'],
          ['ajudas', 'Assistências'],
          ['video', 'Vídeo'],
          ['som', 'Som'],
          ['calibracao', 'Calibração'],
          ['controles', 'Controles'],
          ['sobre', 'Sobre'],
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="opt-body" key={tab}>
        {tab === 'jogo' && (
          <div className="opt-list">
            <PickRow
              autoFocus
              label="Dificuldade da IA"
              note="Ritmo e agressividade dos adversários"
              value={`${settings.difficulty} · ${diffName(settings.difficulty)}`}
              onCycle={(d) => {
                const i = diffs.findIndex((x) => x >= settings.difficulty);
                update({ difficulty: diffs[Math.max(0, Math.min(diffs.length - 1, (i < 0 ? diffs.length - 1 : i) + d))] });
              }}
            />
            {pick('raceLength', 'Duração das sessões', [
              ['curta', 'Curta (~22%)'],
              ['media', 'Média (50%)'],
              ['completa', 'Completa'],
            ], 'Vale para as sessões que você pilota')}
            {pick('camera', 'Câmera padrão', [
              ['perseguicao', 'Perseguição'],
              ['perseguicao-longe', 'Perseguição longa'],
              ['capo', 'Capô'],
              ['cockpit', 'Cockpit'],
              ['tv', 'TV'],
            ])}
            {pick('units', 'Unidade de velocidade', [
              ['kmh', 'km/h'],
              ['mph', 'mph'],
            ])}
          </div>
        )}
        {tab === 'ajudas' && (
          <div className="opt-list">
            {onOff('abs', 'ABS', 'Evita travar as rodas na frenagem')}
            {onOff('tractionControl', 'Controle de tração', 'Evita patinar na saída das curvas')}
            {onOff('steeringAssist', 'Direção assistida', 'Limita o esterço ao ponto de aderência e segura a traseira')}
            {onOff('brakeAssist', 'Freio assistido', 'Ajuda a frear no ponto certo antes das curvas')}
            <PickRow label="Câmbio" note="Manual: LB/RB (Q/E) trocam as marchas" value={settings.autoGearbox ? 'Automático' : 'Manual'} onCycle={() => update({ autoGearbox: !settings.autoGearbox })} />
            {pick('racingLine', 'Linha ideal', [
              ['desligada', 'Desligada'],
              ['curvas', 'Só nas curvas'],
              ['completa', 'Completa'],
            ], 'Verde acelera, amarelo alivia, vermelho freia')}
          </div>
        )}
        {tab === 'video' && (
          <div className="opt-list">
            {pick('graphics', 'Qualidade gráfica', [
              ['baixo', 'Baixo'],
              ['medio', 'Médio'],
              ['alto', 'Alto'],
              ['ultra', 'Ultra'],
            ], 'Baixo desliga sombras e pós-processamento. A resolução também se ajusta sozinha se o FPS cair.')}
          </div>
        )}
        {tab === 'som' && (
          <div className="opt-list">
            <PickRow label="Som do jogo" note="Desliga todos os sons de uma vez" value={settings.soundOn ? 'Ligado' : 'Mudo'} onCycle={() => update({ soundOn: !settings.soundOn })} />
            {vol('masterVolume', 'Volume geral')}
            {vol('engineVolume', 'Motores', 'Seu carro e os adversários')}
            {vol('effectsVolume', 'Efeitos', 'Pneus, batidas, zebras, trocas de marcha e bipes')}
            {vol('ambienceVolume', 'Ambiente', 'Vento, chuva e torcida')}
            {vol('uiVolume', 'Sons dos menus')}
          </div>
        )}
        {tab === 'calibracao' && (
          <div className="opt-list">
            <PickRow
              label="Zona morta da direção"
              note="Folga no centro do analógico antes de virar"
              value={`${Math.round(settings.padDeadzone * 100)}%`}
              onCycle={(d) => update({ padDeadzone: Math.max(0, Math.min(0.25, Math.round((settings.padDeadzone + d * 0.01) * 100) / 100)) })}
            />
            <PickRow
              label="Linearidade da direção"
              note="Maior: mais suave e preciso perto do centro"
              value={settings.padLinearity <= 1.05 ? 'Linear' : `${settings.padLinearity.toFixed(1)}×`}
              onCycle={(d) => update({ padLinearity: Math.max(1, Math.min(2.5, Math.round((settings.padLinearity + d * 0.1) * 10) / 10)) })}
            />
            <PickRow
              label="Saturação da direção"
              note="Menor: chega ao esterço total antes do fim do curso"
              value={`${Math.round(settings.padSaturation * 100)}%`}
              onCycle={(d) => update({ padSaturation: Math.max(0.6, Math.min(1, Math.round((settings.padSaturation + d * 0.05) * 100) / 100)) })}
            />
            <PickRow
              label="Zona morta dos gatilhos"
              note="Ignora toques leves no acelerador e no freio"
              value={`${Math.round(settings.triggerDeadzone * 100)}%`}
              onCycle={(d) => update({ triggerDeadzone: Math.max(0, Math.min(0.2, Math.round((settings.triggerDeadzone + d * 0.01) * 100) / 100)) })}
            />
            <PickRow label="Vibração" note="Zebras, batidas e travamento de rodas" value={Toggle(settings.vibration)} onCycle={() => update({ vibration: !settings.vibration })} />
            <CalibPreview settings={settings} />
          </div>
        )}
        {tab === 'controles' && (
          <div className="opt-guide">
            <ControlsGuide />
          </div>
        )}
        {tab === 'sobre' && (
          <div className="opt-about">
            <p>
              Formula Journey é um jogo de fã independente e sem fins comerciais. Não tem nenhuma ligação com a FIA, a Formula 1, a F1.com, a Formula One Management (FOM), as equipes ou os pilotos, nem é endossado por eles.
            </p>
            <p>Nomes de equipes e pilotos da F1 2026 são usados apenas como referência; nomes e marcas pertencem aos seus respectivos donos. As categorias de base usam equipes e pilotos fictícios.</p>
          </div>
        )}
      </div>
      <PadHints
        items={[
          { pad: 'LT', key: 'Z', label: 'Aba anterior' },
          { pad: 'RT', key: 'C', label: 'Próxima aba' },
          { pad: 'A', key: '◀ ▶', label: 'Alterar' },
          { pad: 'B', key: 'Esc', label: 'Voltar' },
        ]}
      />
    </div>
  );
}

// curva da direção: mostra como o analógico vira o volante com a calibração atual
function CalibPreview({ settings }: { settings: Settings }) {
  const pts: string[] = [];
  for (let k = 0; k <= 40; k++) {
    const x = k / 40;
    const dz = settings.padDeadzone;
    const sat = Math.max(0.5, settings.padSaturation);
    const sx = x < dz ? 0 : Math.min(1, (x - dz) / Math.max(0.05, sat - dz));
    const y = Math.pow(sx, settings.padLinearity);
    pts.push(`${(x * 200).toFixed(1)},${(100 - y * 100).toFixed(1)}`);
  }
  return (
    <div className="calib">
      <svg viewBox="-2 -2 204 104" width="240" height="122">
        <rect x="0" y="0" width="200" height="100" fill="none" stroke="rgba(255,255,255,.12)" />
        <line x1="0" y1="100" x2="200" y2="0" stroke="rgba(255,255,255,.12)" strokeDasharray="4 4" />
        <polyline points={pts.join(' ')} fill="none" stroke="var(--accent)" strokeWidth="3" />
      </svg>
      <div className="muted">
        Analógico (horizontal) × esterço (vertical). A linha tracejada é a resposta linear.
      </div>
    </div>
  );
}

export function categoriesList() {
  return CATEGORY_ORDER;
}

export function StandingsSnippet({ c }: { c: CareerState }) {
  const s = sortStandings(c.season.driverStandings);
  return <>{s.length}</>;
}

export { Flag };
