import { TRACKS } from '../game/data/tracks';
import { CATEGORIES } from '../game/data/categories';
import { getTrackModel } from '../race3d/track/trackModel';
import { computeSpeedProfile } from '../race3d/ai/speedProfile';
import { TrackMap } from '../ui/components/TrackMap';

export default function DevTracks() {
  return (
    <div style={{ height: '100%', overflow: 'auto', padding: 24 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(420px, 1fr))', gap: 16 }}>
        {TRACKS.map((def) => {
          const t = getTrackModel(def);
          const cat = def.kind === 'kart' ? CATEGORIES.kart : CATEGORIES.f4;
          const p = computeSpeedProfile(t, cat.spec, { grip: 0.93, power: 1, drag: 1, downforce: 1, brake: 1 });
          const dots = [];
          for (let i = 0; i < t.n; i++) {
            const a = p.v[(i - 1 + t.n) % t.n], b = p.v[i], c = p.v[(i + 1) % t.n];
            if (b < a && b <= c && b < p.topSpeed * 0.9) dots.push({ s: i * t.ds, color: b * 3.6 < 90 ? '#ff4d5e' : b * 3.6 < 140 ? '#ffb020' : '#31d07f', r: 1.2 });
          }
          return (
            <div key={def.id} className="panel" style={{ padding: 12 }}>
              <div className="display" style={{ fontSize: 22 }}>{def.name}</div>
              <div className="muted">{t.length.toFixed(0)} m · volta IA ~{p.lapTime.toFixed(1)} s · pit {t.pitSide === 1 ? 'esq' : 'dir'}</div>
              <TrackMap track={t} size={400} labels showSectors dots={dots} />
              <div className="muted" style={{ fontSize: 11 }}>
                {dots.map((d) => `${(d.s).toFixed(0)}m`).join(' ')}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
