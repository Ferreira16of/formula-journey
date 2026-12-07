// Regras da carreira: propostas e contratos, fins de semana, pontuação,
// evolução dos pilotos, mercado, notícias, rivalidades e virada de temporada.
import type {
  CareerState,
  CategoryId,
  Contract,
  Driver,
  NewsItem,
  Objective,
  Offer,
  RaceWeekend,
  Season,
  SessionResult,
  SessionType,
  Team,
} from './types';
import { CATEGORY_ORDER } from './types';
import { CATEGORIES, nextCategory } from './data/categories';
import { TRACK_MAP } from './data/tracks';
import {
  createAiDriver,
  createPlayer,
  createSeason,
  createTeams,
  emptyStats,
  fullName,
  initStandings,
  overall,
  populateDrivers,
  sortStandings,
  ageOf,
  carScore,
} from './core';
import type { PlayerDraft } from './core';
import { simulateSession } from './sim/sessionSim';
import type { SimEntry } from './sim/sessionSim';
import { Rng, clamp } from './rng';

export const SAVE_VERSION = 1;
export const START_YEAR = 2027;

function rngFor(state: CareerState, salt: string) {
  let h = state.seed ^ 0x5bd1e995;
  for (let i = 0; i < salt.length; i++) h = Math.imul(h ^ salt.charCodeAt(i), 16777619);
  return new Rng(h >>> 0);
}

export function player(state: CareerState) {
  return state.drivers[state.playerId];
}

export function teamsOf(state: CareerState, cat: CategoryId) {
  return Object.values(state.teams).filter((t) => t.category === cat);
}

export function teamRank(state: CareerState, team: Team) {
  const list = teamsOf(state, team.category).sort((a, b) => carScore(b.car) + b.reputation * 0.3 - (carScore(a.car) + a.reputation * 0.3));
  return list.findIndex((t) => t.id === team.id) + 1;
}

export function pushNews(state: CareerState, n: Omit<NewsItem, 'id' | 'year' | 'round' | 'category'> & { category?: CategoryId }) {
  state.news.unshift({
    id: `n${state.news.length}-${Date.now() % 100000}-${Math.floor(Math.random() * 1000)}`,
    year: state.year,
    round: state.season?.currentRound ?? 0,
    category: n.category ?? state.season?.category ?? 'kart',
    title: n.title,
    body: n.body,
    tone: n.tone,
  });
  if (state.news.length > 160) state.news.length = 160;
}

// ---------------- nova carreira ----------------

export function newCareer(draft: PlayerDraft, seed: number, slot: number): CareerState {
  const r = new Rng(seed);
  const year = START_YEAR;
  const teams = createTeams(r);
  const drivers = populateDrivers(r, teams, year);
  const p = createPlayer(draft, year, r);
  drivers[p.id] = p;
  const season = createSeason('kart', year, r);
  const otherSeasons: CareerState['otherSeasons'] = {};
  for (const c of CATEGORY_ORDER) {
    if (c === 'kart') continue;
    const s = createSeason(c, year, r);
    initStandings(s, teams, drivers);
    otherSeasons[c] = s;
  }
  const state: CareerState = {
    version: SAVE_VERSION,
    slot,
    createdAt: Date.now(),
    seed,
    year,
    playerId: p.id,
    drivers,
    teams,
    contract: null,
    offers: [],
    season,
    otherSeasons,
    news: [],
    rivals: [],
    phase: 'offers',
    money: 0,
    pastChampions: [],
    warnings: 0,
  };
  state.offers = generateOffers(state, year, ['kart']);
  pushNews(state, {
    title: `${fullName(p)} inicia a jornada no kart`,
    body: `Aos ${draft.age} anos, o jovem piloto ${draft.nationality === 'BR' ? 'brasileiro' : ''} chega ao Campeonato Continental de Kart em busca de espaço. Três equipes demonstraram interesse.`,
    tone: 'neutro',
    category: 'kart',
  });
  return state;
}

// ---------------- propostas ----------------

function playerValue(state: CareerState) {
  const p = player(state);
  return p.reputation * 0.75 + overall(p.attrs) * 0.35;
}

function objectiveFor(rank: number, nTeams: number, cat: CategoryId): Objective {
  if (rank <= 2) return { kind: 'position', target: 3, label: 'Brigar pelo título (top 3 no campeonato)' };
  if (rank <= 4) return { kind: 'position', target: 6, label: 'Terminar entre os 6 primeiros do campeonato' };
  if (rank <= 7) return { kind: 'position', target: 10, label: 'Terminar entre os 10 primeiros do campeonato' };
  void nTeams;
  void cat;
  return { kind: 'beatTeammate', target: 1, label: 'Superar o companheiro de equipe no campeonato' };
}

