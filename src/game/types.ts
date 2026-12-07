// Tipos centrais do mundo de Formula Journey.

export type CategoryId = 'kart' | 'f4' | 'f3' | 'f2' | 'f1';

export const CATEGORY_ORDER: CategoryId[] = ['kart', 'f4', 'f3', 'f2', 'f1'];

export interface DriverAttributes {
  pace: number; // velocidade pura
  overtaking: number;
  consistency: number;
  wet: number;
  defending: number;
  qualifying: number;
}

export type AttrKey = keyof DriverAttributes;

export const ATTR_LABELS: Record<AttrKey, string> = {
  pace: 'Velocidade',
  overtaking: 'Ultrapassagem',
  consistency: 'Consistência',
  wet: 'Pista molhada',
  defending: 'Defesa',
  qualifying: 'Classificação',
};

export type Personality = 'agressivo' | 'calculista' | 'carismatico' | 'frio' | 'determinado';
export type DrivingStyle = 'atacante' | 'tecnico' | 'consistente' | 'chuva' | 'classificador';

export interface Appearance {
  helmetPrimary: string;
  helmetSecondary: string;
  helmetPattern: 'faixa' | 'estrela' | 'chamas' | 'divisao' | 'liso';
  visor: string;
  suit: string;
  skin: string;
}

export interface CareerStats {
  starts: number;
  wins: number;
  podiums: number;
  poles: number;
  fastestLaps: number;
  points: number;
  dnfs: number;
  titles: number;
  seasons: number;
}

export interface SeasonRecord {
  year: number;
  category: CategoryId;
  teamId: string;
  teamName: string;
  position: number;
  points: number;
  wins: number;
  podiums: number;
  poles: number;
  champion: boolean;
}

export interface Driver {
  id: string;
  firstName: string;
  lastName: string;
  nationality: string; // código do país
  birthYear: number;
  number: number;
  attrs: DriverAttributes;
  potential: number; // teto médio de atributos
  reputation: number; // 0-100
  personality: Personality;
  style: DrivingStyle;
  appearance: Appearance;
  category: CategoryId | 'retired';
  teamId: string | null;
  isPlayer: boolean;
  stats: CareerStats;
  history: SeasonRecord[];
  injuredRounds: number;
  morale: number; // 0-100
}

export interface CarRatings {
  topSpeed: number; // 0-100 relativo à categoria
  aero: number;
  acceleration: number;
  braking: number;
  stability: number;
  cornering: number;
  reliability: number;
}

export const CAR_LABELS: Record<keyof CarRatings, string> = {
  topSpeed: 'Velocidade máx.',
  aero: 'Aerodinâmica',
  acceleration: 'Aceleração',
  braking: 'Frenagem',
  stability: 'Estabilidade',
  cornering: 'Curvas',
  reliability: 'Confiabilidade',
};

export interface Team {
  id: string;
  name: string;
  shortName: string;
  category: CategoryId;
  nationality: string;
  primary: string;
  secondary: string;
  accent: string;
  car: CarRatings;
  reputation: number; // 0-100
  budget: number; // 0-100 capacidade de desenvolvimento
  driverIds: string[];
  founded: number;
}

export type ObjectiveKind = 'position' | 'points' | 'beatTeammate' | 'podiums' | 'wins';

export interface Objective {
  kind: ObjectiveKind;
  target: number;
  label: string;
}

export interface Contract {
  teamId: string;
  category: CategoryId;
  salary: number; // por temporada, em milhares
  years: number;
  startYear: number;
  endYear: number;
  status: 'primeiro' | 'segundo' | 'igual';
  objective: Objective;
  releaseClause: boolean;
}

export interface Offer extends Contract {
  id: string;
  message: string;
  expiresYear: number;
}

export type SessionType = 'practice' | 'qualifying' | 'sprint' | 'race' | 'heat';

export const SESSION_LABELS: Record<SessionType, string> = {
  practice: 'Treino livre',
  qualifying: 'Classificação',
  heat: 'Bateria classificatória',
  sprint: 'Corrida sprint',
  race: 'Corrida principal',
};

