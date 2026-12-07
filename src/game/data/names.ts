// Países, bandeiras simplificadas e nomes fictícios por nacionalidade.

export interface Country {
  code: string;
  name: string;
  adj: string;
  flag: { type: 'h' | 'v' | 'nordic' | 'circle' | 'diamond' | 'cross' | 'stripes' | 'canton'; colors: string[] };
}

export const COUNTRIES: Country[] = [
  { code: 'BR', name: 'Brasil', adj: 'brasileiro', flag: { type: 'diamond', colors: ['#009c3b', '#ffdf00', '#002776'] } },
  { code: 'AR', name: 'Argentina', adj: 'argentino', flag: { type: 'h', colors: ['#74acdf', '#ffffff', '#74acdf'] } },
  { code: 'PT', name: 'Portugal', adj: 'português', flag: { type: 'v', colors: ['#006600', '#ff0000', '#ff0000'] } },
  { code: 'ES', name: 'Espanha', adj: 'espanhol', flag: { type: 'h', colors: ['#aa151b', '#f1bf00', '#f1bf00', '#aa151b'] } },
  { code: 'IT', name: 'Itália', adj: 'italiano', flag: { type: 'v', colors: ['#009246', '#ffffff', '#ce2b37'] } },
  { code: 'FR', name: 'França', adj: 'francês', flag: { type: 'v', colors: ['#0055a4', '#ffffff', '#ef4135'] } },
  { code: 'DE', name: 'Alemanha', adj: 'alemão', flag: { type: 'h', colors: ['#000000', '#dd0000', '#ffce00'] } },
  { code: 'GB', name: 'Reino Unido', adj: 'britânico', flag: { type: 'cross', colors: ['#012169', '#ffffff', '#c8102e'] } },
  { code: 'NL', name: 'Holanda', adj: 'holandês', flag: { type: 'h', colors: ['#ae1c28', '#ffffff', '#21468b'] } },
  { code: 'BE', name: 'Bélgica', adj: 'belga', flag: { type: 'v', colors: ['#000000', '#fdda24', '#ef3340'] } },
  { code: 'FI', name: 'Finlândia', adj: 'finlandês', flag: { type: 'nordic', colors: ['#ffffff', '#002f6c'] } },
  { code: 'SE', name: 'Suécia', adj: 'sueco', flag: { type: 'nordic', colors: ['#006aa7', '#fecc00'] } },
  { code: 'DK', name: 'Dinamarca', adj: 'dinamarquês', flag: { type: 'nordic', colors: ['#c8102e', '#ffffff'] } },
  { code: 'MX', name: 'México', adj: 'mexicano', flag: { type: 'v', colors: ['#006847', '#ffffff', '#ce1126'] } },
  { code: 'US', name: 'Estados Unidos', adj: 'americano', flag: { type: 'canton', colors: ['#b22234', '#ffffff', '#3c3b6e'] } },
  { code: 'CA', name: 'Canadá', adj: 'canadense', flag: { type: 'v', colors: ['#d52b1e', '#ffffff', '#d52b1e'] } },
  { code: 'JP', name: 'Japão', adj: 'japonês', flag: { type: 'circle', colors: ['#ffffff', '#bc002d'] } },
  { code: 'CN', name: 'China', adj: 'chinês', flag: { type: 'h', colors: ['#de2910', '#de2910'] } },
  { code: 'AU', name: 'Austrália', adj: 'australiano', flag: { type: 'canton', colors: ['#00008b', '#00008b', '#ffffff'] } },
  { code: 'NZ', name: 'Nova Zelândia', adj: 'neozelandês', flag: { type: 'canton', colors: ['#00247d', '#00247d', '#cc142b'] } },
  { code: 'AT', name: 'Áustria', adj: 'austríaco', flag: { type: 'h', colors: ['#ed2939', '#ffffff', '#ed2939'] } },
  { code: 'CH', name: 'Suíça', adj: 'suíço', flag: { type: 'cross', colors: ['#d52b1e', '#ffffff', '#d52b1e'] } },
  { code: 'PL', name: 'Polônia', adj: 'polonês', flag: { type: 'h', colors: ['#ffffff', '#dc143c'] } },
  { code: 'CO', name: 'Colômbia', adj: 'colombiano', flag: { type: 'h', colors: ['#fcd116', '#fcd116', '#003893', '#ce1126'] } },
  { code: 'CL', name: 'Chile', adj: 'chileno', flag: { type: 'h', colors: ['#ffffff', '#d52b1e'] } },
  { code: 'UY', name: 'Uruguai', adj: 'uruguaio', flag: { type: 'stripes', colors: ['#ffffff', '#0038a8'] } },
  { code: 'IE', name: 'Irlanda', adj: 'irlandês', flag: { type: 'v', colors: ['#169b62', '#ffffff', '#ff883e'] } },
  { code: 'NO', name: 'Noruega', adj: 'norueguês', flag: { type: 'nordic', colors: ['#ba0c2f', '#00205b'] } },
  { code: 'IN', name: 'Índia', adj: 'indiano', flag: { type: 'h', colors: ['#ff9933', '#ffffff', '#138808'] } },
  { code: 'MC', name: 'Mônaco', adj: 'monegasco', flag: { type: 'h', colors: ['#ce1126', '#ffffff'] } },
  { code: 'TH', name: 'Tailândia', adj: 'tailandês', flag: { type: 'h', colors: ['#a51931', '#f4f5f8', '#2d2a4a', '#2d2a4a', '#f4f5f8', '#a51931'] } },
  { code: 'ZA', name: 'África do Sul', adj: 'sul-africano', flag: { type: 'h', colors: ['#de3831', '#ffffff', '#007a4d', '#ffffff', '#002395'] } },
];