export function generateOffers(state: CareerState, forYear: number, cats?: CategoryId[]): Offer[] {
  const r = rngFor(state, 'offers' + forYear + state.news.length);
  const p = player(state);
  const value = playerValue(state);
  const currentCat = p.category === 'retired' ? 'kart' : p.category;
  let candidates: CategoryId[] = cats ?? [currentCat];
  if (!cats) {
    const up = nextCategory(currentCat);
    const finalPos = state.season.driverStandings.length ? sortStandings(state.season.driverStandings).findIndex((s) => s.id === p.id) + 1 : 99;
    if (up && (p.reputation >= CATEGORIES[up].promotionReputation || finalPos <= 2 || (finalPos <= 5 && p.reputation >= CATEGORIES[up].promotionReputation - 8))) candidates.push(up);
    // salto duplo para talentos excepcionais
    const up2 = up ? nextCategory(up) : null;
    if (up2 && p.reputation >= CATEGORIES[up2].promotionReputation + 6 && finalPos === 1) candidates.push(up2);
    if (finalPos > 15 && p.reputation < CATEGORIES[currentCat].promotionReputation + 5) candidates = [currentCat];
  }
  const offers: Offer[] = [];
  for (const cat of candidates) {
    const def = CATEGORIES[cat];
    const list = teamsOf(state, cat).sort((a, b) => b.reputation - a.reputation);
    const isUp = CATEGORY_ORDER.indexOf(cat) > CATEGORY_ORDER.indexOf(currentCat);
    const scaled = isUp ? value - 12 * (CATEGORY_ORDER.indexOf(cat) - CATEGORY_ORDER.indexOf(currentCat)) : value;
    for (const t of list) {
      if (state.contract && t.id === state.contract.teamId) continue;
      const need = t.reputation * 0.7 - 8 + def.tier * 6;
      const interest = scaled - need + r.gauss(0, 6);
      if (interest < -4) continue;
      const rank = teamRank(state, t);
      const teammates = t.driverIds.filter((id) => id !== p.id).map((id) => state.drivers[id]).filter(Boolean);
      const mateOverall = teammates.length ? Math.max(...teammates.map((d) => overall(d.attrs))) : 0;
      const status: Contract['status'] = overall(p.attrs) > mateOverall + 3 ? 'primeiro' : overall(p.attrs) < mateOverall - 3 ? 'segundo' : 'igual';
      const salaryBase = def.salaryRange[0] + (def.salaryRange[1] - def.salaryRange[0]) * clamp((t.budget / 100) * 0.6 + (value / 100) * 0.5, 0, 1);
      const years = cat === 'kart' ? 1 : r.pick([1, 2, 2, 3]);
      offers.push({
        id: `o${forYear}-${t.id}`,
        teamId: t.id,
        category: cat,
        salary: Math.round(salaryBase * r.range(0.85, 1.15)),
        years,
        startYear: forYear,
        endYear: forYear + years - 1,
        status,
        objective: objectiveFor(rank, list.length, cat),
        releaseClause: r.chance(0.4),
        message: offerMessage(t, rank, isUp, r),
        expiresYear: forYear,
      });
    }
  }
  // limita e garante variedade: melhores primeiro
  offers.sort((a, b) => state.teams[b.teamId].reputation + CATEGORIES[b.category].tier * 30 - (state.teams[a.teamId].reputation + CATEGORIES[a.category].tier * 30));
  let picked = offers.slice(0, 4);
  if (picked.length < 2) {
    // garante pelo menos duas portas abertas: equipes mais fracas da categoria
    const fallbackCat = candidates[0];
    const weak = teamsOf(state, fallbackCat).sort((a, b) => a.reputation - b.reputation);
    for (const t of weak) {
      if (picked.length >= 2) break;
      if (picked.some((o) => o.teamId === t.id) || (state.contract && t.id === state.contract.teamId)) continue;
      picked.push({
        id: `o${forYear}-${t.id}`,
        teamId: t.id,
        category: fallbackCat,
        salary: CATEGORIES[fallbackCat].salaryRange[0],
        years: 1,
        startYear: forYear,
        endYear: forYear,
        status: 'igual',
        objective: { kind: 'beatTeammate', target: 1, label: 'Superar o companheiro de equipe no campeonato' },
        releaseClause: true,
        message: `A ${t.name} oferece uma vaga para você mostrar serviço. Sem promessas, mas com espaço para crescer.`,
        expiresYear: forYear,
      });
    }
  }
  picked = picked.slice(0, 4);
  return picked;
}

function offerMessage(t: Team, rank: number, up: boolean, r: Rng) {
  const tops = [
    `A ${t.name} quer você para brigar pelo título. Estrutura de ponta e expectativa alta.`,
    `"Vimos seu potencial e queremos construir algo grande juntos", diz o chefe da ${t.name}.`,
  ];
  const mids = [
    `A ${t.name} aposta no seu desenvolvimento e promete um carro competitivo no meio do pelotão.`,
    `Projeto sólido: a ${t.name} quer um piloto capaz de pontuar com regularidade.`,
  ];
  const lows = [
    `A ${t.name} oferece uma oportunidade para mostrar seu talento. O carro não é dos melhores, mas a vaga é sua.`,
    `Equipe pequena, ambição grande: a ${t.name} vê em você o líder do projeto.`,
  ];
  const pre = up ? 'Promoção de categoria! ' : '';
  return pre + r.pick(rank <= 3 ? tops : rank <= 6 ? mids : lows);
}