export type Weather = 'sol' | 'nublado' | 'chuva-leve' | 'chuva-forte';

export const WEATHER_LABELS: Record<Weather, string> = {
  sol: 'Ensolarado',
  nublado: 'Nublado',
  'chuva-leve': 'Chuva leve',
  'chuva-forte': 'Chuva forte',
};

export type EntryStatus = 'ok' | 'dnf' | 'dsq' | 'dns';

export interface SessionEntry {
  driverId: string;
  teamId: string;
  position: number;
  bestLap: number | null; // segundos
  totalTime: number | null; // segundos (corrida)
  laps: number;
  status: EntryStatus;
  dnfReason?: string;
  penalties: number; // segundos
  pitStops: number;
  points: number;
  fastestLap: boolean;
  gridPosition?: number;
}

export interface SessionResult {
  type: SessionType;
  weather: Weather;
  entries: SessionEntry[];
  driven: boolean; // pilotada pelo jogador em 3D
  events: RaceEvent[];
}

export interface RaceEvent {
  lap: number;
  kind:
    | 'overtake'
    | 'incident'
    | 'dnf'
    | 'pit'
    | 'safety-car'
    | 'vsc'
    | 'red-flag'
    | 'penalty'
    | 'fastest-lap'
    | 'weather'
    | 'info';
  text: string;
  driverIds?: string[];
}

export interface RaceWeekend {
  round: number;
  trackId: string;
  name: string;
  sessions: SessionType[];
  weather: Weather[]; // previsão por sessão
  results: Partial<Record<SessionType, SessionResult>>;
  completed: boolean;
  practiceBonus: number; // bônus de setup vindo do treino (0-1)
}

export interface Standing {
  id: string;
  points: number;
  wins: number;
  podiums: number;
  best: number;
}

export interface Season {
  year: number;
  category: CategoryId;
  rounds: RaceWeekend[];
  currentRound: number;
  driverStandings: Standing[];
  teamStandings: Standing[];
}

export interface NewsItem {
  id: string;
  year: number;
  round: number;
  category: CategoryId;
  title: string;
  body: string;
  tone: 'positivo' | 'negativo' | 'neutro' | 'mercado';
}

export interface Rivalry {
  driverId: string;
  intensity: number; // 0-100
  battles: number;
  incidents: number;
  headToHead: [number, number]; // jogador, rival
}

export interface Settings {
  difficulty: number; // 50-110
  raceLength: 'curta' | 'media' | 'completa';
  abs: boolean;
  tractionControl: boolean;
  racingLine: 'desligada' | 'curvas' | 'completa';
  brakeAssist: boolean;
  autoGearbox: boolean;
  steeringAssist: boolean;
  graphics: 'baixo' | 'medio' | 'alto' | 'ultra';
  soundOn: boolean;
  masterVolume: number;
  engineVolume: number;
  effectsVolume: number; // pneus, batidas, zebras, câmbio, bipes
  ambienceVolume: number; // vento, chuva, torcida
  uiVolume: number; // sons dos menus
  padDeadzone: number; // zona morta do analógico (0-0.25)
  padLinearity: number; // 1 = linear, maior = mais suave no centro
  padSaturation: number; // fração do curso para chegar ao esterço total
  triggerDeadzone: number; // zona morta dos gatilhos
  vibration: boolean;
  units: 'kmh' | 'mph';
  camera: CameraMode;
}

export type CameraMode = 'perseguicao' | 'perseguicao-longe' | 'cockpit' | 'capo' | 'tv';

export interface CareerState {
  version: number;
  slot: number;
  createdAt: number;
  seed: number;
  year: number;
  playerId: string;
  drivers: Record<string, Driver>;
  teams: Record<string, Team>;
  contract: Contract | null;
  offers: Offer[];
  season: Season;
  otherSeasons: Partial<Record<CategoryId, Season>>;
  news: NewsItem[];
  rivals: Rivalry[];
  phase: 'offers' | 'season' | 'season-end';
  money: number;
  pastChampions: { year: number; category: CategoryId; driverId: string; teamId: string }[];
  warnings: number;
}
