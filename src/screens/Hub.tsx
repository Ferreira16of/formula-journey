import { useNavigate, Link } from 'react-router-dom';
import { useStore } from '../store/careerStore';
import { CATEGORIES } from '../game/data/categories';
import { TRACK_MAP } from '../game/data/tracks';
import { getTrackModel } from '../race3d/track/trackModel';
import { TrackMap } from '../ui/components/TrackMap';
import { carScore, fullName, overall, sortStandings, sessionTypeLabel } from '../game/core';
import { objectiveStatus } from '../game/career';
import type { CareerState, Season, Weather } from '../game/types';
import { CAR_LABELS, WEATHER_LABELS } from '../game/types';
import { AttrBar, CategoryTag, Flag, Helmet, PosBadge, TeamBadge } from '../ui/components/kit';
import './hub.css';
import { CATEGORY_ORDER } from '../game/types';

export const TRAIT_LABELS: Record<string, string> = { velocidade: 'Velocidade', tecnica: 'Técnica', ultrapassagem: 'Ultrapassagem', desgaste: 'Desgaste de pneus' };

export const WEATHER_ICON: Record<Weather, string> = { sol: '☀', nublado: '☁', 'chuva-leve': '🌦', 'chuva-forte': '🌧' };

export default function Hub() {
  const c = useStore((s) => s.career)!;
  const nav = useNavigate();
  const p = c.drivers[c.playerId];
  const team = p.teamId ? c.teams[p.teamId] : null;
  const s = c.season;
  const w = s.rounds[s.currentRound];
  const standings = sortStandings(s.driverStandings);
  const myPos = standings.findIndex((x) => x.id === p.id) + 1;
  const mine = standings.find((x) => x.id === p.id);
  const obj = objectiveStatus(c);
  const rival = c.rivals[0];
  const rivalD = rival ? c.drivers[rival.driverId] : null;
  const track = w ? TRACK_MAP[w.trackId] : null;
  const started = s.currentRound > 0;
  return (
    <div className="fit hub">
      {/* próxima etapa + números da temporada */}
      {w && track && (
        <div className="panel hub-hero">
          <div className="hub-event">
            <div className="row" style={{ gap: 8 }}>
              <span className="eyebrow">
                Etapa {w.round} de {s.rounds.length}
              </span>
              <CategoryTag cat={s.category} />
            </div>
            <div className="hub-title display">{w.name}</div>
            <div className="row dim" style={{ fontSize: 13 }}>
              <Flag code={track.country} size={14} /> {track.name} · {(getTrackModel(track).length / 1000).toFixed(2)} km
            </div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {w.sessions.map((st, i) => (
                <span key={st} className="chip" title={WEATHER_LABELS[w.weather[i]]}>
                  {WEATHER_ICON[w.weather[i]]} {sessionTypeLabel(st, s.category)}
                </span>
              ))}
            </div>
            <button className="btn primary hub-go" data-autofocus onClick={() => nav('/fim-de-semana')}>
              Ir para o fim de semana
            </button>
          </div>
          <div className="hub-stats">
            <HubStat label="Campeonato" value={started && myPos ? `${myPos}º` : '—'} sub={`${mine?.points ?? 0} pts`} accent />
            <HubStat label="Vitórias" value={mine?.wins ?? 0} />
            <HubStat label="Pódios" value={mine?.podiums ?? 0} />
            <HubStat label="Reputação" value={Math.round(p.reputation)} />
            <HubStat label="Geral" value={Math.round(overall(p.attrs))} />
          </div>
          <div className="hub-map">
            <TrackMap track={getTrackModel(track)} size={170} color="#fff" showSectors />
          </div>
        </div>
      )}

      <div className="hub-cols">
        <section className="panel hub-panel">
          <div className="panel-head">
            <div className="panel-title">Classificação</div>
            <Link className="btn sm ghost" to="/classificacao" tabIndex={-1}>
              Completa
            </Link>
          </div>
          <div className="scroll-y hub-body">
            <MiniStandings c={c} season={s} limit={12} />
          </div>
        </section>

        <section className="panel hub-panel">
          <div className="panel-head">
            <div className="panel-title">Notícias</div>
            <Link className="btn sm ghost" to="/noticias" tabIndex={-1}>
              Todas
            </Link>
          </div>
          <div className="scroll-y hub-body" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
            {c.news.slice(0, 8).map((n) => (
              <div key={n.id} style={{ display: 'grid', gridTemplateColumns: '4px 1fr', gap: 12 }}>
                <span style={{ borderRadius: 2, background: n.tone === 'positivo' ? 'var(--good)' : n.tone === 'negativo' ? 'var(--bad)' : n.tone === 'mercado' ? 'var(--info)' : 'var(--line-2)' }} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>{n.title}</div>
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    {n.body}
                  </div>
                </div>
              </div>
            ))}
            {c.news.length === 0 && <span className="muted">Sem notícias ainda.</span>}
          </div>
        </section>

        <section className="panel hub-panel">
          <div className="panel-head">
            <div className="panel-title">Sua equipe</div>
            {team && <span className="chip">Carro {Math.round(carScore(team.car))}</span>}
          </div>
          <div className="scroll-y hub-body" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
            {c.contract && team && (
              <>
                <div className="row">
                  <TeamBadge team={team} size={34} />
                  <div>
                    <b>{team.name}</b>
                    <div className="muted" style={{ fontSize: 12 }}>
                      Até {c.contract.endYear} · {c.contract.status === 'primeiro' ? '1º piloto' : c.contract.status === 'segundo' ? '2º piloto' : 'pilotos iguais'}
                    </div>
                  </div>
                </div>
                <div className="hub-obj">
                  <div className="eyebrow">Objetivo</div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{c.contract.objective.label}</div>
                  <div className={obj.met ? 'good' : 'bad'} style={{ fontSize: 12.5 }}>
                    {obj.met ? '✔ ' : '✖ '}
                    {obj.text}
                  </div>
                </div>
                <div style={{ display: 'grid', gap: 5 }}>
                  {(['topSpeed', 'aero', 'cornering', 'reliability'] as const).map((k) => (
                    <AttrBar key={k} label={CAR_LABELS[k]} value={team.car[k]} />
                  ))}
                </div>
              </>
            )}
            <div className="hub-rival">
              <div className="eyebrow">Rival</div>
              {rival && rivalD ? (
                <div className="row" style={{ gap: 10 }}>
                  <Helmet driver={rivalD} size={36} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ fontSize: 13.5 }}>{fullName(rivalD)}</b>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {rival.battles} disputas · {rival.incidents} toques
                    </div>
                  </div>
                  <div className="display" style={{ fontSize: 22 }}>
                    {rival.headToHead[0]}–{rival.headToHead[1]}
                  </div>
                </div>
              ) : (
                <span className="muted" style={{ fontSize: 12.5 }}>
                  Dispute posições na pista para criar rivalidades.
                </span>
              )}
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              <div className="eyebrow">Pelo mundo</div>
              {CATEGORY_ORDER.filter((k) => k !== s.category).map((k) => {
                const os = c.otherSeasons[k];
                const lead = os ? sortStandings(os.driverStandings)[0] : null;
                const d = lead ? c.drivers[lead.id] : null;
                return (
                  <div key={k} className="row" style={{ justifyContent: 'space-between', fontSize: 12.5 }}>
                    <CategoryTag cat={k} />
                    <span className="dim">{d && lead && lead.points > 0 ? `${fullName(d)} · ${lead.points} pts` : `${CATEGORIES[k].rounds} etapas`}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function HubStat({ label, value, sub, accent }: { label: string; value: React.ReactNode; sub?: string; accent?: boolean }) {
  return (
    <div className="hub-stat">
      <span className="eyebrow">{label}</span>
      <b className="display" style={{ color: accent ? 'var(--accent)' : undefined }}>
        {value}
      </b>
      {sub && <span className="muted">{sub}</span>}
    </div>
  );
}

export function MiniStandings({ c, season, limit = 10 }: { c: CareerState; season: Season; limit?: number }) {
  const list = sortStandings(season.driverStandings);
  const myIdx = list.findIndex((x) => x.id === c.playerId);
  const rows = list.slice(0, limit);
  if (myIdx >= limit) rows.push(list[myIdx]);
  const leader = list[0]?.points ?? 0;
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Pos</th>
          <th>Piloto</th>
          <th>Equipe</th>
          <th className="num">V</th>
          <th className="num">Pts</th>
          <th className="num">Dif</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((st) => {
          const d = c.drivers[st.id];
          if (!d) return null;
          const t = d.teamId ? c.teams[d.teamId] : null;
          const pos = list.indexOf(st) + 1;
          return (
            <tr key={st.id} className={d.isPlayer ? 'me' : ''}>
              <td>
                <PosBadge pos={pos} />
              </td>
              <td>
                <Link to={`/piloto/${d.id}`} className="link row" style={{ gap: 8 }}>
                  <Flag code={d.nationality} size={12} /> <b>{fullName(d)}</b>
                </Link>
              </td>
              <td>
                {t && (
                  <span className="row" style={{ gap: 6 }}>
                    <span className="team-bar" style={{ background: t.primary }} /> <span className="dim">{t.name}</span>
                  </span>
                )}
              </td>
              <td className="num">{st.wins}</td>
              <td className="num" style={{ fontWeight: 700 }}>
                {st.points}
              </td>
              <td className="num muted">{pos === 1 ? '—' : `-${leader - st.points}`}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