export function acceptOffer(state: CareerState, offerId: string) {
  const offer = state.offers.find((o) => o.id === offerId);
  if (!offer) return;
  const p = player(state);
  const team = state.teams[offer.teamId];
  const prevTeam = p.teamId ? state.teams[p.teamId] : null;
  if (prevTeam) prevTeam.driverIds = prevTeam.driverIds.filter((id) => id !== p.id);
  // libera uma vaga na nova equipe
  if (!team.driverIds.includes(p.id)) {
    if (team.driverIds.length >= CATEGORIES[team.category].driversPerTeam) {
      const out = team.driverIds
        .map((id) => state.drivers[id])
        .sort((a, b) => overall(a.attrs) - overall(b.attrs))[0];
      team.driverIds = team.driverIds.filter((id) => id !== out.id);
      out.teamId = null;
      // quem perde a vaga tenta a equipe anterior do jogador
      if (prevTeam && prevTeam.category === out.category && prevTeam.driverIds.length < CATEGORIES[prevTeam.category].driversPerTeam) {
        prevTeam.driverIds.push(out.id);
        out.teamId = prevTeam.id;
      }
    }
    team.driverIds.push(p.id);
  }
  // completa a equipe anterior se ficou com vaga
  if (prevTeam && prevTeam.driverIds.length < CATEGORIES[prevTeam.category].driversPerTeam) fillSeat(state, prevTeam, rngFor(state, 'fill' + prevTeam.id));
  p.teamId = team.id;
  p.category = team.category;
  state.contract = {
    teamId: offer.teamId,
    category: offer.category,
    salary: offer.salary,
    years: offer.years,
    startYear: offer.startYear,
    endYear: offer.endYear,
    status: offer.status,
    objective: offer.objective,
    releaseClause: offer.releaseClause,
  };
  state.offers = [];
  state.warnings = 0;
  // número livre
  const nums = new Set(Object.values(state.drivers).filter((d) => d.category === team.category && d.id !== p.id && d.teamId).map((d) => d.number));
  while (nums.has(p.number)) p.number = (p.number % 98) + 2;
  if (!(state.season.category === team.category && state.season.year === state.year)) {
    const r = rngFor(state, 'season' + state.year + team.category);
    const existing = state.otherSeasons[team.category];
    state.season = existing && existing.year === state.year ? existing : createSeason(team.category, state.year, r);
    delete state.otherSeasons[team.category];
  }
  initStandings(state.season, state.teams, state.drivers);
  for (const c of CATEGORY_ORDER) {
    if (c === team.category) continue;
    const s = state.otherSeasons[c];
    if (!s || s.year !== state.year) {
      const ns = createSeason(c, state.year, rngFor(state, 'os' + c + state.year));
      state.otherSeasons[c] = ns;
    }
    initStandings(state.otherSeasons[c]!, state.teams, state.drivers);
  }
  state.phase = 'season';
  pushNews(state, {
    title: `${fullName(p)} assina com a ${team.name}`,
    body: `Contrato de ${offer.years} ${offer.years > 1 ? 'temporadas' : 'temporada'} na ${CATEGORIES[team.category].name}. Objetivo: ${offer.objective.label.toLowerCase()}.`,
    tone: 'mercado',
    category: team.category,
  });
}

function fillSeat(state: CareerState, team: Team, r: Rng) {
  const def = CATEGORIES[team.category];
  while (team.driverIds.length < def.driversPerTeam) {
    const pool = Object.values(state.drivers).filter((d) => !d.isPlayer && d.teamId === null && d.category === team.category && d.injuredRounds <= 0);
    pool.sort((a, b) => overall(b.attrs) + b.reputation * 0.3 - (overall(a.attrs) + a.reputation * 0.3));
    let d = pool[0];
    if (!d) {
      d = createAiDriver(r, team.category, state.year);
      state.drivers[d.id] = d;
    }
    d.teamId = team.id;
    team.driverIds.push(d.id);
  }
}

// ---------------- fim de semana ----------------

export function currentWeekend(state: CareerState): RaceWeekend | null {
  return state.season.rounds[state.season.currentRound] ?? null;
}

export function nextSession(w: RaceWeekend): SessionType | null {
  return w.sessions.find((s) => !w.results[s]) ?? null;
}

export function activeDrivers(state: CareerState, season: Season) {
  const out: { driver: Driver; team: Team }[] = [];
  for (const t of teamsOf(state, season.category)) {
    for (const id of t.driverIds) {
      const d = state.drivers[id];
      if (d && d.injuredRounds <= 0) out.push({ driver: d, team: t });
    }
  }
  return out;
}

// Ordem de largada para uma sessão (ids)
export function gridOrder(state: CareerState, season: Season, w: RaceWeekend, type: SessionType): string[] {
  const def = CATEGORIES[season.category];
  const present = activeDrivers(state, season).map((x) => x.driver.id);
  const byResult = (t: SessionType) => {
    const r = w.results[t];
    if (!r) return null;
    const ids = r.entries.map((e) => e.driverId).filter((id) => present.includes(id));
    for (const id of present) if (!ids.includes(id)) ids.push(id);
    return ids;
  };
  if (type === 'race') {
    if (season.category === 'kart') return byResult('heat') ?? byResult('qualifying') ?? present;
    return byResult('qualifying') ?? present;
  }
  if (type === 'heat') return byResult('qualifying') ?? present;
  if (type === 'sprint') {
    const q = byResult('qualifying') ?? present;
    const n = def.reverseGridTop;
    if (n > 0) return [...q.slice(0, n).reverse(), ...q.slice(n)];
    return q;
  }
  // treinos/classificação: ordem não importa
  return present;
}

export function simEntries(state: CareerState, season: Season, w: RaceWeekend, type: SessionType): SimEntry[] {
  const order = gridOrder(state, season, w, type);
  const all = activeDrivers(state, season);
  const map = new Map(all.map((x) => [x.driver.id, x]));
  return order
    .filter((id) => map.has(id))
    .map((id, i) => {
      const x = map.get(id)!;
      return { driver: x.driver, team: x.team, grid: i + 1, bonus: x.driver.isPlayer ? w.practiceBonus : 0 };
    });
}

export function simulateWeekendSession(state: CareerState, type: SessionType, seedSalt = '') {
  const w = currentWeekend(state);
  if (!w) return null;
  const idx = w.sessions.indexOf(type);
  const res = simulateSession({
    category: state.season.category,
    trackId: w.trackId,
    type,
    weather: w.weather[idx] ?? 'sol',
    entries: simEntries(state, state.season, w, type),
    seed: (state.seed ^ (state.year * 977 + w.round * 131 + idx * 17)) + seedSalt.length * 7919,
    playerId: state.playerId,
  });
  return res;
}

export function applySessionResult(state: CareerState, type: SessionType, result: SessionResult) {
  const w = currentWeekend(state);
  if (!w) return;
  w.results[type] = result;
  applyResultToSeason(state, state.season, w, type, result, true);
}

