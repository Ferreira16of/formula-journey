import { useMemo, useState } from 'react';
import { RaceView } from '../race3d/RaceView';
import { TRACKS, TRACK_MAP } from '../game/data/tracks';
import { CATEGORIES } from '../game/data/categories';
import { getTrackModel } from '../race3d/track/trackModel';
import type { RaceConfig, RaceEntry } from '../race3d/race/raceSession';
import { DEFAULT_SETUP } from '../race3d/vehicle/vehicle';
import { DEFAULT_SETTINGS } from '../game/settings';
import type { CategoryId, SessionType, Weather } from '../game/types';

const COLORS = ['#c8102e', '#003da5', '#ff8000', '#00a19c', '#006f62', '#2b2d42', '#ffd100', '#7b2cbf', '#e5e5e5', '#00b2ff'];

export default function DevRace() {
  const [cfg, setCfg] = useState<RaceConfig | null>(null);
  const [track, setTrack] = useState('serra-verde');
  const [cat, setCat] = useState<CategoryId>('f4');
  const [type, setType] = useState<SessionType>('race');
  const [weather, setWeather] = useState<Weather>('sol');
  const [spectate, setSpectate] = useState(false);
  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS }), []);
  const start = () => {
    const def = TRACK_MAP[track];
    const category = CATEGORIES[def.kind === 'kart' ? 'kart' : cat === 'kart' ? 'f4' : cat];
    const entries: RaceEntry[] = Array.from({ length: 20 }, (_, i) => ({
      driverId: 'd' + i, teamId: 't' + Math.floor(i / 2), name: i === 7 ? 'Você' : 'Piloto ' + (i + 1), shortName: i === 7 ? 'VOC' : 'P' + String(i + 1).padStart(2, '0'), number: i + 2,
      colors: { primary: COLORS[Math.floor(i / 2) % 10], secondary: '#ffffff', accent: '#111', helmet: COLORS[(i * 3) % 10], helmet2: '#fff' },
      persona: { pace: 0.9 - i * 0.02, aggression: 0.5, consistency: 0.85, defending: 0.6, overtaking: 0.6, wet: 0.5 },
      mods: { power: 1, grip: 1, drag: 1, downforce: 1, brake: 1 }, reliability: 0.96, isPlayer: i === 7, gridPos: i + 1,
    }));
    setCfg({ track: getTrackModel(def), category, type, laps: 5, minutes: 6, weather, entries, difficulty: settings.difficulty,
      assists: { abs: true, tc: true, steering: true, autoGear: true }, playerSetup: { ...DEFAULT_SETUP }, fullLaps: 20, seed: Date.now() % 100000, spectate });
  };
  if (cfg) return <RaceView config={cfg} settings={settings} title="Teste" subtitle={TRACK_MAP[track].name} onFinish={() => setCfg(null)} onQuit={() => setCfg(null)} />;
  return (
    <div style={{ padding: 30, display: 'grid', gap: 12, maxWidth: 420 }}>
      <select value={track} onChange={(e) => setTrack(e.target.value)}>{TRACKS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      <select value={cat} onChange={(e) => setCat(e.target.value as CategoryId)}>{['kart', 'f4', 'f3', 'f2', 'f1'].map((c) => <option key={c}>{c}</option>)}</select>
      <select value={type} onChange={(e) => setType(e.target.value as SessionType)}>{['practice', 'qualifying', 'race'].map((c) => <option key={c}>{c}</option>)}</select>
      <select value={weather} onChange={(e) => setWeather(e.target.value as Weather)}>{['sol', 'nublado', 'chuva-leve', 'chuva-forte'].map((c) => <option key={c}>{c}</option>)}</select>
      <label><input type="checkbox" checked={spectate} onChange={(e) => setSpectate(e.target.checked)} /> assistir</label>
      <button className="btn primary" onClick={start}>Iniciar</button>
    </div>
  );
}
