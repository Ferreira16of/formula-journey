import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store/careerStore';
import { CATEGORY_ORDER } from '../game/types';
import type { CategoryId, Season } from '../game/types';
import { CATEGORIES } from '../game/data/categories';
import { TRACK_MAP } from '../game/data/tracks';
import { fullName, sortStandings } from '../game/core';
import { Flag, PosBadge, TeamBadge } from '../ui/components/kit';

export default function Standings() {
  const c = useStore((s) => s.career)!;
  const [cat, setCat] = useState<CategoryId>(c.season.category);
  const [tab, setTab] = useState<'pilotos' | 'construtores'>('pilotos');
  const season: Season | undefined = cat === c.season.category ? c.season : c.otherSeasons[cat];
  return (
    <div className="page fade-in">
      <div className="page-head">
        <div>
          <div className="eyebrow">Temporada {c.year}</div>
          <h1 className="display">Classificação</h1>
        </div>
        <div className="row">
          {CATEGORY_ORDER.map((k) => (
            <button key={k} className={'btn sm' + (k === cat ? ' primary' : '')} onClick={() => setCat(k)}>
              {CATEGORIES[k].shortName}
            </button>
          ))}
        </div>
      </div>
      <div className="row">
        <button className={'btn sm' + (tab === 'pilotos' ? ' primary' : ' ghost')} onClick={() => setTab('pilotos')}>
          Pilotos
        </button>
        <button className={'btn sm' + (tab === 'construtores' ? ' primary' : ' ghost')} onClick={() => setTab('construtores')}>
          Equipes
        </button>
        {season && (
          <span className="muted" style={{ marginLeft: 8 }}>
            {season.currentRound} de {season.rounds.length} etapas disputadas
          </span>
        )}
      </div>
      {!season ? (
        <div className="panel panel-body muted">Sem dados para esta categoria.</div>
      ) : tab === 'pilotos' ? (
        <DriversTable season={season} />
      ) : (
        <TeamsTable season={season} />
      )}
    </div>
  );
}

function DriversTable({ season }: { season: Season }) {
  const c = useStore((s) => s.career)!;
  const list = sortStandings(season.driverStandings);
  const done = season.rounds.filter((r) => r.completed);
  const leader = list[0]?.points ?? 0;
  return (
    <div className="panel scroll" style={{ padding: 4 }}>
      <table className="table">
        <thead>
          <tr>
            <th>Pos</th>
            <th>Piloto</th>
            <th>Equipe</th>
            {done.map((r) => (
              <th key={r.round} className="num" title={r.name}>
                {TRACK_MAP[r.trackId].shortName.slice(0, 3).toUpperCase()}
              </th>
            ))}
            <th className="num">V</th>
            <th className="num">Pód</th>
            <th className="num">Pts</th>
            <th className="num">Dif</th>
          </tr>
        </thead>
        <tbody>
          {list.map((st, i) => {
            const d = c.drivers[st.id];
            if (!d) return null;
            const t = d.teamId ? c.teams[d.teamId] : null;
            return (
              <tr key={st.id} className={d.isPlayer ? 'me' : ''}>
                <td>
                  <PosBadge pos={i + 1} />
                </td>
                <td>
                  <Link className="link row" style={{ gap: 6 }} to={`/piloto/${d.id}`}>
                    <Flag code={d.nationality} size={12} /> <b>{fullName(d)}</b>
                  </Link>
                </td>
                <td>
                  <span className="row" style={{ gap: 6 }}>
                    <span className="team-bar" style={{ background: t?.primary ?? '#555' }} />
                    <span className="dim">{t?.name ?? '—'}</span>
                  </span>
                </td>
                {done.map((r) => {
                  const e = r.results.race?.entries.find((x) => x.driverId === st.id);
                  const v = e ? (e.status === 'dnf' ? 'X' : String(e.position)) : '';
                  const cls = e && e.status !== 'dnf' && e.position <= 3 ? ['', 'p1', 'p2', 'p3'][e.position] : '';
                  return (
                    <td key={r.round} className="num" style={{ fontSize: 12 }}>
                      {cls ? <span className={'pos ' + cls} style={{ width: 22, height: 20, fontSize: 12 }}>{v}</span> : <span className={v === 'X' ? 'bad' : 'muted'}>{v}</span>}
                    </td>
                  );
                })}
                <td className="num">{st.wins}</td>
                <td className="num">{st.podiums}</td>
                <td className="num" style={{ fontWeight: 800 }}>
                  {st.points}
                </td>
                <td className="num muted">{i === 0 ? '—' : `-${leader - st.points}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TeamsTable({ season }: { season: Season }) {
  const c = useStore((s) => s.career)!;
  const list = sortStandings(season.teamStandings);
  return (
    <div className="panel" style={{ padding: 4 }}>
      <table className="table">
        <thead>
          <tr>
            <th>Pos</th>
            <th>Equipe</th>
            <th>Pilotos</th>
            <th className="num">V</th>
            <th className="num">Pód</th>
            <th className="num">Pts</th>
          </tr>
        </thead>
        <tbody>
          {list.map((st, i) => {
            const t = c.teams[st.id];
            if (!t) return null;
            const mine = t.driverIds.includes(c.playerId);
            return (
              <tr key={st.id} className={mine ? 'me' : ''}>
                <td>
                  <PosBadge pos={i + 1} />
                </td>
                <td>
                  <Link className="link row" to={`/equipe/${t.id}`}>
                    <TeamBadge team={t} size={26} /> <b>{t.name}</b>
                  </Link>
                </td>
                <td className="dim" style={{ fontSize: 12.5 }}>
                  {t.driverIds.map((id) => c.drivers[id]?.lastName).join(' · ')}
                </td>
                <td className="num">{st.wins}</td>
                <td className="num">{st.podiums}</td>
                <td className="num" style={{ fontWeight: 800 }}>
                  {st.points}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