function applyResultToSeason(state: CareerState, season: Season, w: RaceWeekend, type: SessionType, result: SessionResult, isPlayerSeason: boolean) {
  const def = CATEGORIES[season.category];
  const p = player(state);
  if (type === 'qualifying') {
    const pole = result.entries[0];
    if (pole) {
      const d = state.drivers[pole.driverId];
      d.stats.poles++;
      if (def.polePoints) addPoints(season, pole.driverId, pole.teamId, def.polePoints, 99);
      if (isPlayerSeason && d.isPlayer) pushNews(state, { title: `Pole position para ${fullName(d)}!`, body: `Volta perfeita em ${TRACK_MAP[w.trackId].shortName}: ${fmt(pole.bestLap)}. Largada na frente de todos.`, tone: 'positivo' });
    }
    if (isPlayerSeason) {
      const mine = result.entries.find((e) => e.driverId === p.id);
      if (mine) {
        const mate = result.entries.find((e) => e.teamId === mine.teamId && e.driverId !== p.id);
        if (mate) updateH2H(state, mate.driverId, mine.position < mate.position);
      }
    }
    return;
  }
  if (type === 'practice') return;
  const isMain = type === 'race';
  for (const e of result.entries) {
    const d = state.drivers[e.driverId];
    if (!d) continue;
    d.stats.points += e.points;
    if (isMain) {
      d.stats.starts++;
      if (e.status === 'dnf') d.stats.dnfs++;
      if (e.status === 'ok' && e.position === 1) d.stats.wins++;
      if (e.status === 'ok' && e.position <= 3) d.stats.podiums++;
      if (e.fastestLap) d.stats.fastestLaps++;
    }
    addPoints(season, e.driverId, e.teamId, e.points, isMain && e.status === 'ok' ? e.position : 99);
  }
  if (isPlayerSeason) raceNews(state, w, type, result);
}

function addPoints(season: Season, driverId: string, teamId: string, pts: number, pos: number) {
  let s = season.driverStandings.find((x) => x.id === driverId);
  if (!s) {
    s = { id: driverId, points: 0, wins: 0, podiums: 0, best: 99 };
    season.driverStandings.push(s);
  }
  s.points += pts;
  if (pos === 1) s.wins++;
  if (pos <= 3) s.podiums++;
  s.best = Math.min(s.best, pos);
  let t = season.teamStandings.find((x) => x.id === teamId);
  if (!t) {
    t = { id: teamId, points: 0, wins: 0, podiums: 0, best: 99 };
    season.teamStandings.push(t);
  }
  t.points += pts;
  if (pos === 1) t.wins++;
  if (pos <= 3) t.podiums++;
  t.best = Math.min(t.best, pos);
}

function fmt(t: number | null | undefined) {
  if (!t) return '—';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return m ? `${m}:${s.toFixed(3).padStart(6, '0')}` : s.toFixed(3);
}

function raceNews(state: CareerState, w: RaceWeekend, type: SessionType, r: SessionResult) {
  const p = player(state);
  const mine = r.entries.find((e) => e.driverId === p.id);
  const winner = state.drivers[r.entries[0]?.driverId];
  const track = TRACK_MAP[w.trackId].shortName;
  const label = type === 'race' ? (state.season.category === 'kart' ? 'final' : 'corrida') : type === 'sprint' ? 'sprint' : 'bateria';
  if (!mine) return;
  if (mine.status === 'dnf') {
    pushNews(state, { title: `Abandono em ${track}`, body: `${fullName(p)} não completou a ${label} (${(mine.dnfReason ?? 'acidente').toLowerCase()}). ${type === 'race' ? 'Resultado amargo para a equipe.' : ''}`, tone: 'negativo' });
  } else if (mine.position === 1) {
    pushNews(state, {
      title: type === 'race' ? `VITÓRIA! ${fullName(p)} vence em ${track}` : `${fullName(p)} vence a ${label} em ${track}`,
      body: `Largando em ${mine.gridPosition ?? '?'}º, ${p.firstName} cruzou a linha na frente${mine.fastestLap ? ' e ainda marcou a volta mais rápida' : ''}. +${mine.points} pontos.`,
      tone: 'positivo',
    });
  } else if (mine.position <= 3 && type === 'race') {
    pushNews(state, { title: `Pódio em ${track}`, body: `${fullName(p)} termina em ${mine.position}º. ${winner ? `${fullName(winner)} venceu.` : ''}`, tone: 'positivo' });
  } else if (type === 'race') {
    const gained = (mine.gridPosition ?? mine.position) - mine.position;
    pushNews(state, {
      title: `${fullName(p)} termina em ${mine.position}º em ${track}`,
      body: `${gained > 2 ? `Corrida de recuperação: ganhou ${gained} posições. ` : gained < -2 ? `Perdeu ${-gained} posições ao longo da prova. ` : ''}${winner ? `Vitória de ${fullName(winner)}.` : ''}`,
      tone: mine.points > 0 ? 'neutro' : 'negativo',
    });
  }
}

// ---------------- rivalidades ----------------

function rivalOf(state: CareerState, id: string) {
  let r = state.rivals.find((x) => x.driverId === id);
  if (!r) {
    r = { driverId: id, intensity: 0, battles: 0, incidents: 0, headToHead: [0, 0] };
    state.rivals.push(r);
  }
  return r;
}

function updateH2H(state: CareerState, otherId: string, playerAhead: boolean) {
  const r = rivalOf(state, otherId);
  r.headToHead[playerAhead ? 0 : 1]++;
  r.intensity = Math.min(100, r.intensity + 2);
}

