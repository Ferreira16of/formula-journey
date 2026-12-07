import { useEffect, useMemo, useRef, useState } from 'react';
import type { RaceSession, RaceCar } from '../race/raceSession';
import { fmtLap } from '../race/raceSession';
import type { RaceUi, FastHudRefs, ReplayCtl } from '../RaceView';
import { CAMERA_LABELS } from '../RaceView';
import type { CameraMode, Settings } from '../../game/types';
import { SESSION_LABELS } from '../../game/types';
import { COMPOUNDS } from '../vehicle/vehicle';
import type { Compound } from '../vehicle/vehicle';
import { useInputMode } from '../../ui/GamepadNav';
import { MfdPanel, buildMfd } from './Mfd';
import { Tower, TimingCard, CarPanel, Dash } from './Broadcast';
import './hud.css';

interface Props {
  session: RaceSession;
  ui: RaceUi;
  setUi: React.Dispatch<React.SetStateAction<RaceUi>>;
  settings: Settings;
  title: string;
  subtitle: string;
  fastHud: React.MutableRefObject<FastHudRefs>;
  replay: React.MutableRefObject<ReplayCtl>;
  done: boolean;
  onFinish: () => void;
  onQuit: () => void;
  onSettings?: (s: Partial<Settings>) => void;
  onRestart?: () => void;
}

