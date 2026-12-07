import { it, expect } from 'vitest';
import { newCareer, acceptOffer, currentWeekend, nextSession, simulateWeekendSession, applySessionResult, completeRound, startNextSeason, player, canStay } from '../game/career';
import { sortStandings, fullName } from '../game/core';
import { CATEGORIES } from '../game/data/categories';

it('carreira de várias temporadas', () => {
  const s = newCareer({ firstName: 'Teste', lastName: 'Silva', nationality: 'BR', age: 15, number: 7, appearance: { helmetPrimary: '#f00', helmetSecondary: '#fff', helmetPattern: 'faixa', visor: '#111', suit: '#f00', skin: '#c68642' }, personality: 'determinado', style: 'atacante', bonus: { pace: 3 } }, 12345, 0);
  expect(s.offers.length).toBeGreaterThan(0);
  console.log('ofertas iniciais', s.offers.map((o) => s.teams[o.teamId].name + ' ' + o.salary + 'k ' + o.objective.label));
  acceptOffer(s, s.offers[0].id);
  const t0 = performance.now();
  for (let season = 0; season < 4; season++) {
    while (s.phase === 'season') {
      const w = currentWeekend(s)!;
      let st;
      while ((st = nextSession(w))) {
        const r = simulateWeekendSession(s, st)!;
        applySessionResult(s, st, r);
      }
      completeRound(s);
    }
    const p = player(s);
    const pos = sortStandings(s.season.driverStandings).findIndex((x) => x.id === p.id) + 1;
    const champ = s.drivers[sortStandings(s.season.driverStandings)[0].id];
    console.log(s.year, CATEGORIES[s.season.category].shortName, 'pos', pos, 'campeão', fullName(champ), 'rep', p.reputation.toFixed(1), 'ovr attrs', JSON.stringify(p.attrs), 'ofertas', s.offers.map((o) => `${CATEGORIES[o.category].shortName}:${s.teams[o.teamId].name}`).join(', '), 'stay', canStay(s));
    const best = s.offers[0];
    startNextSeason(s, best ? best.id : 'stay');
    // sanidade: cada equipe com 2 pilotos e jogador numa equipe
    for (const t of Object.values(s.teams)) expect(t.driverIds.length).toBe(2);
    expect(player(s).teamId).toBeTruthy();
    expect(s.teams[player(s).teamId!].driverIds).toContain('player');
  }
  console.log('ms', (performance.now() - t0).toFixed(0), 'drivers', Object.keys(s.drivers).length, 'news', s.news.length, 'save KB', (JSON.stringify(s).length / 1024).toFixed(0));
  console.log(s.news.slice(0, 8).map((n) => n.title).join('\n'));
});
