import type { RaceSession, RaceCar } from '../race/raceSession';
import { fmtLap } from '../race/raceSession';
import type { RaceUi } from '../RaceView';
import { COMPOUNDS } from '../vehicle/vehicle';
import type { Compound } from '../vehicle/vehicle';
import { useInputMode } from '../../ui/GamepadNav';

// Painel de corrida (MFD): estratégia de box, pneus, modo do motor e situação da prova.
// Funciona no controle (direcional + A), no teclado (Tab, I/K, J/L, Enter) e no mouse (clique).

export interface MfdRow {
  label: string;
  value: React.ReactNode;
  note?: string;
  tone?: 'on' | 'warn';
  apply: (d: 1 | -1) => void;
}
export interface MfdPage {
  id: string;
  title: string;
  rows: MfdRow[];
  info?: React.ReactNode;
}

type SetUi = React.Dispatch<React.SetStateAction<RaceUi>>;

const MODES = ['Economia', 'Padrão', 'Ataque'] as const;

export function mfdCompounds(session: RaceSession): Compound[] {
  return session.cfg.category.pitStopMandatory ? ['macio', 'medio', 'duro', 'chuva'] : ['medio', 'chuva'];
}

export function buildMfd(session: RaceSession, ui: RaceUi, setUi: SetUi): MfdPage[] {
  const me = session.player;
  if (!me || session.cfg.spectate || ui.watch) return [];
  const v = me.v;
  const kart = session.spec.kind === 'kart';
  const pages: MfdPage[] = [];
  const lapsLeft = Math.max(0, session.cfg.laps - Math.max(0, me.lap));

  if (!kart && session.isRace) {
    const list = mfdCompounds(session);
    const canCall = me.pit.state === 'none' && !me.retired && !me.finished;
    const owes = session.cfg.category.pitStopMandatory && me.pit.count === 0 && me.usedCompounds.size < 2 && session.wetness < 0.2;
    pages.push({
      id: 'box',
      title: 'Estratégia',
      rows: [
        {
          label: 'Box',
          value: me.pit.state !== 'none' ? 'Nos boxes' : me.pit.requested ? 'Nesta volta' : 'Não',
          tone: me.pit.requested ? 'on' : undefined,
          note: me.pit.requested ? 'Entra na próxima passagem pela entrada dos boxes' : 'Confirme para parar nesta volta',
          apply: () => {
            if (!canCall) return;
            me.pit.requested = !me.pit.requested;
            session.msg(me.pit.requested ? 'Box, box! Entre nos boxes nesta volta' : 'Entendido, fique na pista', 'radio');
            setUi((u) => ({ ...u }));
          },
        },
        {
          label: 'Pneu',
          value: (
            <>
              <span className="cdot" style={{ borderColor: COMPOUNDS[ui.pitPlan.compound].color }} /> {COMPOUNDS[ui.pitPlan.compound].label}
            </>
          ),
          note: `Vida ${COMPOUNDS[ui.pitPlan.compound].label.toLowerCase()}: ${tyreLife(session, ui.pitPlan.compound)}`,
          apply: (d) => {
            const i = list.indexOf(ui.pitPlan.compound);
            const next = list[(Math.max(0, i) + d + list.length) % list.length];
            setUi((u) => ({ ...u, pitPlan: { ...u.pitPlan, compound: next } }));
          },
        },
        {
          label: 'Asa dianteira',
          value: ui.pitPlan.repair ? 'Trocar' : 'Manter',
          note: v.damage.frontWing > 0.05 ? `Dano ${Math.round(v.damage.frontWing * 100)}% · troca +6 s` : 'Sem dano · troca +6 s',
          tone: v.damage.frontWing > 0.3 ? 'warn' : undefined,
          apply: () => setUi((u) => ({ ...u, pitPlan: { ...u.pitPlan, repair: !u.pitPlan.repair } })),
        },
      ],
      info: (
        <div className="mfd-kv">
          <span>Parada obrigatória</span>
          <b className={owes ? 'warn' : 'good'}>{session.cfg.category.pitStopMandatory ? (owes ? 'Pendente' : 'Cumprida') : 'Não há'}</b>
          <span>Voltas restantes</span>
          <b>{lapsLeft}</b>
        </div>
      ),
    });
  }

  pages.push({
    id: 'pneus',
    title: 'Pneus',
    rows: [],
    info: <TyrePage session={session} car={me} />,
  });

  if (!kart) {
    const bias = Math.round((session.spec.brakeBias + v.setup.brakeBias) * 1000) / 10;
    pages.push({
      id: 'carro',
      title: 'Carro',
      rows: [
        {
          label: 'Modo do motor',
          value: MODES[v.engineMode],
          tone: v.engineMode === 2 ? 'on' : undefined,
          note: v.engineMode === 2 ? 'Mais potência enquanto houver bateria' : v.engineMode === 0 ? 'Recarrega a bateria e poupa combustível' : 'Equilíbrio entre ritmo e consumo',
          apply: (d) => {
            v.engineMode = Math.max(0, Math.min(2, v.engineMode + d)) as 0 | 1 | 2;
            setUi((u) => ({ ...u }));
          },
        },
        {
          label: 'Balanço de freio',
          value: `${bias.toFixed(1)}% fr.`,
          note: 'Mais à frente: estável · mais atrás: gira mais',
          apply: (d) => {
            v.setup = { ...v.setup, brakeBias: Math.max(-0.08, Math.min(0.08, Math.round((v.setup.brakeBias + d * 0.01) * 100) / 100)) };
            setUi((u) => ({ ...u }));
          },
        },
      ],
      info: (
        <div className="mfd-battery">
          <span>Bateria</span>
          <div className="mfd-batt-bar">
            <i style={{ width: `${Math.round(v.battery * 100)}%` }} className={v.boosting ? 'on' : ''} />
          </div>
          <b>{Math.round(v.battery * 100)}%</b>
        </div>
      ),
    });
  }

  if (session.isRace) {
    const board = session.leaderboard();
    const ahead = board.find((c) => c.position === me.position - 1);
    const behind = board.find((c) => c.position === me.position + 1);
    // gapTo(quem está atrás, quem está à frente)
    const gap = (front: RaceCar | undefined, back: RaceCar | undefined) => {
      if (!front || !back) return '—';
      const g = session.gapTo(back, front);
      return g === null ? '—' : `${Math.abs(g).toFixed(1)} s`;
    };
    pages.push({
      id: 'corrida',
      title: 'Corrida',
      rows: [],
      info: (
        <div className="mfd-kv">
          <span>À frente {ahead ? `· ${ahead.entry.shortName}` : ''}</span>
          <b>{ahead ? gap(ahead, me) : 'Líder'}</b>
          <span>Atrás {behind ? `· ${behind.entry.shortName}` : ''}</span>
          <b>{behind ? gap(me, behind) : '—'}</b>
          <span>Volta mais rápida</span>
          <b className="purple">{session.fastestLap ? `${fmtLap(session.fastestLap.time)} · ${session.cars[session.fastestLap.idx].entry.shortName}` : '—'}</b>
          <span>Pista</span>
          <b>{session.wetness > 0.05 ? `Molhada ${Math.round(session.wetness * 100)}%` : 'Seca'}</b>
        </div>
      ),
    });
  }
  return pages;
}

