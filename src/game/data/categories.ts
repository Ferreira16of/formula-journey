import type { CategoryId, SessionType } from '../types';

// Parâmetros físicos do veículo (usados pela corrida 3D e pelo modelo de volta simulado).
export interface VehicleSpec {
  kind: 'kart' | 'formula';
  mass: number; // kg com piloto
  wheelbase: number; // m
  frontWeight: number; // fração estática no eixo dianteiro
  cgHeight: number; // m
  trackWidth: number; // m
  wheelRadius: number; // m
  frontWheelRadius: number;
  tireMu: number; // coeficiente de atrito de pico
  peakSlip: number; // rad, ângulo de deriva de pico
  loadSensitivity: number; // perda de mu por carga
  powerKw: number;
  peakRpm: number;
  maxRpm: number;
  idleRpm: number;
  gears: number[]; // relação total (marcha*diferencial)
  cdA: number;
  clA: number;
  aeroBalance: number; // fração do downforce na dianteira
  brakeForce: number; // N totais máximos
  brakeBias: number; // fração na dianteira
  maxSteer: number; // rad
  rollingResistance: number;
  fuelCapacity: number; // kg
  fuelPerKm: number; // kg/km
  cylinders: number; // para o som
  length: number;
  width: number;
}

export interface CategoryDef {
  id: CategoryId;
  name: string;
  shortName: string;
  tier: number;
  gridTeams: number;
  driversPerTeam: number;
  rounds: number;
  sessions: SessionType[];
  sprintEvery: number; // 1 = todo fim de semana, 0 = nunca, n = a cada n etapas
  racePoints: number[];
  sprintPoints: number[];
  heatPoints: number[];
  polePoints: number;
  fastestLapPoints: number;
  reverseGridTop: number; // inversão do grid da sprint
  raceKm: number;
  sprintKm: number;
  heatKm: number;
  qualifyingMinutes: number;
  practiceMinutes: number;
  pitStopMandatory: boolean;
  ageRange: [number, number];
  attrRange: [number, number]; // atributos médios dos pilotos IA
  salaryRange: [number, number]; // mil por temporada
  promotionReputation: number; // reputação mínima para propostas desta categoria
  spec: VehicleSpec;
  teamSpread: number; // diferença de desempenho entre equipes (0-1)
  trackPool: string[];
  accent: string;
}

function gearsFor(topSpeedKmh: number, firstGearKmh: number, count: number, maxRpm: number, wheelR: number): number[] {
  // relação total = (rpm em rad/s * raio) / velocidade
  const omega = (maxRpm * 2 * Math.PI) / 60;
  const top = (omega * wheelR) / (topSpeedKmh / 3.6);
  const first = (omega * wheelR) / (firstGearKmh / 3.6);
  if (count === 1) return [top];
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    // progressão com marchas mais próximas no topo
    const k = Math.pow(t, 0.85);
    out.push(first * Math.pow(top / first, k));
  }
  return out;
}

const KART_SPEC: VehicleSpec = {
  kind: 'kart',
  mass: 160,
  wheelbase: 1.05,
  frontWeight: 0.42,
  cgHeight: 0.24,
  trackWidth: 1.2,
  wheelRadius: 0.14,
  frontWheelRadius: 0.13,
  tireMu: 1.55,
  peakSlip: 0.105,
  loadSensitivity: 0.08,
  powerKw: 22,
  peakRpm: 13800,
  maxRpm: 16000,
  idleRpm: 3000,
  gears: gearsFor(121, 121, 1, 16000, 0.14),
  cdA: 0.72,
  clA: 0,
  aeroBalance: 0.5,
  brakeForce: 2500,
  brakeBias: 0.58,
  maxSteer: 0.42,
  rollingResistance: 0.022,
  fuelCapacity: 8,
  fuelPerKm: 0.18,
  cylinders: 1,
  length: 1.85,
  width: 1.35,
};