export function updateRivalries(state: CareerState, result: SessionResult) {
  const p = player(state);
  const mine = result.entries.find((e) => e.driverId === p.id);
  if (!mine) return;
  for (const e of result.entries) {
    if (e.driverId === p.id) continue;
    const close = Math.abs(e.position - mine.position) <= 2 && e.status === 'ok' && mine.status === 'ok';
    const incident = result.events.some((ev) => ev.kind === 'incident' && ev.driverIds?.includes(p.id) && ev.driverIds.includes(e.driverId));
    if (close || incident) {
      const r = rivalOf(state, e.driverId);
      r.battles += close ? 1 : 0;
      r.incidents += incident ? 1 : 0;
      r.intensity = Math.min(100, r.intensity + (close ? 5 : 0) + (incident ? 14 : 0));
      if (e.status === 'ok' && mine.status === 'ok') r.headToHead[mine.position < e.position ? 0 : 1]++;
      if (incident && r.incidents === 2) {
        const d = state.drivers[e.driverId];
        pushNews(state, { title: `Clima quente entre ${p.lastName} e ${d.lastName}`, body: `Mais um toque entre os dois. A rivalidade ganha força no paddock.`, tone: 'negativo' });
      }
    }
  }
  state.rivals = state.rivals.filter((r) => r.intensity > 3).sort((a, b) => b.intensity - a.intensity).slice(0, 8);
}

// ---------------- fim da etapa ----------------

export function completeRound(state: CareerState) {
  const w = currentWeekend(state);
  if (!w) return;
  w.completed = true;
  const p = player(state);
  const main = w.results.race;
  if (main) updateRivalries(state, main);
  developPlayerAfterRound(state, w);
  // lesões e recuperação da IA
  const r = rngFor(state, 'round' + state.year + w.round);
  for (const d of Object.values(state.drivers)) {
    if (d.injuredRounds > 0) d.injuredRounds--;
  }
  if (r.chance(0.06)) {
    const pool = activeDrivers(state, state.season).filter((x) => !x.driver.isPlayer);
    const x = r.pick(pool);
    if (x) {
      x.driver.injuredRounds = r.int(1, 2);
      const team = x.team;
      team.driverIds = team.driverIds.filter((id) => id !== x.driver.id);
      fillSeat(state, team, r);
      const sub = state.drivers[team.driverIds[team.driverIds.length - 1]];
      pushNews(state, { title: `${fullName(x.driver)} se machuca e fica fora`, body: `A ${team.name} chama ${fullName(sub)} como substituto nas próximas etapas.`, tone: 'negativo' });
      // o titular volta depois
      (x.driver as Driver & { returnTo?: string }).teamId = null;
    }
  }
  // decaimento das rivalidades
  for (const rv of state.rivals) rv.intensity = Math.max(0, rv.intensity - 1);
  // avanço das outras categorias
  state.season.currentRound++;
  const frac = state.season.currentRound / state.season.rounds.length;
  for (const c of CATEGORY_ORDER) {
    const s = state.otherSeasons[c];
    if (!s) continue;
    const target = Math.floor(frac * s.rounds.length + 1e-6);
    while (s.currentRound < target) simulateBackgroundRound(state, s);
  }
  // aviso de objetivo
  checkObjectiveMidseason(state);
  if (state.season.currentRound >= state.season.rounds.length) {
    endSeason(state);
  }
  void p;
}

function simulateBackgroundRound(state: CareerState, s: Season) {
  const w = s.rounds[s.currentRound];
  if (!w) return;
  for (const type of w.sessions) {
    if (type === 'practice') continue;
    const idx = w.sessions.indexOf(type);
    const res = simulateSession({
      category: s.category,
      trackId: w.trackId,
      type,
      weather: w.weather[idx] ?? 'sol',
      entries: simEntries(state, s, w, type),
      seed: state.seed ^ (s.year * 31 + w.round * 997 + idx * 13 + CATEGORY_ORDER.indexOf(s.category) * 7),
    });
    // guarda apenas o necessário para o grid e o histórico
    w.results[type] = { ...res, events: type === 'race' ? res.events.slice(-3) : [] };
    applyResultToSeason(state, s, w, type, res, false);
  }
  w.completed = true;
  s.currentRound++;
  // notícia ocasional da F1
  if (s.category === 'f1') {
    const win = w.results.race?.entries[0];
    if (win) {
      const d = state.drivers[win.driverId];
      pushNews(state, { title: `F1: ${fullName(d)} vence o ${w.name}`, body: `${state.teams[win.teamId]?.name ?? ''} comemora mais uma vitória na categoria máxima.`, tone: 'neutro', category: 'f1' });
    }
  }
}

function developPlayerAfterRound(state: CareerState, w: RaceWeekend) {
  const p = player(state);
  const n = state.season.driverStandings.length || 20;
  const race = w.results.race;
  const mine = race?.entries.find((e) => e.driverId === p.id);
  const team = p.teamId ? state.teams[p.teamId] : null;
  const rank = team ? teamRank(state, team) : 5;
  const expected = rank * 2 - 0.5; // posição esperada pela força do carro
  let perf = 0;
  if (mine) perf = mine.status === 'dnf' ? -0.5 : clamp((expected - mine.position) / n, -1, 1);
  const growth = (p.personality === 'determinado' ? 1.25 : 1) * (ageOf(p, state.year) < 24 ? 1 : 0.7);
  const keys = Object.keys(p.attrs) as (keyof Driver['attrs'])[];
  const focus = (w as RaceWeekend & { program?: string }).program;
  for (const k of keys) {
    const room = Math.max(0, p.potential - p.attrs[k]) / 100;
    const drove = Object.values(w.results).some((r) => r?.driven);
    let inc = (0.75 + Math.max(0, perf) * 1.6) * room * growth * (drove ? 1.3 : 1);
    if (focus === 'classificacao' && (k === 'qualifying' || k === 'pace')) inc *= 1.8;
    if (focus === 'corrida' && (k === 'consistency' || k === 'overtaking' || k === 'defending')) inc *= 1.6;
    if (w.weather.some((x) => x.startsWith('chuva')) && k === 'wet') inc *= 1.8;
    p.attrs[k] = clamp(Math.round((p.attrs[k] + inc) * 100) / 100, 1, 99);
  }
  // reputação
  const tierMul = 1 + CATEGORIES[state.season.category].tier * 0.35;
  let rep = 0;
  if (mine) {
    if (mine.status === 'ok' && mine.position === 1) rep += 3.2 * tierMul;
    else if (mine.status === 'ok' && mine.position <= 3) rep += 1.8 * tierMul;
    else if (mine.points > 0) rep += 0.6 * tierMul;
    rep += perf * 1.5;
  }
  const q = w.results.qualifying?.entries[0];
  if (q?.driverId === p.id) rep += 0.8;
  if (p.personality === 'carismatico') rep *= 1.25;
  p.reputation = clamp(Math.round((p.reputation + rep) * 10) / 10, 1, 99);
  p.morale = clamp(p.morale + perf * 10, 20, 100);
}