function tyreLife(session: RaceSession, c: Compound) {
  const base = c === 'macio' ? 0.65 : c === 'duro' ? 1.4 : c === 'chuva' ? 1 : 1;
  const laps = Math.max(2, Math.round(session.cfg.laps * 0.45 * base));
  return `~${laps} voltas`;
}

function TyrePage({ session, car }: { session: RaceSession; car: RaceCar }) {
  const v = car.v;
  const c = COMPOUNDS[v.compound];
  const opt = c.optTemp - (v.spec.kind === 'kart' ? 32 : 0);
  const names = ['DE', 'DD', 'TE', 'TD'];
  const tone = (t: number) => (t < opt - 25 ? 'cold' : t < opt - 10 ? 'cool' : t > opt + 25 ? 'hot' : t > opt + 12 ? 'warm' : 'ok');
  const worst = Math.max(...v.tyreWear);
  return (
    <div className="mfd-tyres">
      <div className="mfd-tyre-grid">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={'mfd-tyre ' + tone(v.tyreTemp[i])}>
            <span>{names[i]}</span>
            <b>{Math.round((1 - v.tyreWear[i]) * 100)}%</b>
            <small>{Math.round(v.tyreTemp[i])}°C</small>
          </div>
        ))}
      </div>
      <div className="mfd-kv">
        <span>Composto</span>
        <b>
          <span className="cdot" style={{ borderColor: c.color }} /> {c.label}
        </b>
        <span>Estado</span>
        <b className={worst > 0.75 ? 'warn' : ''}>{worst > 0.75 ? 'Gasto: considere parar' : worst > 0.45 ? 'Desgaste médio' : 'Bom'}</b>
        {session.isRace && session.spec.kind !== 'kart' && (
          <>
            <span>Paradas</span>
            <b>{car.pit.count}</b>
          </>
        )}
      </div>
    </div>
  );
}