const F4_SPEC: VehicleSpec = {
  kind: 'formula',
  mass: 575,
  wheelbase: 2.75,
  frontWeight: 0.44,
  cgHeight: 0.3,
  trackWidth: 1.5,
  wheelRadius: 0.3,
  frontWheelRadius: 0.29,
  tireMu: 1.55,
  peakSlip: 0.115,
  loadSensitivity: 0.09,
  powerKw: 121,
  peakRpm: 6800,
  maxRpm: 7400,
  idleRpm: 1800,
  gears: gearsFor(232, 82, 6, 7400, 0.3),
  cdA: 0.74,
  clA: 1.7,
  aeroBalance: 0.42,
  brakeForce: 16000,
  brakeBias: 0.58,
  maxSteer: 0.32,
  rollingResistance: 0.015,
  fuelCapacity: 40,
  fuelPerKm: 0.22,
  cylinders: 4,
  length: 4.2,
  width: 1.75,
};

const F3_SPEC: VehicleSpec = {
  ...F4_SPEC,
  mass: 680,
  wheelbase: 2.9,
  tireMu: 1.62,
  powerKw: 280,
  peakRpm: 7600,
  maxRpm: 8000,
  gears: gearsFor(278, 95, 6, 8000, 0.31),
  wheelRadius: 0.31,
  frontWheelRadius: 0.3,
  cdA: 0.94,
  clA: 3.1,
  brakeForce: 24000,
  fuelCapacity: 70,
  fuelPerKm: 0.34,
  cylinders: 6,
  length: 4.95,
  width: 1.85,
};

const F2_SPEC: VehicleSpec = {
  ...F3_SPEC,
  mass: 795,
  wheelbase: 3.1,
  tireMu: 1.68,
  powerKw: 455,
  peakRpm: 8300,
  maxRpm: 8750,
  gears: gearsFor(318, 105, 6, 8750, 0.33),
  wheelRadius: 0.33,
  frontWheelRadius: 0.32,
  cdA: 1.02,
  clA: 4.1,
  brakeForce: 30000,
  fuelCapacity: 110,
  fuelPerKm: 0.48,
  length: 5.22,
  width: 1.9,
};

const F1_SPEC: VehicleSpec = {
  ...F2_SPEC,
  mass: 800,
  wheelbase: 3.6,
  frontWeight: 0.45,
  cgHeight: 0.27,
  trackWidth: 1.6,
  tireMu: 1.78,
  peakSlip: 0.1,
  powerKw: 735,
  peakRpm: 11500,
  maxRpm: 12500,
  gears: gearsFor(352, 110, 8, 12500, 0.36),
  wheelRadius: 0.36,
  frontWheelRadius: 0.36,
  cdA: 1.08,
  clA: 5.4,
  aeroBalance: 0.43,
  brakeForce: 36000,
  fuelCapacity: 110,
  fuelPerKm: 0.33,
  cylinders: 6,
  length: 5.6,
  width: 2.0,
};

export const KART_TRACKS = ['granja', 'pinhal', 'vale-azul'];
export const CIRCUIT_TRACKS = ['serra-verde', 'porto-alto', 'costa-dourada', 'lago-negro', 'monte-claro', 'cidade-baixa'];

