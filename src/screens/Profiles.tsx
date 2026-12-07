import { Link, useParams } from 'react-router-dom';
import { useMemo } from 'react';
import { useStore } from '../store/careerStore';
import { ATTR_LABELS, CAR_LABELS } from '../game/types';
import type { AttrKey, CareerState, Driver } from '../game/types';
import { CATEGORIES } from '../game/data/categories';
import { ageOf, carScore, countryName, fullName, overall, PERSONALITY_INFO, STYLE_INFO, sortStandings } from '../game/core';
import { AttrBar, CategoryTag, Flag, Helmet, PosBadge, Section, Stat, TeamBadge, fmtMoney } from '../ui/components/kit';
import { Showcase3D } from '../ui/components/Showcase3D';

export function DriverProfile() {
  const { id } = useParams();
  const c = useStore((s) => s.career)!;
  const d = c.drivers[id ?? ''];
  if (!d) return <div className="page muted">Piloto não encontrado (pode ter se aposentado).</div>;
  const team = d.teamId ? c.teams[d.teamId] : null;
  const rival = c.rivals.find((r) => r.driverId === d.id);
  const season = d.category !== 'retired' ? (d.category === c.season.category ? c.season : c.otherSeasons[d.category]) : undefined;
  const pos = season ? sortStandings(season.driverStandings).findIndex((s) => s.id === d.id) + 1 : 0;
  const st = d.stats;
  return (
    <div className="page fade-in">
      <div className="panel" style={{ padding: 24, display: 'flex', gap: 22, alignItems: 'center', background: team ? `linear-gradient(100deg, ${team.primary}33, transparent 60%)` : undefined }}>
        <Helmet driver={d} size={110} />
        <div style={{ flex: 1 }}>
          <div className="row" style={{ gap: 8 }}>
            {d.category !== 'retired' ? <CategoryTag cat={d.category} /> : <span className="chip">Aposentado</span>}
            {d.isPlayer && <span className="chip" style={{ borderColor: 'var(--accent)', color: '#fff' }}>Você</span>}
            {rival && rival.intensity > 20 && <span className="chip" style={{ borderColor: 'var(--bad)', color: 'var(--bad)' }}>Rival</span>}
          </div>
          <h1 className="display" style={{ fontSize: 50, margin: '6px 0' }}>
            <span className="muted" style={{ fontStyle: 'italic' }}>
              #{d.number}{' '}
            </span>
            {d.firstName} <span style={{ color: 'var(--accent)' }}>{d.lastName}</span>
          </h1>
          <div className="row dim" style={{ gap: 14, flexWrap: 'wrap' }}>
            <span className="row" style={{ gap: 6 }}>
              <Flag code={d.nationality} /> {countryName(d.nationality)}
            </span>
            <span>{ageOf(d, c.year)} anos</span>
            {team && (
              <Link className="link row" style={{ gap: 6 }} to={`/equipe/${team.id}`}>
                <TeamBadge team={team} size={20} /> {team.name}
              </Link>
            )}
            <span>
              {PERSONALITY_INFO[d.personality].label} · {STYLE_INFO[d.style].label}
            </span>
          </div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div className="eyebrow">Geral</div>
          <div className="display" style={{ fontSize: 64, color: 'var(--accent)' }}>
            {Math.round(overall(d.attrs))}
          </div>
          <div className="muted" style={{ fontSize: 12 }}>
            Reputação {Math.round(d.reputation)}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 12 }}>
        <Stat label="Títulos" value={st.titles} accent={st.titles ? 'var(--gold)' : undefined} />
        <Stat label="Vitórias" value={st.wins} />
        <Stat label="Pódios" value={st.podiums} />
        <Stat label="Poles" value={st.poles} />
        <Stat label="Voltas rápidas" value={st.fastestLaps} />
        <Stat label="Largadas" value={st.starts} sub={`${st.dnfs} abandonos · ${st.points} pts`} />
      </div>

      <div className="cols-2">
        <Section title="Atributos">
          <div style={{ display: 'grid', gap: 10 }}>
            {(Object.keys(ATTR_LABELS) as AttrKey[]).map((k) => (
              <AttrBar key={k} label={ATTR_LABELS[k]} value={d.attrs[k]} />
            ))}
          </div>
          {d.isPlayer && (
            <p className="muted" style={{ fontSize: 12.5, marginBottom: 0 }}>
              Seus atributos evoluem a cada etapa conforme os resultados, o programa de treinos e a experiência. Pilotar as sessões rende mais evolução do que simular.
            </p>
          )}
        </Section>
        <Section title="Histórico">
          {d.history.length === 0 && pos === 0 ? (
            <span className="muted">Primeira temporada.</span>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ano</th>
                  <th>Categoria</th>
                  <th>Equipe</th>
                  <th className="num">Pos</th>
                  <th className="num">V</th>
                  <th className="num">Pts</th>
                </tr>
              </thead>
              <tbody>
                {season && pos > 0 && (
                  <tr>
                    <td>{c.year}*</td>
                    <td>{CATEGORIES[season.category].shortName}</td>
                    <td className="dim">{team?.name}</td>
                    <td className="num">
                      <PosBadge pos={pos} />
                    </td>
                    <td className="num">{season.driverStandings.find((s) => s.id === d.id)?.wins ?? 0}</td>
                    <td className="num">{season.driverStandings.find((s) => s.id === d.id)?.points ?? 0}</td>
                  </tr>
                )}
                {[...d.history].reverse().map((h, i) => (
                  <tr key={i}>
                    <td>
                      {h.year} {h.champion && '🏆'}
                    </td>
                    <td>{CATEGORIES[h.category].shortName}</td>
                    <td className="dim">{h.teamName}</td>
                    <td className="num">
                      <PosBadge pos={h.position} />
                    </td>
                    <td className="num">{h.wins}</td>
                    <td className="num">{h.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>
      </div>
      {d.isPlayer && <PlayerExtras c={c} />}
      {rival && !d.isPlayer && (
        <Section title="Rivalidade com você">
          <div className="row" style={{ gap: 30 }}>
            <div>
              <div className="eyebrow">Intensidade</div>
              <div className="display" style={{ fontSize: 34 }}>
                {rival.intensity}
              </div>
            </div>
            <div>
              <div className="eyebrow">Disputas diretas</div>
              <div className="display" style={{ fontSize: 34 }}>
                {rival.battles}
              </div>
            </div>
            <div>
              <div className="eyebrow">Incidentes</div>
              <div className="display" style={{ fontSize: 34 }}>
                {rival.incidents}
              </div>
            </div>
            <div>
              <div className="eyebrow">Confronto (você × ele)</div>
              <div className="display" style={{ fontSize: 34 }}>
                {rival.headToHead[0]} – {rival.headToHead[1]}
              </div>
            </div>
          </div>
        </Section>
      )}
    </div>
  );
}

function PlayerExtras({ c }: { c: CareerState }) {
  const teams = useMemo(() => {
    const set = new Map<string, string>();
    for (const h of useStore.getState().career!.drivers[c.playerId].history) set.set(h.teamName, CATEGORIES[h.category].shortName);
    return [...set.entries()];
  }, [c]);
  return (
    <div className="cols-2">
      <Section title="Contrato">
        {c.contract ? (
          <div style={{ display: 'grid', gap: 6 }}>
            <div>
              <b>{c.teams[c.contract.teamId]?.name}</b> · {CATEGORIES[c.contract.category].shortName}
            </div>
            <div className="dim">
              {fmtMoney(c.contract.salary)} por ano · {c.contract.startYear}–{c.contract.endYear}
            </div>
            <div className="dim">Objetivo: {c.contract.objective.label}</div>
          </div>
        ) : (
          <span className="muted">Sem contrato.</span>
        )}
      </Section>
      <Section title="Equipes da carreira">
        {teams.length ? (
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {teams.map(([t, cat]) => (
              <span key={t} className="chip">
                {cat} · {t}
              </span>
            ))}
          </div>
        ) : (
          <span className="muted">A primeira equipe ficará registrada ao fim da temporada.</span>
        )}
      </Section>
    </div>
  );
}

export function TeamProfile() {
  const { id } = useParams();
  const c = useStore((s) => s.career)!;
  const t = c.teams[id ?? ''];
  const colors = useMemo(() => (t ? { primary: t.primary, secondary: t.secondary, accent: t.accent, helmet: '#ffd000', helmet2: t.primary } : null), [t]);
  if (!t || !colors) return <div className="page muted">Equipe não encontrada.</div>;
  const season = t.category === c.season.category ? c.season : c.otherSeasons[t.category];
  const tpos = season ? sortStandings(season.teamStandings).findIndex((s) => s.id === t.id) + 1 : 0;
  const drivers: Driver[] = t.driverIds.map((x) => c.drivers[x]).filter(Boolean);
  const titles = c.pastChampions.filter((p) => p.teamId === t.id).length;
  return (
    <div className="page fade-in">
      <div className="panel" style={{ overflow: 'hidden', display: 'grid', gridTemplateColumns: '1fr 1.1fr', minHeight: 300 }}>
        <div style={{ padding: 26, display: 'grid', alignContent: 'center', gap: 10, background: `linear-gradient(110deg, ${t.primary}44, transparent 70%)` }}>
          <div className="row">
            <CategoryTag cat={t.category} />
            <Flag code={t.nationality} />
          </div>
          <h1 className="display" style={{ fontSize: 50, margin: 0 }}>
            {t.name}
          </h1>
          <div className="dim">
            Fundada em {t.founded} · Reputação {t.reputation} · Orçamento {t.budget}
          </div>
          <div className="row" style={{ gap: 24, marginTop: 8 }}>
            <div>
              <div className="eyebrow">Campeonato</div>
              <div className="display" style={{ fontSize: 34 }}>
                {tpos ? `${tpos}º` : '—'}
              </div>
            </div>
            <div>
              <div className="eyebrow">Nota do carro</div>
              <div className="display" style={{ fontSize: 34 }}>
                {Math.round(carScore(t.car))}
              </div>
            </div>
            <div>
              <div className="eyebrow">Títulos (no jogo)</div>
              <div className="display" style={{ fontSize: 34 }}>
                {titles}
              </div>
            </div>
          </div>
        </div>
        <div style={{ background: '#070a0f' }}>
          <Showcase3D spec={CATEGORIES[t.category].spec} colors={colors} number={drivers[0]?.number ?? 1} />
        </div>
      </div>
      <div className="cols-2">
        <Section title="Carro">
          <div style={{ display: 'grid', gap: 9 }}>
            {(Object.keys(t.car) as (keyof typeof t.car)[]).map((k) => (
              <AttrBar key={k} label={CAR_LABELS[k]} value={t.car[k]} />
            ))}
          </div>
          <p className="muted" style={{ fontSize: 12.5, marginBottom: 0 }}>
            As equipes desenvolvem o carro entre as temporadas de acordo com orçamento e resultados.
          </p>
        </Section>
        <Section title="Pilotos">
          <div style={{ display: 'grid', gap: 12 }}>
            {drivers.map((d) => {
              const sp = season ? sortStandings(season.driverStandings).findIndex((s) => s.id === d.id) + 1 : 0;
              return (
                <Link key={d.id} to={`/piloto/${d.id}`} className="link row panel" style={{ padding: 12, gap: 12 }}>
                  <Helmet driver={d} size={44} />
                  <div style={{ flex: 1 }}>
                    <b>{fullName(d)}</b>
                    <div className="muted row" style={{ fontSize: 12, gap: 6 }}>
                      <Flag code={d.nationality} size={11} /> {ageOf(d, c.year)} anos · geral {Math.round(overall(d.attrs))}
                    </div>
                  </div>
                  {sp > 0 && <PosBadge pos={sp} />}
                </Link>
              );
            })}
          </div>
        </Section>
      </div>
    </div>
  );
}
