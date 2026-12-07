// Mundo do jogo: pilotos, equipes, carros, calendários e classificação.
import type {
  Appearance,
  CareerStats,
  CarRatings,
  CategoryId,
  Driver,
  DriverAttributes,
  DrivingStyle,
  Personality,
  RaceWeekend,
  Season,
  SessionType,
  Standing,
  Team,
  Weather,
} from './types';
import { CATEGORY_ORDER } from './types';
import { CATEGORIES, sessionsForRound } from './data/categories';
import { TEAM_TEMPLATES } from './data/teams';
import { TRACK_MAP } from './data/tracks';
import { COUNTRY_MAP, randomName, randomNationality } from './data/names';
import { Rng, clamp } from './rng';
import type { PerfModifiers } from '../race3d/vehicle/vehicle';
import type { AiPersona } from '../race3d/ai/aiDriver';

export const emptyStats = (): CareerStats => ({ starts: 0, wins: 0, podiums: 0, poles: 0, fastestLaps: 0, points: 0, dnfs: 0, titles: 0, seasons: 0 });

export function overall(a: DriverAttributes) {
  return a.pace * 0.3 + a.consistency * 0.2 + a.qualifying * 0.12 + a.overtaking * 0.14 + a.defending * 0.12 + a.wet * 0.12;
}

export function ageOf(d: Driver, year: number) {
  return year - d.birthYear;
}

export function fullName(d: Driver) {
  return `${d.firstName} ${d.lastName}`;
}

