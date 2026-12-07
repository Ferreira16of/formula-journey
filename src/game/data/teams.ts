import type { CategoryId } from '../types';

export interface TeamTemplate {
  name: string;
  short: string;
  nat: string;
  primary: string;
  secondary: string;
  accent: string;
  tier: number; // 0 (fraca) a 1 (forte)
  founded: number;
  drivers?: RealDriver[]; // dupla real (grid da F1 2026)
}

export interface RealDriver {
  first: string;
  last: string;
  nat: string;
  number: number;
  born: number;
  skill: number; // 0-1 dentro da faixa de atributos da categoria
}

const d = (first: string, last: string, nat: string, number: number, born: number, skill: number): RealDriver => ({ first, last, nat, number, born, skill });

export const TEAM_TEMPLATES: Record<CategoryId, TeamTemplate[]> = {
  kart: [
    { name: 'Tecnosprint Racing', short: 'TKR', nat: 'IT', primary: '#d7192a', secondary: '#ffffff', accent: '#111111', tier: 0.95, founded: 1994 },
    { name: 'Velocità Kart Team', short: 'VKT', nat: 'IT', primary: '#0b8f3a', secondary: '#ffffff', accent: '#d7192a', tier: 0.88, founded: 1999 },
    { name: 'Wardley Motorsport', short: 'WMS', nat: 'GB', primary: '#13235b', secondary: '#f2b705', accent: '#ffffff', tier: 0.8, founded: 2003 },
    { name: 'Granja Kart Clube', short: 'GKC', nat: 'BR', primary: '#ffcc00', secondary: '#007a3d', accent: '#002776', tier: 0.72, founded: 2008 },
    { name: 'Nordic Kart Academy', short: 'NKA', nat: 'SE', primary: '#1c75bc', secondary: '#ffd200', accent: '#ffffff', tier: 0.66, founded: 2011 },
    { name: 'Rapide Compétition', short: 'RPC', nat: 'FR', primary: '#00a3e0', secondary: '#ffffff', accent: '#ef4135', tier: 0.58, founded: 2006 },
    { name: 'Hartwig Kartsport', short: 'HKS', nat: 'DE', primary: '#2b2b2b', secondary: '#ff6a00', accent: '#ffffff', tier: 0.5, founded: 2014 },
    { name: 'Sol Naciente Karting', short: 'SNK', nat: 'JP', primary: '#ffffff', secondary: '#c8102e', accent: '#111111', tier: 0.42, founded: 2017 },
    { name: 'Pampa Kart', short: 'PMK', nat: 'AR', primary: '#74acdf', secondary: '#ffffff', accent: '#2b2b2b', tier: 0.34, founded: 2015 },
    { name: 'Garagem 27', short: 'G27', nat: 'PT', primary: '#6b2fbf', secondary: '#ffffff', accent: '#ffcc00', tier: 0.25, founded: 2020 },
  ],
  f4: [
    { name: 'Aurora Junior Team', short: 'AJT', nat: 'IT', primary: '#c8102e', secondary: '#ffffff', accent: '#111111', tier: 0.95, founded: 2004 },
    { name: 'Halden Racing', short: 'HAL', nat: 'GB', primary: '#0a1f44', secondary: '#00b2ff', accent: '#ffffff', tier: 0.88, founded: 2009 },
    { name: 'Van Rijn Sport', short: 'VAS', nat: 'NL', primary: '#ff7a00', secondary: '#111111', accent: '#ffffff', tier: 0.8, founded: 2001 },
    { name: 'Rossetti Corse', short: 'ROS', nat: 'IT', primary: '#f5f5f5', secondary: '#d7192a', accent: '#0b8f3a', tier: 0.72, founded: 2012 },
    { name: 'Equipe Tropical', short: 'TRP', nat: 'BR', primary: '#00a651', secondary: '#ffde00', accent: '#002776', tier: 0.65, founded: 2015 },
    { name: 'Lindström Motorsport', short: 'LMS', nat: 'SE', primary: '#004b87', secondary: '#ffcd00', accent: '#ffffff', tier: 0.58, founded: 2016 },
    { name: 'Kessler GP', short: 'KGP', nat: 'DE', primary: '#3a3f47', secondary: '#c6ff00', accent: '#111111', tier: 0.5, founded: 2013 },
    { name: 'Matsuda Racing', short: 'MTR', nat: 'JP', primary: '#ffffff', secondary: '#e60012', accent: '#1d1d1d', tier: 0.43, founded: 2018 },
    { name: 'Costa Brava Racing', short: 'CBR', nat: 'ES', primary: '#ffb300', secondary: '#b5121b', accent: '#ffffff', tier: 0.35, founded: 2019 },
    { name: 'Southern Cross Motorsport', short: 'SCM', nat: 'AU', primary: '#00205b', secondary: '#ffcd00', accent: '#e4002b', tier: 0.28, founded: 2021 },
  ],
  f3: [
    { name: 'Precisione Racing', short: 'PRE', nat: 'IT', primary: '#c8102e', secondary: '#111111', accent: '#ffffff', tier: 0.95, founded: 1997 },
    { name: 'Arrowhead Racing', short: 'ARH', nat: 'IT', primary: '#0a2a66', secondary: '#c0c0c0', accent: '#00b2ff', tier: 0.86, founded: 2006 },
    { name: 'Fenwick Grand Prix', short: 'FGP', nat: 'GB', primary: '#1d4d2b', secondary: '#f2c14e', accent: '#ffffff', tier: 0.8, founded: 2002 },
    { name: 'Atelier Sud', short: 'ATS', nat: 'FR', primary: '#111111', secondary: '#ffffff', accent: '#ef4135', tier: 0.74, founded: 2005 },
    { name: 'Pulse Motorsport', short: 'PLS', nat: 'GB', primary: '#e6e6e6', secondary: '#7b2cbf', accent: '#111111', tier: 0.66, founded: 2015 },
    { name: 'Oranje Racing', short: 'ORJ', nat: 'NL', primary: '#ff6600', secondary: '#0a1f44', accent: '#ffffff', tier: 0.58, founded: 2009 },
    { name: 'Iberia Racing', short: 'CIB', nat: 'ES', primary: '#d50032', secondary: '#ffc72c', accent: '#ffffff', tier: 0.5, founded: 2011 },
    { name: 'Alpenrot Racing', short: 'ALR', nat: 'CH', primary: '#d52b1e', secondary: '#ffffff', accent: '#333333', tier: 0.42, founded: 2008 },
    { name: 'Kiwi Speed', short: 'RKW', nat: 'NZ', primary: '#0b0b0b', secondary: '#00c2a8', accent: '#ffffff', tier: 0.34, founded: 2019 },
    { name: 'Van Horn Racing', short: 'VHR', nat: 'BE', primary: '#fdda24', secondary: '#111111', accent: '#ef3340', tier: 0.26, founded: 2020 },
  ],
  f2: [
    { name: 'Primo Racing', short: 'PRI', nat: 'IT', primary: '#b3001b', secondary: '#f2f2f2', accent: '#111111', tier: 0.95, founded: 1995 },
    { name: 'Maestro Racing', short: 'MAE', nat: 'GB', primary: '#111111', secondary: '#d4af37', accent: '#ffffff', tier: 0.88, founded: 2003 },
    { name: 'Caledon Dynamics', short: 'CDY', nat: 'GB', primary: '#0057b8', secondary: '#ffffff', accent: '#ffd100', tier: 0.82, founded: 1999 },
    { name: 'Invernia Sport', short: 'INV', nat: 'FR', primary: '#00205b', secondary: '#ffffff', accent: '#c8102e', tier: 0.74, founded: 2007 },
    { name: 'Lumière Sport', short: 'LUM', nat: 'FR', primary: '#00a3e0', secondary: '#0b0b0b', accent: '#ffffff', tier: 0.66, founded: 2001 },
    { name: 'Highmark Grand Prix', short: 'HMK', nat: 'GB', primary: '#ffffff', secondary: '#5b2a86', accent: '#111111', tier: 0.58, founded: 2016 },
    { name: 'Rodriguez Motorsport', short: 'RDZ', nat: 'MX', primary: '#006847', secondary: '#ffffff', accent: '#ce1126', tier: 0.5, founded: 2014 },
    { name: 'Blu Mare Racing', short: 'TBL', nat: 'IT', primary: '#1d3c8f', secondary: '#9fa6ad', accent: '#ffffff', tier: 0.42, founded: 2010 },
    { name: 'Van Leeuwen GP', short: 'VLG', nat: 'NL', primary: '#ff7f00', secondary: '#ffffff', accent: '#0a1f44', tier: 0.34, founded: 2018 },
    { name: 'Phoenix Grand Prix', short: 'PHX', nat: 'US', primary: '#d62828', secondary: '#f77f00', accent: '#003049', tier: 0.26, founded: 2021 },
  ],
  f1: [
    // Grid de 2026. Jogo de fã sem afiliação: nomes usados só como referência.
    { name: 'McLaren', short: 'MCL', nat: 'GB', primary: '#ff8000', secondary: '#111111', accent: '#47c7fc', tier: 0.95, founded: 1963, drivers: [d('Lando', 'Norris', 'GB', 1, 1999, 0.95), d('Oscar', 'Piastri', 'AU', 81, 2001, 0.92)] },
    { name: 'Mercedes', short: 'MER', nat: 'DE', primary: '#c6c6c6', secondary: '#00d7b6', accent: '#111111', tier: 0.97, founded: 1954, drivers: [d('George', 'Russell', 'GB', 63, 1998, 0.92), d('Kimi', 'Antonelli', 'IT', 12, 2006, 0.84)] },
    { name: 'Ferrari', short: 'FER', nat: 'IT', primary: '#e8002d', secondary: '#ffeb00', accent: '#111111', tier: 0.93, founded: 1950, drivers: [d('Charles', 'Leclerc', 'MC', 16, 1997, 0.93), d('Lewis', 'Hamilton', 'GB', 44, 1985, 0.9)] },
    { name: 'Red Bull Racing', short: 'RBR', nat: 'AT', primary: '#1b2a5c', secondary: '#e8002d', accent: '#ffcc00', tier: 0.88, founded: 2005, drivers: [d('Max', 'Verstappen', 'NL', 3, 1997, 0.99), d('Isack', 'Hadjar', 'FR', 6, 2004, 0.82)] },
    { name: 'Williams', short: 'WIL', nat: 'GB', primary: '#1868db', secondary: '#041e42', accent: '#ffffff', tier: 0.64, founded: 1977, drivers: [d('Carlos', 'Sainz', 'ES', 55, 1994, 0.87), d('Alexander', 'Albon', 'TH', 23, 1996, 0.84)] },
    { name: 'Racing Bulls', short: 'RB', nat: 'IT', primary: '#f4f4f4', secondary: '#6692ff', accent: '#e8002d', tier: 0.56, founded: 1985, drivers: [d('Liam', 'Lawson', 'NZ', 30, 2002, 0.78), d('Arvid', 'Lindblad', 'GB', 41, 2007, 0.74)] },
    { name: 'Aston Martin', short: 'AMR', nat: 'GB', primary: '#04674f', secondary: '#cedc00', accent: '#ffffff', tier: 0.58, founded: 2021, drivers: [d('Fernando', 'Alonso', 'ES', 14, 1981, 0.89), d('Lance', 'Stroll', 'CA', 18, 1998, 0.72)] },
    { name: 'Haas', short: 'HAA', nat: 'US', primary: '#e6e6e6', secondary: '#111111', accent: '#e10600', tier: 0.5, founded: 2016, drivers: [d('Esteban', 'Ocon', 'FR', 31, 1996, 0.8), d('Oliver', 'Bearman', 'GB', 87, 2005, 0.8)] },
    { name: 'Audi', short: 'AUD', nat: 'DE', primary: '#d9d9d9', secondary: '#1a1a1a', accent: '#ff2b2b', tier: 0.48, founded: 2026, drivers: [d('Nico', 'Hülkenberg', 'DE', 27, 1987, 0.81), d('Gabriel', 'Bortoleto', 'BR', 5, 2004, 0.79)] },
    { name: 'Alpine', short: 'ALP', nat: 'FR', primary: '#0093cc', secondary: '#ff87bc', accent: '#ffffff', tier: 0.46, founded: 1977, drivers: [d('Pierre', 'Gasly', 'FR', 10, 1996, 0.83), d('Franco', 'Colapinto', 'AR', 43, 2003, 0.73)] },
    { name: 'Cadillac', short: 'CAD', nat: 'US', primary: '#141414', secondary: '#ffffff', accent: '#c8a24a', tier: 0.34, founded: 2026, drivers: [d('Sergio', 'Pérez', 'MX', 11, 1990, 0.8), d('Valtteri', 'Bottas', 'FI', 77, 1989, 0.8)] },
  ],
};
