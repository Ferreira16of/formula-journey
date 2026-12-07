import { useStore } from '../store/careerStore';
import { TRACK_MAP } from '../game/data/tracks';
import { getTrackModel } from '../race3d/track/trackModel';
import { TrackMap } from '../ui/components/TrackMap';
import { fullName } from '../game/core';
import { Flag, PosBadge } from '../ui/components/kit';
import { WEATHER_ICON } from './Hub';

export default function Calendar() {
  const c = useStore((s) => s.career)!;
  const s = c.season;
  return (
    <div className="page fade-in">
      <div className="page-head">
        <div>
          <div className="eyebrow">Temporada {c.year}</div>
          <h1 className="display">Calendário</h1>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
        {s.rounds.map((w, i) => {
          const t = TRACK_MAP[w.trackId];
          const cur = i === s.currentRound;
          const race = w.results.race;
          const win = race?.entries[0] ? c.drivers[race.entries[0].driverId] : null;
          const mine = race?.entries.find((e) => e.driverId === c.playerId);
          return (
            <div key={w.round} className="panel" style={{ padding: 16, display: 'grid', gap: 10, borderColor: cur ? 'var(--accent)' : undefined, opacity: w.completed || cur ? 1 : 0.8 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="eyebrow">Etapa {w.round}</span>
                <span>{w.weather.map((x, k) => <span key={k}>{WEATHER_ICON[x]}</span>)}</span>
              </div>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <div className="display" style={{ fontSize: 22 }}>
                    {w.name}
                  </div>
                  <div className="muted row" style={{ fontSize: 12, gap: 6 }}>
                    <Flag code={t.country} size={11} /> {t.name}
                  </div>
                </div>
                <TrackMap track={getTrackModel(t)} size={70} showStart={false} color={w.completed ? '#6d7890' : '#fff'} />
              </div>
              {w.completed ? (
                <div className="row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
                  <span>
                    🏆 <b>{win ? fullName(win) : '—'}</b>
                  </span>
                  {mine && (mine.status === 'dnf' ? <span className="bad">DNF</span> : <PosBadge pos={mine.position} />)}
                </div>
              ) : cur ? (
                <span className="chip" style={{ justifySelf: 'start', background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: '#fff' }}>
                  Próxima etapa
                </span>
              ) : (
                <span className="muted" style={{ fontSize: 12 }}>
                  {w.sessions.length} sessões
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