function standingPos(season: Season, id: string) {
  const sorted = sortStandings(season.driverStandings);
  return sorted.findIndex((s) => s.id === id) + 1;
}

export function objectiveStatus(state: CareerState): { met: boolean; text: string } {
  const c = state.contract;
  const p = player(state);
  if (!c) return { met: false, text: '' };
  const pos = standingPos(state.season, p.id);
  const mine = state.season.driverStandings.find((s) => s.id === p.id);
  switch (c.objective.kind) {
    case 'position':
      return { met: pos > 0 && pos <= c.objective.target, text: `${pos}º no campeonato (meta: top ${c.objective.target})` };
    case 'points':
      return { met: (mine?.points ?? 0) >= c.objective.target, text: `${mine?.points ?? 0} pts (meta: ${c.objective.target})` };
    case 'beatTeammate': {
      const team = state.teams[c.teamId];
      const mates = team.driverIds.filter((id) => id !== p.id);
      const mateBest = Math.min(...mates.map((id) => standingPos(state.season, id)).filter((x) => x > 0), 99);
      return { met: pos > 0 && pos < mateBest, text: pos < mateBest ? 'À frente do companheiro' : 'Atrás do companheiro' };
    }
    default:
      return { met: (mine?.wins ?? 0) >= c.objective.target, text: `${mine?.wins ?? 0} vitórias` };
  }
}

function checkObjectiveMidseason(state: CareerState) {
  const s = state.season;
  const frac = s.currentRound / s.rounds.length;
  if (frac < 0.5 || frac >= 1 || state.warnings >= 1) return;
  const st = objectiveStatus(state);
  if (!st.met) {
    state.warnings++;
    const team = state.contract ? state.teams[state.contract.teamId] : null;
    pushNews(state, { title: `Pressão na ${team?.name ?? 'equipe'}`, body: `A equipe espera mais. Situação atual: ${st.text}. O objetivo da temporada está em risco.`, tone: 'negativo' });
  }
}

// ---------------- fim de temporada ----------------

export interface SeasonSummary {
  position: number;
  points: number;
  champion: boolean;
  objectiveMet: boolean;
  objectiveText: string;
  fired: boolean;
  contractEnded: boolean;
}

export function endSeason(state: CareerState) {
  const p = player(state);
  const r = rngFor(state, 'end' + state.year);
  // campeões e histórico de todas as categorias
  const allSeasons: Season[] = [state.season, ...(Object.values(state.otherSeasons) as Season[])];
  for (const s of allSeasons) {
    const sorted = sortStandings(s.driverStandings);
    sorted.forEach((st, i) => {
      const d = state.drivers[st.id];
      if (!d) return;
      d.stats.seasons++;
      const team = d.teamId ? state.teams[d.teamId] : null;
      d.history.push({
        year: s.year,
        category: s.category,
        teamId: team?.id ?? '',
        teamName: team?.name ?? '—',
        position: i + 1,
        points: st.points,
        wins: st.wins,
        podiums: st.podiums,
        poles: 0,
        champion: i === 0,
      });
      if (i === 0) d.stats.titles++;
    });
    const champ = sorted[0];
    if (champ) {
      const d = state.drivers[champ.id];
      state.pastChampions.push({ year: s.year, category: s.category, driverId: champ.id, teamId: d?.teamId ?? '' });
      if (s === state.season) {
        pushNews(state, {
          title: d.isPlayer ? `CAMPEÃO! ${fullName(d)} conquista o título da ${CATEGORIES[s.category].shortName}` : `${fullName(d)} é campeão da ${CATEGORIES[s.category].shortName}`,
          body: `${champ.points} pontos, ${champ.wins} vitórias e ${champ.podiums} pódios na temporada ${s.year}.`,
          tone: d.isPlayer ? 'positivo' : 'neutro',
        });
      }
    }
  }
  // avaliação do jogador
  const pos = standingPos(state.season, p.id);
  const obj = objectiveStatus(state);
  const champion = pos === 1;
  p.reputation = clamp(p.reputation + (champion ? 14 : pos <= 3 ? 6 : 0) + (obj.met ? 4 : -5), 1, 99);
  const c = state.contract;
  let fired = false;
  const contractEnded = !c || c.endYear <= state.year;
  if (c && !contractEnded && !obj.met && r.chance(0.55)) fired = true;
  (state as CareerState & { lastSummary?: SeasonSummary }).lastSummary = {
    position: pos,
    points: state.season.driverStandings.find((s) => s.id === p.id)?.points ?? 0,
    champion,
    objectiveMet: obj.met,
    objectiveText: obj.text,
    fired,
    contractEnded,
  };
  if (fired && p.teamId) {
    const t = state.teams[p.teamId];
    t.driverIds = t.driverIds.filter((id) => id !== p.id);
  }
  if (fired) {
    pushNews(state, { title: `${state.teams[c!.teamId].name} rescinde com ${fullName(p)}`, body: `A equipe não ficou satisfeita com os resultados (${obj.text}). O piloto está livre no mercado.`, tone: 'negativo' });
  }
  // evolução e mercado da IA, carros e envelhecimento
  offseasonWorld(state, r);
  // propostas para o próximo ano
  state.phase = 'season-end';
  const nextYear = state.year + 1;
  state.offers = generateOffers(state, nextYear);
  const ren = renewOffer(state);
  if (ren) state.offers.unshift(ren);
  if (fired) {
    state.contract = null;
    p.teamId = null;
  }
}

