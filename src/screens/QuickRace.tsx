import './quickrace.css';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store/careerStore';
import { RaceView } from '../race3d/RaceView';
import type { RaceConfig, RaceEntry } from '../race3d/race/raceSession';
import { CATEGORIES } from '../game/data/categories';
import { TRACKS, TRACK_MAP } from '../game/data/tracks';
import { getTrackModel } from '../race3d/track/trackModel';
import { TrackMap } from '../ui/components/TrackMap';
import { CATEGORY_ORDER } from '../game/types';
import type { CategoryId, SessionType, Weather } from '../game/types';
import { WEATHER_LABELS } from '../game/types';
import { carMods, createTeams, fullName, personaOf, populateDrivers, shortCode } from '../game/core';
import { Rng } from '../game/rng';
import { raceLaps } from '../game/sim/sessionSim';
import { lapsFor, minutesFor } from './RaceScreen';
import { TeamBadge } from '../ui/components/kit';
import { getSetup } from '../store/careerStore';
import { CycleGroup, cycleIn } from '../ui/components/pad';
import { PadHints } from '../ui/GamepadNav';

export default function QuickRace() {
  const nav = useNavigate();
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const [cat, setCat] = useState<CategoryId>('f4');
  const [trackId, setTrackId] = useState('serra-verde');
  const [type, setType] = useState<SessionType>('race');
  const [weather, setWeather] = useState<Weather>('sol');
  const [grid, setGrid] = useState<'fundo' | 'meio' | 'frente'>('meio');
  const [config, setConfig] = useState<RaceConfig | null>(null);
  const world = useMemo(() => {
    const r = new Rng(424242);
    const teams = createTeams(r);
    const drivers = populateDrivers(r, teams, 2027);
    return { teams, drivers };
  }, []);
  const catTeams = Object.values(world.teams).filter((t) => t.category === cat);
  const [teamIdx, setTeamIdx] = useState(4);
  const pool = TRACKS.filter((t) => (cat === 'kart' ? t.kind === 'kart' : t.kind === 'circuit'));
  const track = pool.find((t) => t.id === trackId) ?? pool[0];

  const start = () => {
    const myTeam = catTeams[teamIdx % catTeams.length];
    const list = catTeams.flatMap((t) => t.driverIds.map((id) => ({ d: world.drivers[id], t })));
    // o jogador assume a vaga do primeiro piloto da equipe escolhida
    const meIdx = list.findIndex((x) => x.t.id === myTeam.id);
    const shuffled = new Rng(Date.now() % 100000).shuffle(list.filter((_, i) => i !== meIdx));
    const myPos = grid === 'frente' ? 1 : grid === 'meio' ? Math.ceil(list.length / 2) : list.length;
    shuffled.splice(myPos - 1, 0, list[meIdx]);
    const entries: RaceEntry[] = shuffled.map((x, i) => {
      const me = i === myPos - 1;
      return {
        driverId: me ? 'player' : x.d.id,
        teamId: x.t.id,
        name: me ? 'Você' : fullName(x.d),
        shortName: me ? 'VOC' : shortCode(x.d),
        number: me ? 7 : x.d.number,
        colors: { primary: x.t.primary, secondary: x.t.secondary, accent: x.t.accent, helmet: me ? '#ffd000' : x.d.appearance.helmetPrimary, helmet2: x.t.primary },
        persona: personaOf(x.d),
        mods: carMods(x.t),
        reliability: x.t.car.reliability / 100,
        isPlayer: me,
        gridPos: i + 1,
      };
    });
    const full = type === 'race' ? raceLaps(cat, track.id, 'race') : 0;
    setConfig({
      track: getTrackModel(track),
      category: CATEGORIES[cat],
      type,
      laps: full ? lapsFor(settings, full) : 0,
      minutes: minutesFor(settings, type, cat),
      weather,
      entries,
      difficulty: settings.difficulty,
      assists: { abs: settings.abs, tc: settings.tractionControl, steering: settings.steeringAssist, autoGear: settings.autoGearbox, brake: settings.brakeAssist },
      playerSetup: getSetup(cat, track.id),
      fullLaps: full || 1,
      seed: Date.now() % 1000000,
    });
  };

  if (config) {
    return (
      <RaceView
        config={config}
        settings={settings}
        title={`Corrida rápida · ${track.shortName}`}
        subtitle={`${CATEGORIES[cat].name}`}
        onFinish={() => setConfig(null)}
        onQuit={() => setConfig(null)}
        onSettings={update}
      />
    );
  }

  const setCategory = (k: CategoryId) => {
    setCat(k);
    const p2 = TRACKS.filter((t) => (k === 'kart' ? t.kind === 'kart' : t.kind === 'circuit'));
    if (!p2.some((t) => t.id === trackId)) setTrackId(p2[0].id);
  };
  const seg = <T extends string>(list: readonly T[], cur: T, set: (v: T) => void, label: (v: T) => string) => (
    <div className="qr-seg">
      {list.map((v) => (
        <button key={v} tabIndex={-1} className={v === cur ? 'on' : ''} onClick={() => set(v)}>
          {label(v)}
        </button>
      ))}
    </div>
  );
  const sessions = ['practice', 'qualifying', 'race'] as SessionType[];
  const weathers = Object.keys(WEATHER_LABELS) as Weather[];
  const grids = ['frente', 'meio', 'fundo'] as const;
  const team = (d: 1 | -1) => setTeamIdx((i) => (((i % catTeams.length) + d + catTeams.length) % catTeams.length));
  return (
    <div className="qr">
      <header className="qr-head">
        <div>
          <div className="eyebrow">Sem compromisso</div>
          <h1 className="display">Corrida rápida</h1>
        </div>
        <button className="btn" data-back onClick={() => nav('/')}>
          ← Menu
        </button>
      </header>
      <div className="qr-main">
        <section className="panel qr-left">
          <CycleGroup label="Categoria" onCycle={(d) => setCategory(cycleIn(CATEGORY_ORDER as CategoryId[], cat, d))} className="qr-first" autoFocus>
            {seg(CATEGORY_ORDER as CategoryId[], cat, setCategory, (k) => CATEGORIES[k].shortName)}
          </CycleGroup>
          <CycleGroup label="Circuito" extra={<span className="qr-cur">{track.name}</span>} onCycle={(d) => setTrackId(cycleIn(pool.map((t) => t.id), track.id, d))} className="qr-tracks-wrap">
            <div className="qr-tracks" style={{ gridTemplateColumns: `repeat(${Math.min(pool.length, 3)}, 1fr)` }}>
              {pool.map((t) => (
                <button key={t.id} tabIndex={-1} className={'pick qr-track' + (t.id === track.id ? ' on' : '')} onClick={() => setTrackId(t.id)}>
                  <TrackMap track={getTrackModel(t)} size={120} showStart={false} />
                  <b>{t.shortName}</b>
                </button>
              ))}
            </div>
          </CycleGroup>
          <div className="qr-opts">
            <CycleGroup label="Sessão" onCycle={(d) => setType(cycleIn(sessions, type, d))}>
              {seg(sessions, type, setType, (t) => (t === 'practice' ? 'Treino' : t === 'qualifying' ? 'Classif.' : 'Corrida'))}
            </CycleGroup>
            <CycleGroup label="Clima" className="qr-clima" onCycle={(d) => setWeather(cycleIn(weathers, weather, d))}>
              {seg(weathers, weather, setWeather, (w) => WEATHER_LABELS[w])}
            </CycleGroup>
            {type === 'race' && (
              <CycleGroup label="Largada" onCycle={(d) => setGrid(cycleIn(grids, grid, d))}>
                {seg(grids, grid, setGrid, (g) => (g === 'frente' ? 'Pole' : g === 'meio' ? 'Meio' : 'Último'))}
              </CycleGroup>
            )}
          </div>
        </section>
        <section className="panel qr-right">
          <div className="qr-team-head">
            <button className="subtab-bump" data-k="‹ Q" data-tab-prev tabIndex={-1} onClick={() => team(-1)}>
              <span className="glyph g-LB">LB</span>
            </button>
            <span className="eyebrow">Sua equipe</span>
            <button className="subtab-bump" data-k="E ›" data-tab-next tabIndex={-1} onClick={() => team(1)}>
              <span className="glyph g-RB">RB</span>
            </button>
          </div>
          <div className="qr-teams" data-nav-skip>
            {catTeams.map((t, i) => (
              <button key={t.id} tabIndex={-1} className={'pick qr-team' + (i === teamIdx % catTeams.length ? ' on' : '')} onClick={() => setTeamIdx(i)}>
                <TeamBadge team={t} size={24} />
                <b>{t.name}</b>
              </button>
            ))}
          </div>
          <div className="qr-summary">
            <b>{track.name}</b>
            <span className="muted">
              {CATEGORIES[cat].shortName} · {catTeams[teamIdx % catTeams.length]?.name} · {type === 'race' ? `${lapsFor(settings, raceLaps(cat, track.id, 'race'))} voltas` : `${minutesFor(settings, type, cat)} min`} · IA {settings.difficulty}
            </span>
          </div>
          <button className="btn primary lg qr-go" data-pad-y data-hint="Ir para a pista" onClick={start}>
            <span className="glyph g-Y qr-go-glyph">Y</span> Ir para a pista
          </button>
        </section>
      </div>
      <div className="qr-hints">
        <span className="qr-dpad">▲ ▼ escolhe · ◀ ▶ altera</span>
        <PadHints
          items={[
            { pad: 'LB', key: 'Q / E', label: 'Equipe' },
            { pad: 'Y', key: 'Y', label: 'Ir para a pista' },
            { pad: 'B', key: 'Esc', label: 'Menu' },
          ]}
        />
      </div>
    </div>
  );
}

export { TRACK_MAP };
