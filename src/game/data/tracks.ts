// Circuitos originais de Formula Journey.
// O traçado é desenhado em unidades livres e escalado para o comprimento alvo.

export type SceneryTheme = 'tropical' | 'temperado' | 'montanha' | 'costa' | 'cidade' | 'lago';

export interface TrackDef {
  id: string;
  name: string;
  shortName: string;
  city: string;
  country: string;
  kind: 'kart' | 'circuit';
  length: number; // m
  width: number; // m
  points: ([number, number] | [number, number, number])[]; // x, y, raio opcional da curva (m)
  elevation?: number[]; // m por ponto de controle
  rainChance: number;
  temperature: number;
  theme: SceneryTheme;
  description: string;
  traits: { velocidade: number; tecnica: number; ultrapassagem: number; desgaste: number };
  clockwise?: boolean;
  radii?: Record<number, number>; // raio (m) de curvas específicas, pelo índice do ponto
  startFrac?: number;
}

export const TRACKS: TrackDef[] = [
  {
    id: 'granja',
    name: 'Kartódromo da Granja',
    shortName: 'Granja',
    city: 'Granja Viana',
    country: 'BR',
    kind: 'kart',
    length: 1150,
    width: 8.5,
    points: [
      [0, 0], [60, 0], [100, 0], [118, 8], [122, 25], [110, 38], [90, 40], [75, 48], [72, 62], [85, 74],
      [105, 78], [120, 90], [118, 108], [100, 115], [70, 112], [50, 100], [38, 85], [20, 82], [5, 92],
      [-10, 100], [-28, 95], [-35, 78], [-30, 60], [-15, 50], [-20, 35], [-35, 25], [-38, 10], [-25, 0],
    ],
    elevation: [0, 0, 0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 4.5, 4, 3.5, 3, 2.5, 2.5, 3, 3, 2.5, 2, 1.5, 1, 1, 0.5, 0.2, 0],
    rainChance: 0.22,
    temperature: 26,
    theme: 'tropical',
    description: 'Traçado clássico e travado, onde a tração na saída das curvas define a volta.',
    traits: { velocidade: 2, tecnica: 4, ultrapassagem: 3, desgaste: 3 },
  },
  {
    id: 'pinhal',
    name: 'Circuito Internacional do Pinhal',
    shortName: 'Pinhal',
    city: 'Pinhal',
    country: 'IT',
    kind: 'kart',
    length: 1200,
    width: 9,
    points: [
      [0, 0], [70, 0], [95, 6], [105, 22], [98, 40], [80, 48], [60, 45], [45, 52], [40, 70], [52, 86],
      [75, 92], [100, 96], [120, 110], [118, 130], [95, 140], [60, 138], [30, 128], [10, 112], [-5, 95],
      [-25, 88], [-40, 72], [-38, 50], [-25, 38], [-30, 20], [-22, 5],
    ],
    rainChance: 0.18,
    temperature: 22,
    theme: 'temperado',
    description: 'Rápido e fluido. Curvas de raio longo exigem confiança e precisão na tangência.',
    traits: { velocidade: 4, tecnica: 3, ultrapassagem: 3, desgaste: 2 },
  },
  {
    id: 'vale-azul',
    name: 'Kartódromo Vale Azul',
    shortName: 'Vale Azul',
    city: 'Lonato',
    country: 'ES',
    kind: 'kart',
    length: 1100,
    width: 8.5,
    points: [
      [0, 0], [50, 0], [90, -4], [110, 10], [112, 30], [95, 45], [70, 40], [50, 30], [30, 35], [22, 55],
      [35, 72], [60, 78], [80, 90], [78, 110], [55, 120], [25, 115], [0, 100], [-15, 80], [-35, 70],
      [-45, 50], [-35, 30], [-40, 12], [-25, 2],
    ],
    elevation: [0, 0, 0.5, 1.5, 3, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 7.5, 7, 6, 5, 4, 3, 2, 1.2, 0.5, 0.1],
    rainChance: 0.3,
    temperature: 18,
    theme: 'montanha',
    description: 'Subidas e descidas em um vale. Frenagens em declive pegam muita gente desprevenida.',
    traits: { velocidade: 3, tecnica: 4, ultrapassagem: 2, desgaste: 3 },
  },
  {
    id: 'serra-verde',
    name: 'Autódromo da Serra Verde',
    shortName: 'Serra Verde',
    city: 'São Paulo',
    country: 'BR',
    kind: 'circuit',
    length: 4300,
    width: 13,
    points: [
      [-200, 30, 120], [650, 0, 28], [600, 120, 35], [720, 260, 60], [700, 420, 22], [520, 380, 45], [430, 470, 30], [250, 480, 80], [120, 360, 25], [220, 230, 30], [60, 170, 35], [-80, 260, 40], [-260, 300, 30], [-330, 120, 90],
    ],
    elevation: [0, -8, -14, -18, -16, -12, -10, -6, -8, -12, -10, -6, -2, 0],
    rainChance: 0.35,
    temperature: 25,
    theme: 'tropical',
    description: 'Anti-horário, com grandes variações de altura e uma reta longa em subida até a linha de chegada.',
    traits: { velocidade: 4, tecnica: 4, ultrapassagem: 5, desgaste: 4 },
  },
  {
    id: 'porto-alto',
    name: 'Circuito de Porto Alto',
    shortName: 'Porto Alto',
    city: 'Porto Alto',
    country: 'IT',
    kind: 'circuit',
    length: 5300,
    width: 13,
    points: [
      [-250, -20, 150], [700, 0, 18], [760, -30, 18], [1000, -60, 120], [1080, -300, 20], [1060, -350, 20], [1000, -520, 45], [880, -600, 55], [500, -640], [200, -620, 18], [150, -580, 30], [60, -590, 40], [-350, -560, 160],
    ],
    rainChance: 0.2,
    temperature: 24,
    theme: 'temperado',
    description: 'O templo da velocidade: retas enormes, freadas fortes e pouco downforce.',
    traits: { velocidade: 5, tecnica: 2, ultrapassagem: 5, desgaste: 2 },
  },
  {
    id: 'costa-dourada',
    name: 'Circuito da Costa Dourada',
    shortName: 'Costa Dourada',
    city: 'Marbella',
    country: 'ES',
    kind: 'circuit',
    length: 4200,
    width: 12.5,
    points: [
      [-250, -30, 70], [650, 0, 32], [680, -110, 45], [800, -260, 150], [650, -420, 35], [380, -440, 30], [300, -330, 24], [120, -330, 24], [40, -460, 60], [-200, -470, 30], [-260, -300, 26], [-300, -150, 60],
    ],
    rainChance: 0.12,
    temperature: 29,
    theme: 'costa',
    description: 'À beira-mar, com curvas médias e muito calor: castiga os pneus traseiros.',
    traits: { velocidade: 3, tecnica: 4, ultrapassagem: 3, desgaste: 5 },
  },
  {
    id: 'lago-negro',
    name: 'Circuito Lago Negro',
    shortName: 'Lago Negro',
    city: 'Hockenrode',
    country: 'DE',
    kind: 'circuit',
    length: 4000,
    width: 12,
    points: [
      [-150, 20, 30], [550, 0, 20], [480, 140, 35], [520, 300, 28], [380, 380, 22], [300, 250, 30], [150, 260, 25], [160, 420, 40], [-80, 460, 20], [-100, 300, 35], [-260, 220, 28], [-280, 60, 45],
    ],
    rainChance: 0.4,
    temperature: 17,
    theme: 'lago',
    description: 'Técnico e estreito, cercado por um lago. A chuva aparece sem avisar.',
    traits: { velocidade: 2, tecnica: 5, ultrapassagem: 2, desgaste: 3 },
  },
  {
    id: 'monte-claro',
    name: 'Circuito de Monte Claro',
    shortName: 'Monte Claro',
    city: 'Stavelot',
    country: 'BE',
    kind: 'circuit',
    length: 6200,
    width: 13,
    points: [
      [-150, -20, 45], [350, 0, 16], [200, -120, 50], [240, -260, 70], [900, -650, 35], [800, -800, 25], [1000, -1000, 90], [600, -1150, 40], [400, -1050, 120], [100, -900, 28], [0, -600, 200], [-80, -250, 14], [-60, -200, 14],
    ],
    elevation: [0, 4, -6, -14, 4, 8, 14, 20, 22, 16, 8, 2, 0],
    rainChance: 0.45,
    temperature: 16,
    theme: 'montanha',
    description: 'Longo, rápido e montanhoso. A subida depois da primeira curva é lendária.',
    traits: { velocidade: 5, tecnica: 4, ultrapassagem: 4, desgaste: 3 },
  },
  {
    id: 'cidade-baixa',
    name: 'Circuito Urbano Cidade Baixa',
    shortName: 'Cidade Baixa',
    city: 'Porto',
    country: 'PT',
    kind: 'circuit',
    length: 3400,
    width: 11,
    points: [
      [-60, 0, 18], [400, 0, 16], [400, -150, 18], [550, -150, 16], [550, -380, 20], [300, -380, 14], [300, -470, 14], [50, -470, 18], [50, -300, 16], [-150, -300, 20], [-150, -100, 40],
    ],
    rainChance: 0.25,
    temperature: 21,
    theme: 'cidade',
    description: 'Muros por todos os lados e curvas de 90 graus. Errar custa a corrida.',
    traits: { velocidade: 2, tecnica: 5, ultrapassagem: 1, desgaste: 2 },
  },
];

export const TRACK_MAP: Record<string, TrackDef> = Object.fromEntries(TRACKS.map((t) => [t.id, t]));