function offseasonWorld(state: CareerState, r: Rng) {
  const year = state.year + 1;
  const drivers = Object.values(state.drivers).filter((d) => !d.isPlayer && d.category !== 'retired');
  // evolução por idade
  for (const d of drivers) {
    const age = year - d.birthYear;
    for (const k of Object.keys(d.attrs) as (keyof Driver['attrs'])[]) {
      let delta: number;
      if (age < 23) delta = Math.max(0, (d.potential - d.attrs[k]) * r.range(0.08, 0.2));
      else if (age < 30) delta = r.range(-1, 2);
      else if (age < 34) delta = r.range(-2.5, 0.5);
      else delta = r.range(-4, -0.5);
      d.attrs[k] = clamp(Math.round(d.attrs[k] + delta), 15, 99);
    }
  }
  // reputação pelo resultado
  const seasons: Season[] = [state.season, ...(Object.values(state.otherSeasons) as Season[])];
  const finalPos = new Map<string, { cat: CategoryId; pos: number }>();
  for (const s of seasons) sortStandings(s.driverStandings).forEach((st, i) => finalPos.set(st.id, { cat: s.category, pos: i + 1 }));
  for (const d of drivers) {
    const fp = finalPos.get(d.id);
    if (fp) d.reputation = clamp(Math.round(d.reputation * 0.85 + (21 - fp.pos) * 0.9 + CATEGORIES[fp.cat].tier * 4), 1, 99);
  }
  // aposentadorias
  for (const d of drivers) {
    const age = year - d.birthYear;
    const cat = d.category as CategoryId;
    const maxAge = CATEGORIES[cat].ageRange[1];
    let retire = false;
    if (cat === 'f1' && age > 33) retire = r.chance((age - 33) * 0.18);
    else if (cat !== 'f1' && age > maxAge + 2) retire = r.chance(0.6);
    if (retire) {
      if (d.teamId) {
        const t = state.teams[d.teamId];
        t.driverIds = t.driverIds.filter((id) => id !== d.id);
      }
      d.teamId = null;
      d.category = 'retired';
      if (cat === 'f1' && d.stats.wins > 3) pushNews(state, { title: `${fullName(d)} anuncia aposentadoria`, body: `Encerra a carreira com ${d.stats.wins} vitórias e ${d.stats.titles} títulos.`, tone: 'neutro', category: 'f1' });
    }
  }
  // promoções: top da categoria inferior sobe; piores da superior saem
  for (let ci = CATEGORY_ORDER.length - 2; ci >= 0; ci--) {
    const low = CATEGORY_ORDER[ci];
    const high = CATEGORY_ORDER[ci + 1];
    const lowSeason = seasons.find((s) => s.category === low);
    if (!lowSeason) continue;
    const top = sortStandings(lowSeason.driverStandings)
      .slice(0, 4)
      .map((s) => state.drivers[s.id])
      .filter((d) => d && !d.isPlayer && d.category === low);
    const highTeams = teamsOf(state, high);
    // abre vagas: piores pilotos da categoria superior
    const highDrivers = highTeams.flatMap((t) => t.driverIds.map((id) => state.drivers[id])).filter((d) => d && !d.isPlayer);
    highDrivers.sort((a, b) => overall(a.attrs) + a.reputation * 0.4 - (overall(b.attrs) + b.reputation * 0.4));
    const outCount = Math.min(top.length, 3);
    for (let k = 0; k < outCount; k++) {
      const d = highDrivers[k];
      if (!d || !d.teamId) continue;
      const t = state.teams[d.teamId];
      t.driverIds = t.driverIds.filter((id) => id !== d.id);
      d.teamId = null;
    }
    for (const d of top.slice(0, 3)) {
      if (d.teamId) {
        const t = state.teams[d.teamId];
        t.driverIds = t.driverIds.filter((id) => id !== d.id);
      }
      d.teamId = null;
      d.category = high;
      if (high === 'f1') pushNews(state, { title: `${fullName(d)} chega à Fórmula 1`, body: `Depois de brilhar na ${CATEGORIES[low].shortName}, o piloto ganha sua chance na categoria máxima.`, tone: 'mercado', category: 'f1' });
    }
  }
  // trocas de equipe dentro da categoria (alguns pilotos bons vão para equipes melhores)
  for (const cat of CATEGORY_ORDER) {
    const ts = teamsOf(state, cat);
    for (const t of ts) {
      for (const id of [...t.driverIds]) {
        const d = state.drivers[id];
        if (!d || d.isPlayer) continue;
        if (r.chance(0.18)) {
          t.driverIds = t.driverIds.filter((x) => x !== id);
          d.teamId = null;
        }
      }
    }
  }
  // novatos
  for (let k = 0; k < 8; k++) {
    const d = createAiDriver(r, 'kart', year, { mean: CATEGORIES.kart.attrRange[0] + r.range(-4, 14) });
    d.birthYear = year - r.int(13, 15);
    state.drivers[d.id] = d;
  }
  // preenche vagas (melhores equipes escolhem primeiro)
  for (const cat of CATEGORY_ORDER) {
    const ts = teamsOf(state, cat).sort((a, b) => b.reputation - a.reputation);
    for (const t of ts) fillSeatSmart(state, t, r);
  }
  // evolução dos carros
  for (const t of Object.values(state.teams)) {
    const st = seasons.find((s) => s.category === t.category);
    const tp = st ? sortStandings(st.teamStandings).findIndex((x) => x.id === t.id) + 1 : 5;
    const dev = (t.budget - 50) / 25 + (6 - tp) * 0.25;
    for (const k of Object.keys(t.car) as (keyof Team['car'])[]) {
      t.car[k] = clamp(Math.round(t.car[k] * 0.9 + (42 + t.reputation * 0.44) * 0.1 + dev + r.gauss(0, 3)), 25, 99);
    }
    t.reputation = clamp(Math.round(t.reputation * 0.9 + (100 - tp * 9) * 0.1), 5, 99);
  }
  // remove aposentados antigos para manter o save leve
  for (const d of Object.values(state.drivers)) {
    if (d.category === 'retired' && d.stats.wins === 0 && d.stats.titles === 0 && !state.rivals.some((rv) => rv.driverId === d.id)) delete state.drivers[d.id];
  }
}

