import { useMemo } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useStore } from '../store/careerStore';
import { RaceView } from '../race3d/RaceView';
import type { RaceConfig, RaceEntry } from '../race3d/race/raceSession';
import { CATEGORIES } from '../game/data/categories';
import { TRACK_MAP } from '../game/data/tracks';
import { getTrackModel } from '../race3d/track/trackModel';
import { currentWeekend, simEntries } from '../game/career';
import { carMods, fullName, personaOf, sessionTypeLabel, shortCode } from '../game/core';
import { raceLaps } from '../game/sim/sessionSim';
import type { CareerState, SessionType, Settings } from '../game/types';
import type { Setup } from '../race3d/vehicle/vehicle';

export function lapsFor(settings: Settings, full: number) {
  if (settings.raceLength === 'completa') return full;
  if (settings.raceLength === 'media') return Math.max(4, Math.round(full * 0.5));
  return Math.max(3, Math.round(full * 0.22));
}

export function minutesFor(settings: Settings, type: SessionType, cat: keyof typeof CATEGORIES) {
  const def = CATEGORIES[cat];
  const full = type === 'practice' ? def.practiceMinutes : def.qualifyingMinutes;
  if (settings.raceLength === 'completa') return full;
  if (settings.raceLength === 'media') return Math.max(6, Math.round(full * 0.45));
  return type === 'practice' ? 5 : 6;
}

export function buildCareerRace(c: CareerState, type: SessionType, setup: Setup, settings: Settings, spectate: boolean): RaceConfig {
  const w = currentWeekend(c)!;
  const cat = CATEGORIES[c.season.category];
  const track = getTrackModel(TRACK_MAP[w.trackId]);
  const idx = w.sessions.indexOf(type);
  const list = simEntries(c, c.season, w, type);
  const entries: RaceEntry[] = list.map((e, i) => ({
    driverId: e.driver.id,
    teamId: e.team.id,
    name: fullName(e.driver),
    shortName: shortCode(e.driver),
    number: e.driver.number,
    colors: { primary: e.team.primary, secondary: e.team.secondary, accent: e.team.accent, helmet: e.driver.appearance.helmetPrimary, helmet2: e.driver.isPlayer ? e.driver.appearance.suit : e.team.primary },
    persona: personaOf(e.driver),
    mods: carMods(e.team),
    reliability: e.team.car.reliability / 100,
    isPlayer: e.driver.isPlayer,
    gridPos: i + 1,
  }));
  uniqueCodes(entries);
  const full = type === 'practice' || type === 'qualifying' ? 0 : raceLaps(c.season.category, w.trackId, type);
  return {
    track,
    category: cat,
    type,
    laps: full ? lapsFor(settings, full) : 0,
    minutes: minutesFor(settings, type, c.season.category),
    weather: w.weather[idx] ?? 'sol',
    entries,
    difficulty: settings.difficulty,
    assists: { abs: settings.abs, tc: settings.tractionControl, steering: settings.steeringAssist, autoGear: settings.autoGearbox, brake: settings.brakeAssist },
    playerSetup: setup,
    fullLaps: full || 1,
    seed: (c.seed ^ (w.round * 7919 + idx * 104729 + Date.now())) >>> 0,
    spectate,
  };
}

export function uniqueCodes(entries: RaceEntry[]) {
  const seen = new Map<string, number>();
  for (const e of entries) seen.set(e.shortName, (seen.get(e.shortName) ?? 0) + 1);
  for (const e of entries) {
    if ((seen.get(e.shortName) ?? 0) > 1) {
      const parts = e.name.split(' ');
      const last = parts[parts.length - 1].normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase();
      e.shortName = (parts[0][0].toUpperCase() + last.slice(0, 2)).padEnd(3, 'X');
    }
  }
}

export default function RaceScreen() {
  const c = useStore((s) => s.career);
  const pending = useStore((s) => s.pending);
  const settings = useStore((s) => s.settings);
  const apply = useStore((s) => s.applyResult);
  const setPending = useStore((s) => s.setPending);
  const updateSettings = useStore((s) => s.updateSettings);
  const nav = useNavigate();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const config = useMemo(() => (c && pending ? buildCareerRace(c, pending.type, pending.setup, settings, pending.mode === 'assistir') : null), [pending]);
  if (!c || !pending || !config) return <Navigate to="/fim-de-semana" replace />;
  const w = currentWeekend(c)!;
  return (
    <RaceView
      config={config}
      settings={settings}
      title={`${w.name} · ${sessionTypeLabel(pending.type, c.season.category)}`}
      subtitle={`${CATEGORIES[c.season.category].shortName} ${c.year} · Etapa ${w.round}`}
      onFinish={(result) => {
        apply(pending.type, result);
        setPending(null);
        nav('/fim-de-semana');
      }}
      onQuit={() => {
        setPending(null);
        nav('/fim-de-semana');
      }}
      onSettings={updateSettings}
    />
  );
}