export const COUNTRY_MAP: Record<string, Country> = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]));

const FIRST: Record<string, string[]> = {
  BR: ['Lucas', 'Gabriel', 'Rafael', 'Pedro', 'Felipe', 'Thiago', 'Matheus', 'Bruno', 'Caio', 'Enzo', 'Igor', 'Rodrigo', 'Vitor', 'Henrique', 'Murilo', 'Davi'],
  AR: ['Franco', 'Santiago', 'Nicolás', 'Tomás', 'Joaquín', 'Facundo', 'Agustín', 'Ignacio'],
  PT: ['Duarte', 'Tiago', 'Rodrigo', 'Afonso', 'Gonçalo', 'Martim', 'Rui', 'Nuno'],
  ES: ['Pablo', 'Álvaro', 'Sergio', 'Javier', 'Daniel', 'Marc', 'Pau', 'Hugo', 'Adrián'],
  IT: ['Marco', 'Luca', 'Alessandro', 'Lorenzo', 'Matteo', 'Andrea', 'Giorgio', 'Riccardo', 'Davide', 'Leonardo'],
  FR: ['Théo', 'Hugo', 'Louis', 'Arthur', 'Pierre', 'Victor', 'Jules', 'Antoine', 'Maxime', 'Clément'],
  DE: ['Lukas', 'Jonas', 'Felix', 'Maximilian', 'Leon', 'Niklas', 'Tim', 'Moritz', 'Paul', 'Finn'],
  GB: ['Oliver', 'Harry', 'George', 'James', 'Jack', 'Charlie', 'Alfie', 'Thomas', 'William', 'Callum', 'Archie'],
  NL: ['Daan', 'Sem', 'Luuk', 'Thijs', 'Bram', 'Jesse', 'Ruben', 'Lars'],
  BE: ['Arno', 'Wout', 'Lander', 'Jules', 'Robin', 'Senne'],
  FI: ['Eetu', 'Aleksi', 'Juho', 'Veeti', 'Onni', 'Kalle'],
  SE: ['Elias', 'Oskar', 'Viktor', 'Axel', 'Linus', 'Hugo'],
  DK: ['Magnus', 'Frederik', 'Mads', 'Emil', 'Rasmus', 'Kasper'],
  MX: ['Diego', 'Emiliano', 'Sebastián', 'Patricio', 'Rodrigo', 'Andrés'],
  US: ['Logan', 'Tyler', 'Mason', 'Hunter', 'Cole', 'Ryan', 'Jake', 'Blake'],
  CA: ['Liam', 'Nathan', 'Owen', 'Ethan', 'Noah', 'Dylan'],
  JP: ['Haruto', 'Ren', 'Sota', 'Yuto', 'Kaito', 'Riku', 'Takumi'],
  CN: ['Wei', 'Hao', 'Jun', 'Yifan', 'Zihan', 'Bo'],
  AU: ['Jack', 'Lachlan', 'Cooper', 'Mitchell', 'Riley', 'Bailey'],
  NZ: ['Hamish', 'Liam', 'Finn', 'Ollie', 'Brodie'],
  AT: ['Florian', 'Lukas', 'Fabian', 'Tobias', 'Stefan'],
  CH: ['Nico', 'Gian', 'Loris', 'Yannick', 'Noé'],
  PL: ['Kacper', 'Jakub', 'Mateusz', 'Szymon', 'Filip'],
  CO: ['Juan', 'Andrés', 'Mateo', 'Samuel', 'Esteban'],
  CL: ['Benjamín', 'Vicente', 'Matías', 'Maximiliano'],
  UY: ['Bruno', 'Federico', 'Gonzalo', 'Rodrigo'],
  IE: ['Cian', 'Conor', 'Seán', 'Oisín', 'Darragh'],
  NO: ['Sander', 'Henrik', 'Jakob', 'Aksel', 'Sindre'],
  IN: ['Arjun', 'Rohan', 'Kabir', 'Vihaan', 'Aarav'],
  ZA: ['Ruan', 'Jason', 'Keagan', 'Ethan', 'Thabo'],
};