// Aplica uma entrada ao painel (chamado a cada quadro pelo RaceView)
export function mfdInput(pages: MfdPage[], ui: RaceUi, setUi: SetUi, ctl: { mfdPage: number; mfdRow: number; mfdValue: number; mfdApply: boolean }) {
  if (!pages.length) return;
  const now = performance.now();
  const m = ui.mfd;
  if (ctl.mfdPage) {
    const page = m.open ? (m.page + ctl.mfdPage + pages.length) % pages.length : Math.min(m.page, pages.length - 1);
    setUi((u) => ({ ...u, mfd: { open: true, page, row: 0, until: now + 8000 } }));
    return;
  }
  if (!m.open) return;
  const pg = pages[Math.min(m.page, pages.length - 1)];
  if (ctl.mfdRow && pg.rows.length) {
    const row = (m.row + ctl.mfdRow + pg.rows.length) % pg.rows.length;
    setUi((u) => ({ ...u, mfd: { ...u.mfd, row, until: now + 8000 } }));
  }
  const row = pg.rows[Math.min(m.row, pg.rows.length - 1)];
  if (row && (ctl.mfdApply || ctl.mfdValue)) {
    row.apply(ctl.mfdValue === -1 ? -1 : 1);
    setUi((u) => ({ ...u, mfd: { ...u.mfd, until: now + 8000 } }));
  }
  if (now > m.until) setUi((u) => ({ ...u, mfd: { ...u.mfd, open: false } }));
}

export function MfdPanel({ pages, ui, setUi }: { pages: MfdPage[]; ui: RaceUi; setUi: SetUi }) {
  const mode = useInputMode();
  if (!pages.length) return null;
  const m = ui.mfd;
  const pi = Math.min(m.page, pages.length - 1);
  const pg = pages[pi];
  const touch = (patch: Partial<RaceUi['mfd']>) => setUi((u) => ({ ...u, mfd: { ...u.mfd, ...patch, until: performance.now() + 8000 } }));
  if (!m.open) {
    return (
      <button className="mfd-closed" onClick={() => touch({ open: true })}>
        {mode === 'pad' ? <span className="glyph g-dpad">✥</span> : <span className="kbd">Tab</span>}
        Painel
      </button>
    );
  }
  return (
    <div className="mfd">
      <div className="mfd-tabs">
        {pages.map((p, i) => (
          <button key={p.id} className={i === pi ? 'on' : ''} onClick={() => touch({ page: i, row: 0 })}>
            {p.title}
          </button>
        ))}
        <button className="mfd-x" onClick={() => touch({ open: false })} aria-label="Fechar">
          ×
        </button>
      </div>
      {pg.rows.length > 0 && (
        <div className="mfd-rows">
          {pg.rows.map((r, i) => (
            <div key={r.label} className={'mfd-row' + (i === m.row ? ' sel' : '') + (r.tone ? ' ' + r.tone : '')} onClick={() => (touch({ row: i }), r.apply(1))}>
              <div className="mfd-row-main">
                <span className="mfd-label">{r.label}</span>
                <span className="mfd-val">
                  <i
                    onClick={(e) => {
                      e.stopPropagation();
                      touch({ row: i });
                      r.apply(-1);
                    }}
                  >
                    ‹
                  </i>
                  <b>{r.value}</b>
                  <i
                    onClick={(e) => {
                      e.stopPropagation();
                      touch({ row: i });
                      r.apply(1);
                    }}
                  >
                    ›
                  </i>
                </span>
              </div>
              {i === m.row && r.note && <div className="mfd-note">{r.note}</div>}
            </div>
          ))}
        </div>
      )}
      {pg.info && <div className="mfd-info">{pg.info}</div>}
      <div className="mfd-hints">
        {mode === 'pad' ? (
          <>
            <span>◀ ▶ página</span>
            <span>▲ ▼ item</span>
            <span>
              <span className="glyph g-A">A</span> alterar
            </span>
          </>
        ) : (
          <>
            <span>
              <span className="kbd">Tab</span> página
            </span>
            <span>
              <span className="kbd">I</span>
              <span className="kbd">K</span> item
            </span>
            <span>
              <span className="kbd">J</span>
              <span className="kbd">L</span> alterar
            </span>
          </>
        )}
      </div>
    </div>
  );
}