export const CATEGORIES: Record<CategoryId, CategoryDef> = {
  kart: {
    id: 'kart',
    name: 'Campeonato Continental de Kart',
    shortName: 'Kart',
    tier: 0,
    gridTeams: 10,
    driversPerTeam: 2,
    rounds: 6,
    sessions: ['practice', 'qualifying', 'heat', 'race'],
    sprintEvery: 0,
    racePoints: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
    sprintPoints: [],
    heatPoints: [8, 7, 6, 5, 4, 3, 2, 1],
    polePoints: 0,
    fastestLapPoints: 0,
    reverseGridTop: 0,
    raceKm: 18,
    sprintKm: 0,
    heatKm: 8,
    qualifyingMinutes: 8,
    practiceMinutes: 10,
    pitStopMandatory: false,
    ageRange: [13, 17],
    attrRange: [30, 62],
    salaryRange: [0, 25],
    promotionReputation: 0,
    spec: KART_SPEC,
    teamSpread: 0.012,
    trackPool: KART_TRACKS,
    accent: '#ffb000',
  },
  f4: {
    id: 'f4',
    name: 'Fórmula 4 Continental',
    shortName: 'F4',
    tier: 1,
    gridTeams: 10,
    driversPerTeam: 2,
    rounds: 6,
    sessions: ['practice', 'qualifying', 'sprint', 'race'],
    sprintEvery: 1,
    racePoints: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
    sprintPoints: [10, 8, 6, 5, 4, 3, 2, 1],
    heatPoints: [],
    polePoints: 0,
    fastestLapPoints: 1,
    reverseGridTop: 8,
    raceKm: 75,
    sprintKm: 45,
    heatKm: 0,
    qualifyingMinutes: 15,
    practiceMinutes: 25,
    pitStopMandatory: false,
    ageRange: [15, 19],
    attrRange: [42, 68],
    salaryRange: [10, 60],
    promotionReputation: 22,
    spec: F4_SPEC,
    teamSpread: 0.014,
    trackPool: CIRCUIT_TRACKS,
    accent: '#22c3ff',
  },
  f3: {
    id: 'f3',
    name: 'Fórmula 3 Internacional',
    shortName: 'F3',
    tier: 2,
    gridTeams: 10,
    driversPerTeam: 2,
    rounds: 6,
    sessions: ['practice', 'qualifying', 'sprint', 'race'],
    sprintEvery: 1,
    racePoints: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
    sprintPoints: [10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
    heatPoints: [],
    polePoints: 2,
    fastestLapPoints: 1,
    reverseGridTop: 12,
    raceKm: 110,
    sprintKm: 75,
    heatKm: 0,
    qualifyingMinutes: 30,
    practiceMinutes: 45,
    pitStopMandatory: false,
    ageRange: [17, 22],
    attrRange: [52, 74],
    salaryRange: [40, 180],
    promotionReputation: 40,
    spec: F3_SPEC,
    teamSpread: 0.016,
    trackPool: CIRCUIT_TRACKS,
    accent: '#c06bff',
  },
  f2: {
    id: 'f2',
    name: 'Fórmula 2 Internacional',
    shortName: 'F2',
    tier: 3,
    gridTeams: 10,
    driversPerTeam: 2,
    rounds: 8,
    sessions: ['practice', 'qualifying', 'sprint', 'race'],
    sprintEvery: 1,
    racePoints: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
    sprintPoints: [10, 8, 6, 5, 4, 3, 2, 1],
    heatPoints: [],
    polePoints: 2,
    fastestLapPoints: 1,
    reverseGridTop: 10,
    raceKm: 170,
    sprintKm: 120,
    heatKm: 0,
    qualifyingMinutes: 30,
    practiceMinutes: 45,
    pitStopMandatory: true,
    ageRange: [19, 25],
    attrRange: [60, 80],
    salaryRange: [120, 600],
    promotionReputation: 58,
    spec: F2_SPEC,
    teamSpread: 0.015,
    trackPool: CIRCUIT_TRACKS,
    accent: '#3dffa2',
  },
  f1: {
    id: 'f1',
    name: 'Fórmula 1 Mundial',
    shortName: 'F1',
    tier: 4,
    gridTeams: 11,
    driversPerTeam: 2,
    rounds: 12,
    sessions: ['practice', 'qualifying', 'race'],
    sprintEvery: 3,
    racePoints: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
    sprintPoints: [8, 7, 6, 5, 4, 3, 2, 1],
    heatPoints: [],
    polePoints: 0,
    fastestLapPoints: 0,
    reverseGridTop: 0,
    raceKm: 305,
    sprintKm: 100,
    heatKm: 0,
    qualifyingMinutes: 45,
    practiceMinutes: 60,
    pitStopMandatory: true,
    ageRange: [20, 38],
    attrRange: [68, 92],
    salaryRange: [1000, 40000],
    promotionReputation: 72,
    spec: F1_SPEC,
    teamSpread: 0.025,
    trackPool: CIRCUIT_TRACKS,
    accent: '#ff3b1f',
  },
};

export function sessionsForRound(cat: CategoryDef, round: number): SessionType[] {
  if (cat.id === 'f1') {
    const sprint = cat.sprintEvery > 0 && round % cat.sprintEvery === 2;
    return sprint ? ['practice', 'qualifying', 'sprint', 'race'] : ['practice', 'qualifying', 'race'];
  }
  return cat.sessions;
}

export function nextCategory(id: CategoryId): CategoryId | null {
  const order: CategoryId[] = ['kart', 'f4', 'f3', 'f2', 'f1'];
  const i = order.indexOf(id);
  return i >= 0 && i < order.length - 1 ? order[i + 1] : null;
}