export function Hud({ session, ui, setUi, settings, title, subtitle, fastHud, replay, done, onFinish, onQuit, onSettings, onRestart }: Props) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 110);
    return () => clearInterval(id);
  }, []);
  const p = session.cfg.spectate || ui.watch ? session.cars[ui.spectateIdx] ?? session.player : session.player;
  const board = session.leaderboard();
  const isRace = session.isRace;
  const kart = session.spec.kind === 'kart';

  const flashback = () => {
    if (!session.flashback(5)) return;
    replay.current.buf.lastT = session.time;
    setUi((u) => ({ ...u, paused: false, retireCard: false, watch: false, speedUp: 1, spectateIdx: session.player?.idx ?? u.spectateIdx }));
  };
  if (ui.replay.active) return <ReplayBar session={session} ui={ui} setUi={setUi} replay={replay} />;
  if (session.phase === 'formation' && !ui.paused) {
    const me = session.player;
    const w = session.weather;
    return (
      <div className="hud intro">
        <div className="lb lb-top" />
        <div className="lb lb-bot" />
        <div className="intro-card">
          <div className="intro-sub">{subtitle}</div>
          <div className="intro-title">{title}</div>
          <div className="intro-meta">
            <span>{session.cfg.laps} voltas</span>
            <span>{session.track.def.name}</span>
            <span>{w === 'sol' ? '☀ Sol' : w === 'nublado' ? '☁ Nublado' : w === 'chuva-leve' ? '🌦 Chuva leve' : '🌧 Chuva forte'}</span>
            <span>{session.track.def.temperature}°C</span>
          </div>
          {me && (
            <div className="intro-grid">
              Você larga em <b>P{me.gridPos}</b>
            </div>
          )}
        </div>
        <div className="intro-skip">
          <span className="glyph g-A">A</span> / <span className="kbd">Enter</span> pular apresentação
        </div>
      </div>
    );
  }

  return (
    <div className="hud">
      <Tower session={session} board={board} me={p} />
      <TimingCard session={session} car={p} board={board} fastHud={fastHud} />

      {/* centro: luzes, bandeiras, mensagens */}
      <div className="hud-center">
        {session.phase === 'lights' && (
          <div className="hud-lights">
            {[0, 1, 2, 3, 4].map((k) => (
              <div key={k} className={'light' + (session.lightsOn > k ? ' on' : '')}>
                <i />
                <i />
              </div>
            ))}
          </div>
        )}
        <FlagBanner session={session} me={p} />
        <Messages session={session} />
        {p?.pit.requested && p.pit.state === 'none' && (
          <div className="hud-box">
            BOX · {COMPOUNDS[p.pit.nextCompound].label}
            {p.pit.repair ? ' · reparo' : ''}
          </div>
        )}
        {p?.pit.state === 'stopped' && <div className="hud-box stopped">Pit stop: {Math.max(0, p.pit.timer).toFixed(1)} s</div>}
      </div>

      <CarPanel session={session} car={p} board={board} />
      {!ui.paused && !done && session.phase !== 'formation' && <MfdPanel pages={buildMfd(session, ui, setUi)} ui={ui} setUi={setUi} />}
      <Dash car={p} settings={settings} fastHud={fastHud} kart={kart} />

      {!ui.paused && !done && (session.time < 9 || session.phase === 'formation') && (
        <div className="hud-hints">
          <Hint pad="START" k="Esc" label="Pausa" />
          <Hint pad="Y" k="C" label={`Câmera · ${CAMERA_LABELS[ui.camera]}`} />
          {!kart && isRace && <Hint pad="X" k="P" label={p?.pit.requested ? 'Box confirmado' : 'Chamar box'} />}
          <Hint pad="B" k="B" label="Olhar para trás" />
          <Hint pad="VIEW" k="R" label="Reposicionar" />
          {session.cfg.spectate && (
            <>
              {' '}
              ·{' '}
              <button className="hud-mini" onClick={() => setUi((u) => ({ ...u, speedUp: u.speedUp >= 8 ? 1 : u.speedUp * 2 }))}>
                Velocidade {ui.speedUp}x
              </button>
            </>
          )}
        </div>
      )}

      {ui.lowFps && !ui.paused && !done && (
        <div className="hud-perf">
          <span>
            Desempenho baixo ({ui.lowFps} FPS). Reduzir os gráficos deixa o jogo mais fluido.
          </span>
          {settings.graphics !== 'medio' && (
            <button className="hud-mini" onClick={() => (onSettings?.({ graphics: 'medio' }), setUi((u) => ({ ...u, lowFps: undefined })))}>
              Médio
            </button>
          )}
          <button className="hud-mini" onClick={() => (onSettings?.({ graphics: 'baixo' }), setUi((u) => ({ ...u, lowFps: undefined })))}>
            Baixo
          </button>
          <button className="hud-mini" onClick={() => setUi((u) => ({ ...u, lowFps: undefined }))}>
            Ignorar
          </button>
        </div>
      )}
      {ui.watch && !ui.paused && !done && <WatchBar session={session} ui={ui} />}
      {ui.retireCard && !ui.paused && !done && <RetireCard session={session} ui={ui} setUi={setUi} onFinish={onFinish} onFlashback={session.canFlashback() ? flashback : undefined} />}
      {ui.paused && !done && <PauseMenu session={session} ui={ui} setUi={setUi} settings={settings} onFinish={onFinish} onQuit={onQuit} onSettings={onSettings} onRestart={onRestart} onFlashback={session.canFlashback() && !ui.watch ? flashback : undefined} />}
      {session.phase === 'red' && !done && (
        <div className="hud-modal">
          <div className="modal-card">
            <div className="flagbar red" />
            <h2 className="display">Bandeira vermelha</h2>
            <p className="dim">A corrida foi suspensa. Os carros voltam ao grid para uma relargada parada.</p>
            <button className="btn primary lg" onClick={() => session.resumeFromRed()}>
              Relargar
            </button>
          </div>
        </div>
      )}
      {done && (
        <DoneOverlay
          session={session}
          board={board}
          me={session.player}
          onContinue={onFinish}
          onReplay={
            replay.current.buf.count > 40
              ? () => {
                  replay.current.t = replay.current.buf.start;
                  setUi((u) => ({ ...u, replay: { ...u.replay, active: true, playing: true } }));
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

export function Hint({ pad, k, label }: { pad: 'A' | 'B' | 'X' | 'Y' | 'LB' | 'RB' | 'START' | 'VIEW'; k: string; label: string }) {
  const mode = useInputMode();
  return (
    <span className="hint">
      {mode === 'pad' ? <span className={'glyph g-' + pad}>{pad === 'START' ? '☰' : pad === 'VIEW' ? '⧉' : pad}</span> : <span className="kbd">{k}</span>}
      {label}
    </span>
  );
}





function FlagBanner({ session, me }: { session: RaceSession; me: RaceCar | null }) {
  let flag: { cls: string; text: string } | null = null;
  if (session.phase === 'sc') flag = { cls: 'sc', text: 'Safety Car' };
  else if (session.phase === 'vsc') flag = { cls: 'sc', text: 'Virtual Safety Car' };
  else if (session.phase === 'red') flag = { cls: 'red', text: 'Bandeira vermelha' };
  else if (session.phase === 'checkered' || (me?.finished && session.isRace)) flag = { cls: 'checkered', text: me?.finished ? 'Bandeira quadriculada' : 'Última volta' };
  else if (me && session.inYellow(me.v.proj.s + 60)) flag = { cls: 'yellow', text: 'Bandeira amarela' };
  else if (me?.blue) flag = { cls: 'blue', text: 'Bandeira azul: deixe passar' };
  else if (session.isRace && me && session.cfg.laps - me.lap === 1 && me.lap >= 0 && session.phase === 'green') flag = { cls: 'white', text: 'Última volta' };
  if (!flag) return null;
  return <div className={'flag-banner ' + flag.cls}>{flag.text}</div>;
}

function Messages({ session }: { session: RaceSession }) {
  const recent = session.messages.filter((m) => session.time - m.time < 5).slice(-3);
  return (
    <div className="hud-msgs">
      {recent.map((m) => (
        <div key={m.id} className={'hud-msg ' + m.kind}>
          {m.kind === 'radio' && <span className="radio">RÁDIO</span>}
          {m.text}
        </div>
      ))}
    </div>
  );
}


// Linha de ajuste: ◀ valor ▶. Direcional esquerda/direita troca o valor; A avança.
function Picker({ label, value, onCycle, note, autoFocus }: { label: string; value: React.ReactNode; onCycle: (d: 1 | -1) => void; note?: string; autoFocus?: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  const cb = useRef(onCycle);
  cb.current = onCycle;
  useEffect(() => {
    const el = ref.current as (HTMLButtonElement & { __cycle?: (d: 1 | -1) => void }) | null;
    if (el) el.__cycle = (d) => cb.current(d);
  }, []);
  return (
    <button ref={ref} className="pm-row" data-cycle autoFocus={autoFocus} onClick={() => onCycle(1)}>
      <span className="pm-label">
        {label}
        {note && <small>{note}</small>}
      </span>
      <span className="pm-value">
        <i className="pm-arrow" onClick={(e) => (e.stopPropagation(), onCycle(-1))}>
          ‹
        </i>
        <b>{value}</b>
        <i className="pm-arrow" onClick={(e) => (e.stopPropagation(), onCycle(1))}>
          ›
        </i>
      </span>
    </button>
  );
}

function cycleIn<T>(list: T[], cur: T, d: 1 | -1) {
  const i = Math.max(0, list.indexOf(cur));
  return list[(i + d + list.length) % list.length];
}

function PauseMenu({ session, ui, setUi, settings, onFinish, onQuit, onSettings, onRestart, onFlashback }: { session: RaceSession; ui: RaceUi; setUi: Props['setUi']; settings: Settings; onFinish: () => void; onQuit: () => void; onSettings?: Props['onSettings']; onRestart?: () => void; onFlashback?: () => void }) {
  const [confirm, setConfirm] = useState<'end' | 'quit' | 'restart' | null>(null);
  const volRow = (key: 'masterVolume' | 'engineVolume' | 'effectsVolume' | 'ambienceVolume', label: string) => {
    const v = Math.round(settings[key] * 10);
    return (
      <Picker
        label={label}
        value={
          <span className="pm-bar">
            <span style={{ width: `${v * 10}%` }} />
          </span>
        }
        onCycle={(d) => onSettings?.({ [key]: Math.max(0, Math.min(10, v + d)) / 10 } as Partial<Settings>)}
      />
    );
  };
  const kart = session.spec.kind === 'kart';
  const a = session.cfg.assists;
  const watching = ui.watch || session.cfg.spectate;
  const toggle = (k: keyof typeof a) => {
    a[k] = !a[k];
    setUi((u) => ({ ...u }));
    const map: Record<string, keyof Settings> = { abs: 'abs', tc: 'tractionControl', steering: 'steeringAssist', autoGear: 'autoGearbox', brake: 'brakeAssist' };
    onSettings?.({ [map[k]]: a[k] } as Partial<Settings>);
  };
  const onOff = (v: boolean) => (v ? 'Ligado' : 'Desligado');
  const compounds: Compound[] = session.cfg.category.pitStopMandatory ? ['macio', 'medio', 'duro', 'chuva'] : ['medio', 'chuva'];
  const cams = Object.keys(CAMERA_LABELS) as CameraMode[];
  const me = session.player;
  const confirmText = {
    end: session.isRace ? 'O resultado será calculado pela posição atual e pelo ritmo de cada piloto.' : 'Seu melhor tempo até agora vale como resultado.',
    quit: 'A sessão será descartada e nada será salvo.',
    restart: 'A sessão recomeça do zero, com o mesmo grid e as mesmas condições.',
  };
  const confirmTitle = { end: session.isRace ? 'Simular o restante?' : 'Encerrar a sessão?', quit: 'Sair sem salvar?', restart: 'Reiniciar a sessão?' };
  const doConfirm = () => {
    if (confirm === 'end') {
      session.phase = 'done';
      onFinish();
    } else if (confirm === 'quit') onQuit();
    else if (confirm === 'restart') onRestart?.();
  };
  return (
    <div className="hud-modal pm">
      <div className="pm-card">
        <div className="pm-head">
          <div className="eyebrow">Pausa · {session.track.def.name}</div>
          <h2 className="display">{SESSION_LABELS[session.cfg.type]}</h2>
          {me && session.isRace && (
            <div className="pm-sub">
              {me.retired ? `Abandono · ${me.dnfReason}` : `P${me.position} · Volta ${Math.max(1, Math.min(session.cfg.laps, me.lap + 1))}/${session.cfg.laps}`}
            </div>
          )}
        </div>
        {confirm ? (
          <div className="pm-confirm">
            <h3 className="display">{confirmTitle[confirm]}</h3>
            <p className="dim">{confirmText[confirm]}</p>
            <div className="pm-list">
              <button className="pm-item primary" autoFocus onClick={doConfirm}>
                Confirmar
              </button>
              <button className="pm-item" data-back onClick={() => setConfirm(null)}>
                Voltar
              </button>
            </div>
          </div>
        ) : (
          <div className="pm-cols">
            <div className="pm-list">
              <button className="pm-item primary" data-back autoFocus onClick={() => setUi((u) => ({ ...u, paused: false }))}>
                {watching ? 'Voltar a assistir' : 'Continuar'}
              </button>
              {onFlashback && (
                <button className="pm-item" onClick={onFlashback}>
                  Flashback (voltar 5 s)
                </button>
              )}
              {onRestart && (
                <button className="pm-item" onClick={() => setConfirm('restart')}>
                  Reiniciar sessão
                </button>
              )}
              <button className="pm-item" onClick={() => setConfirm('end')}>
                {session.isRace ? (me?.retired ? 'Avançar até o fim' : 'Simular o restante') : 'Encerrar sessão'}
              </button>
              <button className="pm-item ghost" onClick={() => setConfirm('quit')}>
                Sair sem salvar
              </button>
            </div>
            <div className="pm-list pm-settings">
              <div className="pm-group">Câmera e som</div>
              <Picker label="Câmera" value={CAMERA_LABELS[ui.camera]} onCycle={(d) => setUi((u) => ({ ...u, camera: cycleIn(cams, u.camera, d) }))} />
              <Picker label="Som" value={settings.soundOn ? 'Ligado' : 'Mudo'} onCycle={() => onSettings?.({ soundOn: !settings.soundOn })} />
              {settings.soundOn && (
                <>
                  {volRow('masterVolume', 'Volume geral')}
                  {volRow('engineVolume', 'Motores')}
                  {volRow('effectsVolume', 'Efeitos')}
                </>
              )}
              {!watching && (
                <>
                  <div className="pm-group">Assistências</div>
                  <Picker label="ABS" value={onOff(a.abs)} onCycle={() => toggle('abs')} />
                  <Picker label="Controle de tração" value={onOff(a.tc)} onCycle={() => toggle('tc')} />
                  <Picker label="Direção assistida" value={onOff(a.steering)} onCycle={() => toggle('steering')} />
                  <Picker label="Freio assistido" value={onOff(!!a.brake)} onCycle={() => toggle('brake')} />
                  {!kart && <Picker label="Câmbio" value={a.autoGear ? 'Automático' : 'Manual'} onCycle={() => toggle('autoGear')} />}
                </>
              )}
              {!kart && session.isRace && !watching && (
                <>
                  <div className="pm-group">Plano de box</div>
                  <Picker
                    label="Pneu na parada"
                    note={session.cfg.category.pitStopMandatory ? 'Parada obrigatória: dois compostos de pista seca' : undefined}
                    value={
                      <>
                        <span className="cdot" style={{ borderColor: COMPOUNDS[ui.pitPlan.compound].color }} /> {COMPOUNDS[ui.pitPlan.compound].label}
                      </>
                    }
                    onCycle={(d) => setUi((u) => ({ ...u, pitPlan: { ...u.pitPlan, compound: cycleIn(compounds, u.pitPlan.compound, d) } }))}
                  />
                  <Picker label="Trocar asa dianteira" note="+6 s na parada" value={ui.pitPlan.repair ? 'Sim' : 'Não'} onCycle={() => setUi((u) => ({ ...u, pitPlan: { ...u.pitPlan, repair: !u.pitPlan.repair } }))} />
                </>
              )}
            </div>
          </div>
        )}
        <div className="modal-hints">
          <Hint pad="A" k="Enter" label="Selecionar" />
          <Hint pad="B" k="Esc" label={confirm ? 'Voltar' : 'Continuar'} />
          <span className="muted pm-dpad">◀ ▶ muda o ajuste · ▲ ▼ navega</span>
        </div>
      </div>
    </div>
  );
}

function RetireCard({ session, ui, setUi, onFinish, onFlashback }: { session: RaceSession; ui: RaceUi; setUi: Props['setUi']; onFinish: () => void; onFlashback?: () => void }) {
  const me = session.player;
  if (!me) return null;
  const lapsLeft = Math.max(0, session.cfg.laps - session.leaderLap);
  const watch = () => {
    const lead = session.leaderboard().find((c) => !c.retired);
    setUi((u) => ({ ...u, retireCard: false, watch: true, spectateIdx: lead?.idx ?? u.spectateIdx, speedUp: 1 }));
  };
  void ui;
  return (
    <div className="hud-modal retire">
      <div className="retire-card">
        <div className="retire-stripe" />
        <div className="eyebrow">Fim de prova para você</div>
        <h2 className="display">Abandono</h2>
        <div className="retire-reason">{me.dnfReason || 'Acidente'}</div>
        <p className="dim">
          Volta {Math.max(1, me.lap + 1)} de {session.cfg.laps}
          {lapsLeft > 0 ? ` · faltam ${lapsLeft} volta${lapsLeft > 1 ? 's' : ''} para o líder` : ''}. O resultado conta como DNF.
        </p>
        <div className="pm-list retire-actions">
          {onFlashback && (
            <button className="pm-item primary" autoFocus onClick={onFlashback}>
              Flashback: voltar antes do acidente
            </button>
          )}
          <button className={'pm-item' + (onFlashback ? '' : ' primary')} autoFocus={!onFlashback} onClick={watch}>
            Assistir ao resto da corrida
          </button>
          <button
            className="pm-item"
            onClick={() => {
              session.phase = 'done';
              onFinish();
            }}
          >
            Avançar até o resultado
          </button>
        </div>
        <div className="modal-hints">
          <Hint pad="A" k="Enter" label="Selecionar" />
        </div>
      </div>
    </div>
  );
}

function WatchBar({ session, ui }: { session: RaceSession; ui: RaceUi }) {
  const c = session.cars[ui.spectateIdx];
  if (!c) return null;
  return (
    <div className="watch-bar">
      <span className="watch-live">Assistindo</span>
      <b>
        P{c.position} {c.entry.name}
      </b>
      <span className="watch-team" style={{ borderColor: c.entry.colors.primary }}>#{c.entry.number}</span>
      <span className="watch-sep" />
      <Hint pad="LB" k="Q" label="" />
      <Hint pad="RB" k="E" label="Trocar piloto" />
      <Hint pad="X" k="P" label={`Velocidade ${ui.speedUp}x`} />
      <Hint pad="START" k="Esc" label="Menu" />
    </div>
  );
}

function ReplayBar({ session, ui, setUi, replay }: { session: RaceSession; ui: RaceUi; setUi: Props['setUi']; replay: React.MutableRefObject<ReplayCtl> }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 200);
    return () => clearInterval(id);
  }, []);
  const rc = replay.current;
  const r = ui.replay;
  const set = (p: Partial<RaceUi['replay']>) => setUi((u) => ({ ...u, replay: { ...u.replay, ...p } }));
  const focusCar = session.cars[r.focus];
  const order = session.leaderboard();
  const idx = order.findIndex((c) => c.idx === r.focus);
  const step = (d: number) => set({ focus: order[(idx + d + order.length) % order.length].idx });
  return (
    <div className="hud">
      <div className="replay-tag">REPLAY</div>
      <div className="replay-focus">
        <span className="tbar" style={{ background: focusCar?.entry.colors.primary }} />
        <b>{focusCar?.entry.name}</b>
        <span className="muted">P{focusCar?.position}</span>
      </div>
      <div className="replay-bar">
        <button className="hud-mini" onClick={() => set({ playing: !r.playing })}>
          {r.playing ? '❚❚' : '▶'}
        </button>
        <input type="range" min={rc.buf.start} max={rc.buf.end} step={0.05} value={rc.t} onChange={(e) => (rc.t = Number(e.target.value))} style={{ flex: 1 }} />
        {[0.25, 0.5, 1, 2].map((sp) => (
          <button key={sp} className={'hud-mini' + (r.speed === sp ? ' on' : '')} onClick={() => set({ speed: sp })}>
            {sp}x
          </button>
        ))}
        <span className="sep" />
        {(['tv', 'perseguicao', 'helicoptero'] as const).map((c) => (
          <button key={c} className={'hud-mini' + (r.cam === c ? ' on' : '')} onClick={() => set({ cam: c })}>
            {c === 'tv' ? 'TV' : c === 'perseguicao' ? 'Perseguição' : 'Aérea'}
          </button>
        ))}
        <span className="sep" />
        <button className="hud-mini" onClick={() => step(-1)} title="Piloto anterior">
          ◀
        </button>
        <button className="hud-mini" onClick={() => step(1)} title="Próximo piloto">
          ▶
        </button>
        <span className="sep" />
        <button className="hud-mini" onClick={() => set({ active: false })}>
          Sair do replay
        </button>
      </div>
    </div>
  );
}

function DoneOverlay({ session, board, me, onContinue, onReplay }: { session: RaceSession; board: RaceCar[]; me: RaceCar | null; onContinue: () => void; onReplay?: () => void }) {
  const res = useMemo(() => session.result(), [session]);
  const byId = new Map(board.map((c) => [c.entry.driverId, c]));
  const myEntry = res.entries.find((e) => e.driverId === me?.entry.driverId);
  return (
    <div className="hud-modal">
      <div className="modal-card wide">
        <div className="eyebrow">{SESSION_LABELS[session.cfg.type]} · resultado</div>
        <h2 className="display" style={{ fontSize: 46, margin: '6px 0 4px' }}>
          {myEntry ? (myEntry.status === 'dnf' ? 'Abandono' : `${myEntry.position}º lugar`) : 'Fim da sessão'}
        </h2>
        {myEntry && myEntry.points > 0 && <div className="good" style={{ fontWeight: 700 }}>+{myEntry.points} pontos</div>}
        <div className="done-table">
          {res.entries.slice(0, 12).map((e) => {
            const c = byId.get(e.driverId)!;
            return (
              <div key={e.driverId} className={'done-row' + (c === me ? ' me' : '')}>
                <span className={'tpos' + (e.position <= 3 ? ` p${e.position}` : '')}>{e.position}</span>
                <span className="tbar" style={{ background: c.entry.colors.primary }} />
                <span className="tname">{c.entry.name}</span>
                <span className="mono dim">{e.status === 'dnf' ? 'DNF' : session.isRace ? (e.position === 1 ? fmtLap(e.totalTime) : `+${((e.totalTime ?? 0) - (res.entries[0].totalTime ?? 0)).toFixed(3)}`) : fmtLap(e.bestLap)}</span>
                {e.points > 0 && <span className="good mono">+{e.points}</span>}
              </div>
            );
          })}
        </div>
        <div className="row" style={{ gap: 10 }}>
          <button className="btn primary lg" autoFocus onClick={onContinue}>
            Continuar
          </button>
          {onReplay && (
            <button className="btn lg" onClick={onReplay}>
              ▶ Ver replay
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

