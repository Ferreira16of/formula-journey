// HUD de corrida no padrão das transmissões de F1: torre de tempos à esquerda,
// cartão de cronometragem à direita, mapa e estado do carro embaixo à esquerda
// e o painel de instrumentos embaixo à direita.
import { useEffect, useState } from 'react';
import type { RaceSession, RaceCar } from '../race/raceSession';
import { fmtLap } from '../race/raceSession';
import type { FastHudRefs } from '../RaceView';
import type { Settings } from '../../game/types';
import { SESSION_LABELS } from '../../game/types';
import { COMPOUNDS } from '../vehicle/vehicle';
import type { Compound } from '../vehicle/vehicle';
import { TrackMap } from '../../ui/components/TrackMap';
import { LogoMark } from '../../ui/components/Logo';
import './broadcast-hud.css';

// letra no estilo da Pirelli: S, M, H, W (aqui em português: Macio, Médio, Duro, Chuva)
const COMPOUND_SHORT: Record<Compound, string> = { macio: 'S', medio: 'M', duro: 'H', chuva: 'W' };

export function TyreIcon({ compound, size = 18 }: { compound: Compound; size?: number }) {
  const c = COMPOUNDS[compound];
  return (
    <svg className="bh-tyre-icon" width={size} height={size} viewBox="0 0 20 20" aria-label={c.label}>
      <circle cx="10" cy="10" r="9" fill="#111" />
      <circle cx="10" cy="10" r="7" fill="none" stroke={c.color} strokeWidth="2.6" />
      <text x="10" y="13.6" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#fff" fontFamily="Titillium Web, sans-serif">
        {COMPOUND_SHORT[compound]}
      </text>
    </svg>
  );
}