const LAST: Record<string, string[]> = {
  BR: ['Moraes', 'Vasconcelos', 'Prado', 'Teixeira', 'Barreto', 'Castanho', 'Siqueira', 'Lacerda', 'Toledo', 'Brandão', 'Furtado', 'Amaral', 'Seixas', 'Quintela'],
  AR: ['Echeverría', 'Ruiz Díaz', 'Pereyra', 'Sosa', 'Bustos', 'Medina', 'Aguirre'],
  PT: ['Albuquerque', 'Magalhães', 'Sequeira', 'Valente', 'Carvalhal', 'Pinheiro'],
  ES: ['Navarro', 'Ortega', 'Molina', 'Iglesias', 'Cabrera', 'Serrano', 'Vidal', 'Prieto'],
  IT: ['Bertolini', 'Galli', 'Ferraresi', 'Santoro', 'Benedetti', 'Marchetti', 'Rinaldi', 'Colombo', 'Fontana'],
  FR: ['Lefèvre', 'Garnier', 'Moreau', 'Rousseau', 'Fournier', 'Chevalier', 'Gauthier', 'Perrin'],
  DE: ['Hartmann', 'Brandt', 'Vogel', 'Krüger', 'Lindner', 'Schreiber', 'Wolff', 'Engel'],
  GB: ['Whitmore', 'Ashford', 'Pennington', 'Carrick', 'Holloway', 'Langley', 'Fairburn', 'Kingsley', 'Thorne'],
  NL: ['de Vries', 'van Dijk', 'Bakker', 'Visser', 'Jansen', 'van der Berg'],
  BE: ['Peeters', 'Claes', 'Wouters', 'Maes', 'Lambrecht'],
  FI: ['Virtanen', 'Lahtinen', 'Heikkinen', 'Nieminen', 'Salonen'],
  SE: ['Lindqvist', 'Sandberg', 'Ekström', 'Holm', 'Berglund'],
  DK: ['Kjær', 'Lund', 'Dahl', 'Sørensen', 'Holst'],
  MX: ['Villarreal', 'Cárdenas', 'Treviño', 'Salazar', 'Montoya'],
  US: ['Whitaker', 'Harmon', 'Brooks', 'Callahan', 'Reeves', 'Donovan'],
  CA: ['Tremblay', 'Gagnon', 'MacKenzie', 'Lavoie', 'Fraser'],
  JP: ['Takeda', 'Morimoto', 'Ishikawa', 'Fujita', 'Nakagawa', 'Sakamoto'],
  CN: ['Zhou', 'Lin', 'Huang', 'Xu', 'Guo'],
  AU: ['Whitfield', 'Dawson', 'McAllister', 'Harding', 'Brennan'],
  NZ: ['Thornton', 'Ngata', 'Hollis', 'Murray'],
  AT: ['Gruber', 'Steiner', 'Huber', 'Pichler', 'Moser'],
  CH: ['Keller', 'Baumann', 'Frei', 'Brunner', 'Zbinden'],
  PL: ['Nowicki', 'Zieliński', 'Kowalczyk', 'Wróbel', 'Lis'],
  CO: ['Restrepo', 'Ospina', 'Valencia', 'Arango', 'Montes'],
  CL: ['Fuenzalida', 'Contreras', 'Araya', 'Valdés'],
  UY: ['Olivera', 'Bentancur', 'Recoba', 'Sanguinetti'],
  IE: ['Gallagher', 'Kavanagh', 'Brennan', 'Doyle', 'Quinn'],
  NO: ['Haugen', 'Solberg', 'Lunde', 'Bakke', 'Strand'],
  IN: ['Mehta', 'Kapoor', 'Iyer', 'Malhotra', 'Rao'],
  ZA: ['van der Merwe', 'Botha', 'Naidoo', 'Pretorius', 'Ndlovu'],
};

// pesos: mais pilotos de países tradicionais no automobilismo
export const NATIONALITY_WEIGHTS: [string, number][] = [
  ['GB', 12], ['IT', 9], ['DE', 8], ['FR', 8], ['BR', 8], ['ES', 6], ['NL', 6], ['BE', 3], ['FI', 3], ['SE', 2], ['DK', 3], ['MX', 3],
  ['US', 5], ['CA', 3], ['JP', 4], ['CN', 2], ['AU', 4], ['NZ', 2], ['AT', 2], ['CH', 2], ['PL', 2], ['AR', 3], ['PT', 2],
  ['CO', 1], ['CL', 1], ['UY', 1], ['IE', 2], ['NO', 2], ['IN', 2], ['ZA', 1],
];

export function randomName(nat: string, r: () => number) {
  const f = FIRST[nat] ?? FIRST.GB;
  const l = LAST[nat] ?? LAST.GB;
  return { first: f[Math.floor(r() * f.length)], last: l[Math.floor(r() * l.length)] };
}

export function randomNationality(r: () => number) {
  const total = NATIONALITY_WEIGHTS.reduce((a, [, w]) => a + w, 0);
  let x = r() * total;
  for (const [c, w] of NATIONALITY_WEIGHTS) {
    x -= w;
    if (x <= 0) return c;
  }
  return 'GB';
}