function fillSeatSmart(state: CareerState, team: Team, r: Rng) {
  const def = CATEGORIES[team.category];
  while (team.driverIds.length < def.driversPerTeam) {
    const pool = Object.values(state.drivers).filter((d) => !d.isPlayer && d.teamId === null && d.category === team.category);
    // equipes fortes preferem pilotos fortes; equipes fracas aceitam novatos
    pool.sort((a, b) => overall(b.attrs) + b.reputation * 0.3 + r.range(0, 6) - (overall(a.attrs) + a.reputation * 0.3));
    let d = pool[0];
    if (!d) {
      // sobe alguém da categoria inferior ou cria um novo piloto
      const lowIdx = CATEGORY_ORDER.indexOf(team.category) - 1;
      const lowFree = lowIdx >= 0 ? Object.values(state.drivers).filter((x) => !x.isPlayer && x.category === CATEGORY_ORDER[lowIdx] && x.teamId === null) : [];
      d = lowFree.sort((a, b) => overall(b.attrs) - overall(a.attrs))[0];
      if (d) d.category = team.category;
      else {
        d = createAiDriver(r, team.category, state.year + 1);
        state.drivers[d.id] = d;
      }
    }
    d.teamId = team.id;
    team.driverIds.push(d.id);
  }
}

export function startNextSeason(state: CareerState, offerId: string | 'stay') {
  const p = player(state);
  state.year++;
  if (offerId !== 'stay') {
    state.season = { ...state.season, year: -1 };
    // garante que o jogador não ocupe vaga antiga
    acceptOfferNewYear(state, offerId);
  } else {
    // permanece na equipe atual
    const team = state.teams[p.teamId!];
    if (!team.driverIds.includes(p.id)) team.driverIds.push(p.id);
    // remove excesso de pilotos se houver
    const def = CATEGORIES[team.category];
    while (team.driverIds.length > def.driversPerTeam) {
      const out = team.driverIds.find((id) => id !== p.id)!;
      team.driverIds = team.driverIds.filter((id) => id !== out);
      state.drivers[out].teamId = null;
    }
    setupSeasons(state, team.category);
    state.phase = 'season';
    state.offers = [];
    state.warnings = 0;
  }
  // ajusta pilotos fora de equipe para as vagas que sobraram
  for (const cat of CATEGORY_ORDER) for (const t of teamsOf(state, cat)) fillSeat(state, t, rngFor(state, 'fill2' + t.id + state.year));
  for (const s of [state.season, ...(Object.values(state.otherSeasons) as Season[])]) initStandings(s, state.teams, state.drivers);
  pushNews(state, { title: `Começa a temporada ${state.year}`, body: `${fullName(p)} inicia o ano na ${CATEGORIES[state.season.category].name} pela ${state.teams[p.teamId!].name}.`, tone: 'neutro' });
}

function setupSeasons(state: CareerState, playerCat: CategoryId) {
  const r = rngFor(state, 'seasons' + state.year);
  state.season = createSeason(playerCat, state.year, r);
  state.otherSeasons = {};
  for (const c of CATEGORY_ORDER) if (c !== playerCat) state.otherSeasons[c] = createSeason(c, state.year, r);
}

function acceptOfferNewYear(state: CareerState, offerId: string) {
  const offer = state.offers.find((o) => o.id === offerId);
  if (!offer) return;
  setupSeasons(state, offer.category);
  // acceptOffer cria as classificações e o contrato
  state.phase = 'offers';
  acceptOffer(state, offerId);
}

export function canStay(state: CareerState) {
  const c = state.contract;
  const p = player(state);
  return !!c && !!p.teamId && c.endYear > state.year;
}

export function renewOffer(state: CareerState): Offer | null {
  // equipe atual oferece renovação se o objetivo foi cumprido
  const c = state.contract;
  const p = player(state);
  if (!c || !p.teamId) return null;
  const sum = (state as CareerState & { lastSummary?: SeasonSummary }).lastSummary;
  if (!sum || sum.fired || !sum.contractEnded || !sum.objectiveMet) return null;
  const team = state.teams[c.teamId];
  return {
    id: `renew-${state.year + 1}`,
    teamId: team.id,
    category: team.category,
    salary: Math.round(c.salary * 1.2 + 5),
    years: 2,
    startYear: state.year + 1,
    endYear: state.year + 2,
    status: c.status === 'segundo' ? 'igual' : 'primeiro',
    objective: c.objective,
    releaseClause: true,
    message: `A ${team.name} quer renovar: "Você cumpriu o que prometemos juntos. Vamos por mais."`,
    expiresYear: state.year + 1,
  };
}

export { emptyStats };