function useViewportHeight() {
  const [h, setH] = useState(() => (typeof window === 'undefined' ? 800 : window.innerHeight));
  useEffect(() => {
    const on = () => setH(window.innerHeight);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return h;
}

function flagState(session: RaceSession): { cls: string; text: string } | null {
  if (session.phase === 'sc') return { cls: 'sc', text: 'SC' };
  if (session.phase === 'vsc') return { cls: 'sc', text: 'VSC' };
  if (session.phase === 'red') return { cls: 'red', text: 'Bandeira vermelha' };
  if (session.phase === 'checkered') return { cls: 'chk', text: 'Fim' };
  return null;
}

// ---------------------------------------------------------------- torre
export function Tower({ session, board, me }: { session: RaceSession; board: RaceCar[]; me: RaceCar | null }) {
  const vh = useViewportHeight();
  const isRace = session.isRace;
  const leader = board[0];
  const rowH = vh < 700 ? 22 : 25;
  const maxRows = Math.max(6, Math.min(board.length, Math.floor((vh * 0.6 - 60) / rowH)));
  // linhas: o começo do grid e, se o jogador estiver fora, a vizinhança dele
  const show: number[] = [];
  const myIdx = me ? board.indexOf(me) : -1;
  if (board.length <= maxRows || myIdx < maxRows - 1) {
    for (let i = 0; i < Math.min(maxRows, board.length); i++) show.push(i);
  } else {
    const top = maxRows - 4;
    for (let i = 0; i < top; i++) show.push(i);
    const from = Math.min(board.length - 3, myIdx - 1);
    for (let i = from; i < from + 3 && i < board.length; i++) show.push(i);
  }
  const lap = Math.min(session.cfg.laps, Math.max(1, (leader?.lap ?? 0) + 1));
  const flag = flagState(session);
  return (
    <div className="bh-tower" style={{ ['--row' as string]: rowH + 'px' }}>
      <div className="bh-tower-head">
        <div className="bh-tower-logo">
          <LogoMark size={13} />
        </div>
        {isRace ? (
          <div className="bh-tower-lap">
            <span>Volta</span>
            <b>{lap}</b>
            <i>/{session.cfg.laps}</i>
          </div>
        ) : (
          <div className="bh-tower-lap">
            <span>{SESSION_LABELS[session.cfg.type]}</span>
            <b className="clock">{fmtClock(session.remaining)}</b>
          </div>
        )}
        {flag && <div className={'bh-tower-flag ' + flag.cls}>{flag.text}</div>}
      </div>
      <div className={'bh-tower-state ' + (flag?.cls ?? (session.phase === 'green' ? 'green' : 'idle'))} />
      <div className="bh-tower-rows">
        {show.map((i, k) => {
          const c = board[i];
          const sep = k > 0 && show[k - 1] !== i - 1;
          let info: React.ReactNode = '';
          let infoCls = '';
          if (isRace) {
            if (c.retired) {
              info = 'OUT';
              infoCls = 'tag';
            } else if (c.pit.state !== 'none') {
              info = 'BOX';
              infoCls = 'tag pit';
            } else if (i === 0) {
              info = c.finished ? 'Final' : 'Intervalo';
              infoCls = 'muted';
            } else {
              const lapsDown = Math.floor((leader.progress - c.progress) / session.track.length);
              if (lapsDown >= 1 && !c.finished) {
                info = `+${lapsDown} V`;
              } else {
                const g = session.gapTo(c, board[i - 1]);
                info = g !== null ? `+${Math.abs(g).toFixed(1)}` : '';
              }
            }
          } else {
            if (c.bestLap) info = i === 0 ? fmtLap(c.bestLap) : `+${(c.bestLap - (leader.bestLap ?? 0)).toFixed(3)}`;
            else if (c.pit.state !== 'none') {
              info = 'BOX';
              infoCls = 'tag pit';
            } else {
              info = 'Sem tempo';
              infoCls = 'muted';
            }
          }
          const fl = session.fastestLap?.idx === c.idx;
          return (
            <div key={c.idx} className={'bh-row' + (c === me ? ' me' : '') + (sep ? ' sep' : '') + (c.retired ? ' out' : '')}>
              <span className="bh-pos">{i + 1}</span>
              <span className="bh-team" style={{ background: c.entry.colors.primary }} />
              <span className="bh-code">{c.entry.shortName}</span>
              <span className="bh-fl">{fl && <i title="Volta mais rápida" />}</span>
              <span className={'bh-gap ' + infoCls}>{info}</span>
              {session.spec.kind !== 'kart' && (
                <span className="bh-cmp">
                  <TyreIcon compound={c.v.compound} size={15} />
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- cronometragem do carro em foco
export function TimingCard({ session, car, board, fastHud }: { session: RaceSession; car: RaceCar | null; board: RaceCar[]; fastHud: React.MutableRefObject<FastHudRefs> }) {
  const isRace = session.isRace;
  const ahead = car ? board[car.position - 2] : undefined;
  const behind = car ? board[car.position] : undefined;
  const gA = car && ahead ? session.gapTo(car, ahead) : null;
  const gB = car && behind && !behind.retired ? session.gapTo(behind, car) : null;
  const fastest = car?.bestLap && session.fastestLap?.idx === car.idx;
  return (
    <div className="bh-timing">
      <div className="bh-timing-top">
        <div className="bh-timing-pos">
          <span>Pos</span>
          <b>{car?.position ?? '–'}</b>
          <i>/{session.cars.length}</i>
        </div>
        <div className="bh-timing-who">
          <div className="bh-timing-name">
            <span className="bh-team tall" style={{ background: car?.entry.colors.primary }} />
            <b>{car?.entry.name ?? '—'}</b>
            <em>{car?.entry.number}</em>
          </div>
          <div className="bh-timing-now">
            <span className="lbl">Volta atual</span>
            <span className={'bh-now mono' + (car && !car.lapValid && session.timed ? ' invalid' : '')} ref={(el) => (fastHud.current.laptime = el)}>
              —
            </span>
          </div>
        </div>
      </div>
      {car && <SectorBar session={session} car={car} />}
      <div className="bh-timing-laps">
        <div>
          <span className="lbl">Última</span>
          <b className="mono">{fmtLap(car?.lastLap)}</b>
        </div>
        <div className={fastest ? 'purple' : ''}>
          <span className="lbl">Melhor</span>
          <b className="mono">{fmtLap(car?.bestLap)}</b>
        </div>
      </div>
      {isRace && car && (
        <div className="bh-timing-gaps">
          <div className={ahead ? '' : 'none'}>
            <span className="arrow up" />
            <span className="bh-team" style={{ background: ahead?.entry.colors.primary ?? 'transparent' }} />
            <span className="code">{ahead?.entry.shortName ?? 'Líder'}</span>
            <b className="mono">{ahead && gA !== null ? `-${Math.abs(gA).toFixed(1)}` : ''}</b>
          </div>
          <div className={behind && !behind.retired ? '' : 'none'}>
            <span className="arrow down" />
            <span className="bh-team" style={{ background: behind && !behind.retired ? behind.entry.colors.primary : 'transparent' }} />
            <span className="code">{behind && !behind.retired ? behind.entry.shortName : '—'}</span>
            <b className="mono">{behind && !behind.retired && gB !== null ? `+${Math.abs(gB).toFixed(1)}` : ''}</b>
          </div>
        </div>
      )}
    </div>
  );
}

function SectorBar({ session, car }: { session: RaceSession; car: RaceCar }) {
  return (
    <div className="bh-sectors">
      {[0, 1, 2].map((k) => {
        const cur = car.sectorTimes[k];
        const shown = cur ?? (car.sectorIdx <= k ? car.lastSectors[k] : null);
        const pending = cur === null && car.sectorIdx <= k;
        const live = car.sectorIdx === k && session.phase !== 'lights';
        let cls = '';
        if (shown !== null && shown !== undefined) {
          if (session.bestSectorsOverall[k] !== null && shown <= (session.bestSectorsOverall[k] as number) + 1e-6) cls = 'purple';
          else if (car.bestSectors[k] !== null && shown <= (car.bestSectors[k] as number) + 1e-6) cls = 'green';
          else cls = 'yellow';
        }
        return (
          <div key={k} className={'bh-sector ' + (pending ? 'old ' : '') + cls + (live ? ' live' : '')}>
            <span>S{k + 1}</span>
            <b className="mono">{shown ? shown.toFixed(2) : ''}</b>
            <i />
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- mapa + estado do carro
export function CarPanel({ session, car, board }: { session: RaceSession; car: RaceCar | null; board: RaceCar[] }) {
  return (
    <div className="bh-bl">
      <div className="bh-map">
        <TrackMap
          track={session.track}
          size={132}
          color="rgba(255,255,255,0.9)"
          dots={board
            .filter((c) => !(c.retired && c.stuck > 30))
            .map((c) => ({ s: c.v.proj.s, color: c.entry.colors.primary, me: c === car, r: c === car ? 1.35 : 1 }))
            .reverse()}
        />
        {session.wetness > 0.05 && <div className="bh-map-wet">Pista {Math.round(session.wetness * 100)}% molhada</div>}
      </div>
      {car && <CarStatus session={session} car={car} />}
    </div>
  );
}

function tempClass(t: number, opt: number) {
  const d = t - opt;
  if (d < -25) return 'cold';
  if (d < -10) return 'cool';
  if (d > 25) return 'hot';
  if (d > 12) return 'warm';
  return 'ok';
}
const TEMP_COLOR: Record<string, string> = { cold: '#3d8bff', cool: '#7cc4ff', ok: '#2fd27a', warm: '#ffb020', hot: '#ff3d4f' };

function CarStatus({ session, car }: { session: RaceSession; car: RaceCar }) {
  const v = car.v;
  const kart = v.spec.kind === 'kart';
  const cmp = COMPOUNDS[v.compound];
  const opt = cmp.optTemp - (kart ? 32 : 0);
  const fuelLaps = v.spec.fuelPerKm > 0 ? v.fuel / (v.spec.fuelPerKm * (session.track.length / 1000) * 1.05 * v.wearMult) : 0;
  const lapsLeft = session.isRace ? session.cfg.laps - Math.max(0, car.lap) : 0;
  const fuelDelta = fuelLaps - lapsLeft;
  const wear = [0, 1, 2, 3].map((i) => Math.round((1 - v.tyreWear[i]) * 100));
  const cls = [0, 1, 2, 3].map((i) => tempClass(v.tyreTemp[i], opt));
  const fw = v.damage.frontWing;
  const rw = v.damage.rearWing;
  const dmgCol = (d: number) => (d > 0.5 ? '#ff3d4f' : d > 0.15 ? '#ffb020' : 'rgba(255,255,255,.28)');
  const tyre = (i: number, x: number, y: number) => (
    <g key={i}>
      <rect x={x} y={y} width="13" height="22" rx="2.5" fill="#0c0c10" />
      <rect x={x + 1.5} y={y + 1.5 + 19 * (1 - wear[i] / 100)} width="10" height={19 * (wear[i] / 100)} rx="1.5" fill={TEMP_COLOR[cls[i]]} />
    </g>
  );
  return (
    <div className="bh-car">
      <div className="bh-car-head">
        {!kart ? (
          <>
            <TyreIcon compound={v.compound} size={20} />
            <div className="bh-car-cmp">
              <b>{cmp.label}</b>
              <span>{car.pit.count === 0 ? 'Sem paradas' : car.pit.count === 1 ? '1 parada' : `${car.pit.count} paradas`}</span>
            </div>
          </>
        ) : (
          <div className="bh-car-cmp">
            <b>Pneus</b>
            <span>Kart</span>
          </div>
        )}
        {car.penalties > 0 && <div className="bh-car-pen">+{car.penalties} s</div>}
      </div>
      <div className="bh-car-body">
        <div className="bh-wear left">
          <b className={cls[0]}>{wear[0]}%</b>
          <b className={cls[2]}>{wear[2]}%</b>
        </div>
        <svg className="bh-car-svg" viewBox="0 0 70 104" aria-hidden>
          {/* asa dianteira */}
          <rect x="6" y="2" width="58" height="7" rx="1.5" fill={dmgCol(fw)} />
          {/* bico e chassi */}
          <path d="M31 8 L39 8 L41 30 L46 38 L46 74 L41 88 L29 88 L24 74 L24 38 L29 30 Z" fill="rgba(255,255,255,.16)" stroke="rgba(255,255,255,.32)" strokeWidth="1" />
          <circle cx="35" cy="50" r="4" fill="rgba(255,255,255,.35)" />
          {/* asa traseira */}
          <rect x="14" y="92" width="42" height="8" rx="1.5" fill={dmgCol(rw)} />
          {tyre(0, 4, 20)}
          {tyre(1, 53, 20)}
          {tyre(2, 3, 66)}
          {tyre(3, 54, 66)}
        </svg>
        <div className="bh-wear right">
          <b className={cls[1]}>{wear[1]}%</b>
          <b className={cls[3]}>{wear[3]}%</b>
        </div>
      </div>
      <div className="bh-car-foot">
        {session.isRace && v.spec.fuelPerKm > 0 ? (
          <div className={fuelDelta < -0.2 ? 'bad' : ''}>
            <span>Comb.</span>
            <b className="mono">
              {fuelDelta >= 0 ? '+' : ''}
              {fuelDelta.toFixed(1)} v
            </b>
          </div>
        ) : (
          <div>
            <span>Comb.</span>
            <b className="mono">{Math.round(v.fuel)} kg</b>
          </div>
        )}
        <div className={Math.max(fw, rw, v.damage.suspension) > 0.15 ? 'bad' : ''}>
          <span>Dano</span>
          <b className="mono">{Math.round(Math.max(fw, rw, v.damage.suspension, v.damage.engine) * 100)}%</b>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- painel de instrumentos
export function Dash({ car, settings, fastHud, kart }: { car: RaceCar | null; settings: Settings; fastHud: React.MutableRefObject<FastHudRefs>; kart: boolean }) {
  const v = car?.v;
  const mode = v ? (v.boosting ? 'Ataque' : ['Economia', 'Padrão', 'Ataque'][v.engineMode]) : '';
  const draft = car && car.draft > 0.2;
  return (
    <div className="bh-dash">
      <div className="bh-leds" ref={(el) => (fastHud.current.leds = el)}>
        {Array.from({ length: 10 }, (_, k) => (
          <i key={k} className={k < 4 ? 'g' : k < 7 ? 'r' : 'b'} />
        ))}
      </div>
      <div className="bh-dash-main">
        <div className="bh-pedals">
          <div>
            <i className="brk" ref={(el) => (fastHud.current.brk = el)} />
          </div>
          <div>
            <i className="thr" ref={(el) => (fastHud.current.thr = el)} />
          </div>
        </div>
        <div className="bh-gear">
          <span>Marcha</span>
          <b ref={(el) => (fastHud.current.gear = el)}>1</b>
        </div>
        <div className="bh-speed">
          <b ref={(el) => (fastHud.current.speed = el)}>0</b>
          <span>{settings.units === 'mph' ? 'mph' : 'km/h'}</span>
        </div>
      </div>
      <div className="bh-rpm">
        <i ref={(el) => (fastHud.current.rpm = el)} />
      </div>
      {v && !kart && (
        <div className={'bh-ers' + (v.boosting ? ' on' : '') + (v.engineMode === 0 ? ' eco' : '')}>
          <span className="bh-ers-mode">{mode}</span>
          <div className="bh-ers-bar">
            <i style={{ width: `${Math.round(v.battery * 100)}%` }} />
          </div>
          <b className="mono">{Math.round(v.battery * 100)}%</b>
        </div>
      )}
      {draft && (
        <div className="bh-draft" style={{ ['--d' as string]: Math.min(1, car!.draft * 1.4) }}>
          Vácuo
        </div>
      )}
    </div>
  );
}

function fmtClock(t: number) {
  if (!isFinite(t) || t <= 0) return '0:00';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