export function shortCode(d: Driver) {
  const base = d.lastName.replace(/^(van der |van |de |da |du )/i, '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  return base.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
}

export function countryName(code: string) {
  return COUNTRY_MAP[code]?.name ?? code;
}

const HELMET_COLORS = ['#ff3b1f', '#ffd000', '#00b2ff', '#31d07f', '#ffffff', '#111111', '#c06bff', '#ff7a00', '#1d3c8f', '#e60060', '#00c2a8', '#c8102e'];
const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#a0673b'];

export function randomAppearance(r: Rng): Appearance {
  return {
    helmetPrimary: r.pick(HELMET_COLORS),
    helmetSecondary: r.pick(HELMET_COLORS),
    helmetPattern: r.pick(['faixa', 'estrela', 'chamas', 'divisao', 'liso'] as const),
    visor: '#111',
    suit: r.pick(HELMET_COLORS),
    skin: r.pick(SKINS),
  };
}

export function randomAttrs(r: Rng, mean: number, spread: number): DriverAttributes {
  const g = () => clamp(Math.round(r.gauss(mean, spread)), 20, 99);
  return { pace: g(), overtaking: g(), consistency: g(), wet: g(), defending: g(), qualifying: g() };
}

let idCounter = 0;
export function newId(prefix: string, r: Rng) {
  idCounter++;
  return `${prefix}${Math.floor(r.next() * 1e9).toString(36)}${idCounter.toString(36)}`;
}

export function createAiDriver(r: Rng, cat: CategoryId, year: number, opts?: { mean?: number; nat?: string }): Driver {
  const def = CATEGORIES[cat];
  const nat = opts?.nat ?? randomNationality(() => r.next());
  const nm = randomName(nat, () => r.next());
  const age = r.int(def.ageRange[0], def.ageRange[1]);
  const mean = opts?.mean ?? r.range(def.attrRange[0], def.attrRange[1]);
  const attrs = randomAttrs(r, mean, 6);
  const potential = clamp(Math.round(mean + r.range(2, 30) - Math.max(0, age - 22) * 2), 40, 99);
  return {
    id: newId('d', r),
    firstName: nm.first,
    lastName: nm.last,
    nationality: nat,
    birthYear: year - age,
    number: r.int(2, 99),
    attrs,
    potential,
    reputation: clamp(Math.round(mean * 0.6 + def.tier * 9 + r.range(-6, 6)), 1, 99),
    personality: r.pick(['agressivo', 'calculista', 'carismatico', 'frio', 'determinado'] as Personality[]),
    style: r.pick(['atacante', 'tecnico', 'consistente', 'chuva', 'classificador'] as DrivingStyle[]),
    appearance: randomAppearance(r),
    category: cat,
    teamId: null,
    isPlayer: false,
    stats: emptyStats(),
    history: [],
    injuredRounds: 0,
    morale: 70,
  };
}

export function carRatings(tier: number, r: Rng): CarRatings {
  const base = 42 + tier * 44;
  const g = (sd: number) => clamp(Math.round(base + r.gauss(0, sd)), 25, 99);
  return { topSpeed: g(7), aero: g(7), acceleration: g(6), braking: g(6), stability: g(6), cornering: g(7), reliability: clamp(Math.round(70 + tier * 22 + r.gauss(0, 6)), 50, 99) };
}

export function carScore(c: CarRatings) {
  return c.topSpeed * 0.18 + c.aero * 0.2 + c.acceleration * 0.16 + c.braking * 0.12 + c.stability * 0.12 + c.cornering * 0.22;
}

export function carMods(team: Team): PerfModifiers {
  const c = team.car;
  const k = CATEGORIES[team.category].teamSpread / 0.015;
  const n = (v: number) => (v - 65) / 100;
  return {
    power: 1 + n((c.acceleration + c.topSpeed) / 2) * 0.05 * k,
    drag: 1 - n(c.topSpeed) * 0.04 * k,
    downforce: 1 + n(c.aero) * 0.12 * k,
    grip: 1 + n((c.cornering + c.stability) / 2) * 0.035 * k,
    brake: 1 + n(c.braking) * 0.08 * k,
  };
}

export function personaOf(d: Driver): AiPersona {
  const cat = d.category === 'retired' ? CATEGORIES.f1 : CATEGORIES[d.category];
  const [lo, hi] = cat.attrRange;
  const rel = (v: number) => clamp((v - (lo - 8)) / (hi - lo + 16), 0, 1);
  const aggressive = d.personality === 'agressivo' ? 0.85 : d.personality === 'calculista' ? 0.35 : d.personality === 'frio' ? 0.45 : 0.6;
  return {
    pace: rel(d.attrs.pace),
    aggression: aggressive,
    consistency: clamp(d.attrs.consistency / 100, 0.3, 0.99),
    defending: rel(d.attrs.defending),
    overtaking: rel(d.attrs.overtaking),
    wet: clamp(d.attrs.wet / 100, 0.2, 0.99),
  };
}

// ---------- criação do mundo ----------

export interface PlayerDraft {
  firstName: string;
  lastName: string;
  nationality: string;
  age: number;
  number: number;
  appearance: Appearance;
  personality: Personality;
  style: DrivingStyle;
  bonus: Partial<DriverAttributes>;
}

export const STYLE_BONUS: Record<DrivingStyle, Partial<DriverAttributes>> = {
  atacante: { overtaking: 7, pace: 2, defending: -2, consistency: -3 },
  tecnico: { consistency: 4, qualifying: 2, pace: 1, overtaking: -1 },
  consistente: { consistency: 8, defending: 3, pace: -2, qualifying: -2 },
  chuva: { wet: 10, consistency: 1, qualifying: -2 },
  classificador: { qualifying: 9, pace: 2, overtaking: -3, defending: -2 },
};

export const PERSONALITY_INFO: Record<Personality, { label: string; text: string }> = {
  agressivo: { label: 'Agressivo', text: 'Ataca sempre. Ganha posições, mas se envolve em mais incidentes.' },
  calculista: { label: 'Calculista', text: 'Pensa a corrida inteira. Erra pouco e cuida bem dos pneus.' },
  carismatico: { label: 'Carismático', text: 'Atrai patrocinadores e a imprensa. Reputação cresce mais rápido.' },
  frio: { label: 'Frio', text: 'Não sente pressão. Rende igual na frente ou no meio do pelotão.' },
  determinado: { label: 'Determinado', text: 'Evolui mais rápido com trabalho e resultados difíceis.' },
};

export const STYLE_INFO: Record<DrivingStyle, { label: string; text: string }> = {
  atacante: { label: 'Atacante', text: 'Especialista em ultrapassagens e freadas no limite.' },
  tecnico: { label: 'Técnico', text: 'Equilíbrio entre ritmo e precisão, ótimo no acerto do carro.' },
  consistente: { label: 'Consistente', text: 'Volta após volta no mesmo tempo. Raramente abandona.' },
  chuva: { label: 'Mestre da chuva', text: 'Brilha quando a pista está molhada.' },
  classificador: { label: 'Classificador', text: 'Uma volta rápida e decisiva no sábado.' },
};

export function createPlayer(draft: PlayerDraft, year: number, r: Rng): Driver {
  const base: DriverAttributes = { pace: 44, overtaking: 42, consistency: 42, wet: 40, defending: 41, qualifying: 42 };
  const sb = STYLE_BONUS[draft.style];
  const attrs = { ...base };
  for (const k of Object.keys(attrs) as (keyof DriverAttributes)[]) {
    attrs[k] = clamp(attrs[k] + (sb[k] ?? 0) + (draft.bonus[k] ?? 0), 20, 99);
  }
  return {
    id: 'player',
    firstName: draft.firstName,
    lastName: draft.lastName,
    nationality: draft.nationality,
    birthYear: year - draft.age,
    number: draft.number,
    attrs,
    potential: 92 + Math.round(r.range(0, 6)),
    reputation: draft.personality === 'carismatico' ? 8 : 5,
    personality: draft.personality,
    style: draft.style,
    appearance: draft.appearance,
    category: 'kart',
    teamId: null,
    isPlayer: true,
    stats: emptyStats(),
    history: [],
    injuredRounds: 0,
    morale: 80,
  };
}

export function createTeams(r: Rng): Record<string, Team> {
  const teams: Record<string, Team> = {};
  for (const cat of CATEGORY_ORDER) {
    TEAM_TEMPLATES[cat].forEach((tpl, i) => {
      const id = `${cat}-${i}`;
      teams[id] = {
        id,
        name: tpl.name,
        shortName: tpl.short,
        category: cat,
        nationality: tpl.nat,
        primary: tpl.primary,
        secondary: tpl.secondary,
        accent: tpl.accent,
        car: carRatings(tpl.tier, r),
        reputation: clamp(Math.round(30 + tpl.tier * 60 + r.range(-5, 5)), 5, 99),
        budget: clamp(Math.round(30 + tpl.tier * 60 + r.range(-8, 8)), 5, 99),
        driverIds: [],
        founded: tpl.founded,
      };
    });
  }
  return teams;
}

export function populateDrivers(r: Rng, teams: Record<string, Team>, year: number, playerSeatTeam?: string) {
  const drivers: Record<string, Driver> = {};
  const usedNumbers: Record<CategoryId, Set<number>> = { kart: new Set(), f4: new Set(), f3: new Set(), f2: new Set(), f1: new Set() };
  for (const t of Object.values(teams)) {
    const cat = CATEGORIES[t.category];
    const tplIdx = Number(t.id.split('-')[1]);
    const real = TEAM_TEMPLATES[t.category]?.[tplIdx]?.drivers;
    for (let k = 0; k < cat.driversPerTeam; k++) {
      if (t.id === playerSeatTeam && k === 0) continue;
      const rd = real?.[k];
      // equipes fortes têm pilotos melhores
      const tierMean = rd
        ? cat.attrRange[0] + (cat.attrRange[1] - cat.attrRange[0]) * rd.skill
        : cat.attrRange[0] + (cat.attrRange[1] - cat.attrRange[0]) * (0.25 + (t.reputation / 100) * 0.6) + r.gauss(0, 4);
      const d = createAiDriver(r, t.category, year, { mean: tierMean, nat: rd?.nat });
      if (rd) {
        d.firstName = rd.first;
        d.lastName = rd.last;
        d.number = rd.number;
        d.birthYear = rd.born;
        d.reputation = Math.max(d.reputation, Math.round(55 + rd.skill * 40));
      }
      while (usedNumbers[t.category].has(d.number)) d.number = r.int(2, 99);
      usedNumbers[t.category].add(d.number);
      d.teamId = t.id;
      t.driverIds.push(d.id);
      drivers[d.id] = d;
    }
  }
  // agentes livres por categoria (reservas)
  for (const cat of CATEGORY_ORDER) {
    for (let k = 0; k < 6; k++) {
      const d = createAiDriver(r, cat, year, { mean: CATEGORIES[cat].attrRange[0] + r.range(-4, 8) });
      d.teamId = null;
      drivers[d.id] = d;
    }
  }
  return drivers;
}

// ---------- calendário ----------

const GP_NAMES: Record<string, string> = {
  BR: 'do Brasil',
  IT: 'da Itália',
  ES: 'da Espanha',
  DE: 'da Alemanha',
  BE: 'da Bélgica',
  PT: 'de Portugal',
};

export function forecast(trackId: string, r: Rng): Weather {
  const t = TRACK_MAP[trackId];
  const x = r.next();
  if (x < t.rainChance * 0.35) return 'chuva-forte';
  if (x < t.rainChance) return 'chuva-leve';
  if (x < t.rainChance + 0.25) return 'nublado';
  return 'sol';
}

export function createSeason(cat: CategoryId, year: number, r: Rng): Season {
  const def = CATEGORIES[cat];
  const pool = [...def.trackPool];
  const order: string[] = [];
  while (order.length < def.rounds) {
    const shuffled = r.shuffle([...pool]);
    for (const t of shuffled) {
      if (order.length >= def.rounds) break;
      if (order.length > 0 && order[order.length - 1] === t) continue;
      order.push(t);
    }
  }
  const seen: Record<string, number> = {};
  const rounds: RaceWeekend[] = order.map((trackId, i) => {
    const t = TRACK_MAP[trackId];
    seen[trackId] = (seen[trackId] ?? 0) + 1;
    const sessions = sessionsForRound(def, i);
    let name: string;
    if (cat === 'f1') name = seen[trackId] > 1 ? `GP de ${t.shortName}` : `GP ${GP_NAMES[t.country] ?? t.shortName}`;
    else name = `${t.shortName}${seen[trackId] > 1 ? ' II' : ''}`;
    const w0 = forecast(trackId, r);
    const weather = sessions.map((_, k) => (k === 0 ? w0 : r.next() < 0.7 ? w0 : forecast(trackId, r)));
    return { round: i + 1, trackId, name, sessions, weather, results: {}, completed: false, practiceBonus: 0 };
  });
  return { year, category: cat, rounds, currentRound: 0, driverStandings: [], teamStandings: [] };
}

export function sortStandings(list: Standing[]) {
  return [...list].sort((a, b) => b.points - a.points || b.wins - a.wins || b.podiums - a.podiums || a.best - b.best);
}

export function initStandings(season: Season, teams: Record<string, Team>, drivers: Record<string, Driver>) {
  const cat = season.category;
  const teamList = Object.values(teams).filter((t) => t.category === cat);
  const ds = new Set<string>();
  for (const t of teamList) for (const id of t.driverIds) ds.add(id);
  season.driverStandings = [...ds].map((id) => ({ id, points: 0, wins: 0, podiums: 0, best: 99 }));
  season.teamStandings = teamList.map((t) => ({ id: t.id, points: 0, wins: 0, podiums: 0, best: 99 }));
  void drivers;
}

export function sessionTypeLabel(t: SessionType, cat: CategoryId) {
  if (cat === 'kart' && t === 'race') return 'Final';
  return { practice: 'Treino livre', qualifying: 'Classificação', heat: 'Bateria', sprint: 'Sprint', race: 'Corrida' }[t];
}
