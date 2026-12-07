// Corrida 3D: cena, loop de simulação, câmeras, áudio, efeitos e HUD.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sky, Environment, Lightformer, PerformanceMonitor } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, SMAA, BrightnessContrast, HueSaturation } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { RaceConfig, RaceSession as RS } from './race/raceSession';
import { RaceSession } from './race/raceSession';
import { buildTrackScene } from './render/trackScene';
import type { Quality } from './render/trackScene';
import { buildCar, buildSafetyCar } from './render/carModel';
import type { CarRig } from './render/carModel';
import { Particles, Rain, SkidMarks } from './render/effects';
import { buildRacingLine } from './render/racingLine';
import { ReplayBuffer } from './replay';
import { attachInput, readControls, rumble, clearPressed, setPadCalibration } from './input';
import { RaceAudio } from './audio/raceAudio';
import { Hud } from './hud/Hud';
import { buildMfd, mfdInput } from './hud/Mfd';
import type { CameraMode, SessionResult, Settings } from '../game/types';
import { sampleAt } from './track/trackModel';
import type { Compound } from './vehicle/vehicle';

export interface RaceViewProps {
  config: RaceConfig;
  settings: Settings;
  title: string;
  subtitle: string;
  onFinish: (result: SessionResult, session: RS) => void;
  onQuit: () => void;
  onSettings?: (s: Partial<Settings>) => void;
  onRestart?: () => void;
}

const CAMERA_ORDER: CameraMode[] = ['perseguicao', 'perseguicao-longe', 'capo', 'cockpit', 'tv'];
export const CAMERA_LABELS: Record<CameraMode, string> = {
  perseguicao: 'Perseguição',
  'perseguicao-longe': 'Perseguição longa',
  capo: 'Capô',
  cockpit: 'Cockpit',
  tv: 'TV',
};

export interface RaceUi {
  paused: boolean;
  camera: CameraMode;
  pitPlan: { compound: Compound; repair: boolean };
  speedUp: number;
  spectateIdx: number;
  watch: boolean; // depois do abandono: assistindo à corrida
  mfd: { open: boolean; page: number; row: number; until: number }; // painel de corrida
  retireCard: boolean;
  replay: { active: boolean; playing: boolean; speed: number; cam: 'tv' | 'perseguicao' | 'helicoptero'; focus: number };
  lowFps?: number;
}

export interface ReplayCtl {
  buf: ReplayBuffer;
  t: number;
}

// Reiniciar a sessão remonta a corrida inteira com a mesma configuração
export function RaceView(props: RaceViewProps) {
  const [run, setRun] = useState(0);
  return <RaceRun key={run} {...props} onRestart={() => setRun((r) => r + 1)} />;
}

function RaceRun(props: RaceViewProps) {
  const { config, settings } = props;
  const session = useMemo(() => new RaceSession(config), [config]);
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __race: RS }).__race = session;
  }, [session]);
  const [ui, setUi] = useState<RaceUi>({
    paused: false,
    camera: settings.camera,
    pitPlan: { compound: config.track.def.kind === 'kart' ? 'medio' : session.wetness > 0.3 ? 'chuva' : 'medio', repair: false },
    speedUp: 1,
    spectateIdx: session.player?.idx ?? 0,
    watch: false,
    retireCard: false,
    mfd: { open: false, page: 0, row: 0, until: 0 },
    replay: { active: false, playing: true, speed: 1, cam: 'tv', focus: session.player?.idx ?? 0 },
  });
  const replay = useRef<ReplayCtl>({ buf: new ReplayBuffer(config.entries.length), t: 0 });
  const uiRef = useRef(ui);
  uiRef.current = ui;
  const finishedRef = useRef(false);
  const [done, setDone] = useState(false);
  const fastHud = useRef<FastHudRefs>({});

  useEffect(() => {
    const detach = attachInput();
    clearPressed();
    return detach;
  }, []);

  useEffect(() => {
    session.setPlayerPitPlan(ui.pitPlan.compound, ui.pitPlan.repair);
  }, [ui.pitPlan, session]);

  useEffect(() => {
    setPadCalibration({ deadzone: settings.padDeadzone, linearity: settings.padLinearity, saturation: settings.padSaturation, trigger: settings.triggerDeadzone, vibration: settings.vibration });
  }, [settings.padDeadzone, settings.padLinearity, settings.padSaturation, settings.triggerDeadzone, settings.vibration]);

  const quality = settings.graphics as Quality;
  const baseDpr = quality === 'baixo' ? 0.75 : quality === 'medio' ? 1 : Math.min(window.devicePixelRatio, quality === 'ultra' ? 2 : 1.5);
  // resolução adaptativa: cai um pouco quando o FPS não aguenta e volta quando sobra desempenho
  const [dprScale, setDprScale] = useState(1);
  const dpr = Math.max(0.6, baseDpr * dprScale);

  const onDone = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setDone(true);
  };
  useEffect(() => {
    const id = setInterval(() => {
      if (session.phase === 'done' && !finishedRef.current) {
        finishedRef.current = true;
        setDone(true);
      }
      // abandono: depois de um instante oferece assistir ou avançar até o fim
      const me = session.player;
      if (me && me.retired && session.isRace && !session.cfg.spectate && session.phase !== 'done' && session.time - me.retiredAt > 2.2) {
        setUi((u) => (u.watch || u.retireCard ? u : { ...u, retireCard: true }));
      }
    }, 300);
    return () => clearInterval(id);
  }, [session]);

  // navegação de menus por controle só quando não está pilotando
  useEffect(() => {
    document.body.dataset.nav = ui.paused || done || ui.replay.active || ui.retireCard ? 'on' : 'off';
    return () => {
      delete document.body.dataset.nav;
    };
  }, [ui.paused, done, ui.replay.active, ui.retireCard]);

  // carregamento: mostra a tela antes de montar a cena (que é pesada)
  const [mounted, setMounted] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setMounted(true), 60);
    return () => clearTimeout(id);
  }, []);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000' }}>
      {!ready && <LoadingScreen title={props.title} subtitle={props.subtitle} session={session} />}
      {mounted && (
      <Canvas
        shadows={quality !== 'baixo' ? 'soft' : false}
        dpr={dpr}
        gl={{ antialias: quality === 'baixo', powerPreference: 'high-performance', stencil: false }}
        camera={{ fov: 62, near: 0.08, far: 9000, position: [0, 5, 10] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 0.92;
        }}
      >
        <SceneContent session={session} settings={settings} uiRef={uiRef} setUi={setUi} quality={quality} fastHud={fastHud} onDone={onDone} replay={replay} onReady={() => setReady(true)} />
        <PerformanceMonitor onDecline={() => setDprScale((f) => Math.max(0.6, f - 0.15))} onIncline={() => setDprScale((f) => Math.min(1, f + 0.1))} flipflops={4} />
      </Canvas>
      )}
      <Hud
        session={session}
        ui={ui}
        setUi={setUi}
        settings={settings}
        title={props.title}
        subtitle={props.subtitle}
        fastHud={fastHud}
        replay={replay}
        done={done}
        onFinish={() => props.onFinish(session.result(), session)}
        onQuit={props.onQuit}
        onSettings={props.onSettings}
        onRestart={props.onRestart}
      />
    </div>
  );
}

export interface FastHudRefs {
  speed?: HTMLElement | null;
  gear?: HTMLElement | null;
  rpm?: HTMLElement | null;
  leds?: HTMLElement | null;
  thr?: HTMLElement | null;
  brk?: HTMLElement | null;
  laptime?: HTMLElement | null;
  delta?: HTMLDivElement | null;
}

interface SceneProps {
  session: RS;
  settings: Settings;
  uiRef: React.MutableRefObject<RaceUi>;
  setUi: React.Dispatch<React.SetStateAction<RaceUi>>;
  quality: Quality;
  fastHud: React.MutableRefObject<FastHudRefs>;
  onDone: () => void;
  replay: React.MutableRefObject<ReplayCtl>;
  onReady: () => void;
}

const TIPS = [
  'Freie em linha reta e solte o freio aos poucos ao entrar na curva.',
  'Pneus frios têm menos aderência: cuidado na primeira volta.',
  'Na chuva, fuja da linha emborrachada: ela fica mais escorregadia.',
  'No vácuo de outro carro você ganha velocidade na reta.',
  'Ultrapassar sob bandeira amarela ou safety car dá penalidade.',
  'Aperte P (ou X no controle) para chamar o box na próxima passagem.',
  'Limites de pista: três advertências viram 5 segundos de punição.',
];

function LoadingScreen({ title, subtitle, session }: { title: string; subtitle: string; session: RS }) {
  const tip = useMemo(() => TIPS[Math.floor(Math.random() * TIPS.length)], []);
  const t = session.track;
  let d = '';
  for (let i = 0; i < t.n; i += 4) d += (i ? 'L' : 'M') + t.x[i].toFixed(1) + ' ' + t.z[i].toFixed(1);
  const pad = 40;
  const vb = `${t.minX - pad} ${t.minZ - pad} ${t.maxX - t.minX + pad * 2} ${t.maxZ - t.minZ + pad * 2}`;
  const sw = Math.max(t.maxX - t.minX, t.maxZ - t.minZ) / 90;
  return (
    <div className="race-loading">
      <svg viewBox={vb} className="rl-map">
        <path d={d + 'Z'} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={sw * 2.4} strokeLinejoin="round" />
        <path d={d + 'Z'} fill="none" stroke="var(--accent)" strokeWidth={sw} strokeLinejoin="round" className="rl-draw" pathLength={1} />
      </svg>
      <div className="rl-info">
        <div className="eyebrow">{subtitle}</div>
        <div className="rl-title">{title}</div>
        <div className="rl-bar">
          <i />
        </div>
        <div className="rl-tip">
          <b>DICA</b> {tip}
        </div>
      </div>
    </div>
  );
}

function SceneContent({ session, settings, uiRef, setUi, quality, fastHud, onDone, replay, onReady }: SceneProps) {
  const { scene, camera, gl } = useThree();
  const t = session.track;
  const wet0 = session.wetness;
  const hi = quality === 'alto' || quality === 'ultra';

  const trackScene = useMemo(() => buildTrackScene(t, quality, session.isRace, session.cars.length), [t, quality, session]);
  const rigs = useMemo<CarRig[]>(
    () => session.cars.map((c) => buildCar(session.spec, c.entry.colors, c.entry.number, hi || c.isPlayer)),
    [session, hi],
  );
  const sc = useMemo(() => buildSafetyCar(), []);
  const fx = useMemo(() => {
    const smoke = new Particles(quality === 'baixo' ? 400 : 1400);
    const spray = new Particles(quality === 'baixo' ? 500 : 1800);
    const sparks = new Particles(300, true);
    const rain = new Rain(quality === 'baixo' ? 1200 : 3500);
    const skids = new SkidMarks(quality === 'baixo' ? 800 : 2500);
    return { smoke, spray, sparks, rain, skids };
  }, [quality]);
  const audioRef = useRef<RaceAudio | null>(null);
  const sunRef = useRef<THREE.DirectionalLight>(null);
  const camState = useRef({ pos: new THREE.Vector3(), look: new THREE.Vector3(), init: false, tvIdx: -1, tvSwitch: 0, shake: 0, back: false });
  const tvCams = useMemo(() => {
    const out: THREE.Vector3[] = [];
    const step = t.def.kind === 'kart' ? 70 : 170;
    for (let s = 20; s < t.length; s += step) {
      const p = sampleAt(t, s);
      const side = t.k[p.i] > 0 ? -1 : 1;
      const bar = side === 1 ? t.barrierL[p.i] : t.barrierR[p.i];
      const lat = side * (bar + 3);
      out.push(new THREE.Vector3(p.x + p.nx * lat, p.y + (t.def.kind === 'kart' ? 4 : 7), p.z + p.nz * lat));
    }
    return out;
  }, [t]);

  useEffect(() => {
    scene.add(trackScene.group);
    for (const r of rigs) scene.add(r.root);
    scene.add(fx.smoke.points, fx.spray.points, fx.sparks.points, fx.rain.lines, fx.skids.mesh);
    return () => {
      scene.remove(trackScene.group);
      for (const r of rigs) {
        scene.remove(r.root);
        r.dispose();
      }
      scene.remove(fx.smoke.points, fx.spray.points, fx.sparks.points, fx.rain.lines, fx.skids.mesh);
      trackScene.dispose();
      fx.smoke.dispose();
      fx.spray.dispose();
      fx.sparks.dispose();
      fx.rain.dispose();
      fx.skids.dispose();
    };
  }, [scene, trackScene, rigs, fx]);

  useEffect(() => {
    const kart = session.spec.kind === 'kart';
    const a = new RaceAudio(session.spec.cylinders, kart, useSettingsVolume.current, settings.engineVolume);
    a.setMix(settings.effectsVolume, settings.ambienceVolume, settings.engineVolume);
    audioRef.current = a;
    return () => {
      a.dispose();
      audioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);
  const masterVol = settings.soundOn ? settings.masterVolume : 0;
  const useSettingsVolume = useRef(masterVol);
  useEffect(() => {
    useSettingsVolume.current = masterVol;
    audioRef.current?.setVolume(masterVol);
    audioRef.current?.setMix(settings.effectsVolume, settings.ambienceVolume, settings.engineVolume);
  }, [masterVol, settings.effectsVolume, settings.ambienceVolume, settings.engineVolume]);

  // linha ideal (assistência)
  useEffect(() => {
    const mode = settings.racingLine;
    if (mode === 'desligada' || !session.player || session.cfg.spectate) return;
    const mesh = buildRacingLine(t, session.player.ai.profile, mode);
    scene.add(mesh);
    return () => {
      scene.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    };
  }, [settings.racingLine, session, t, scene]);

  useEffect(() => {
    const fogColor = new THREE.Color(wet0 > 0.3 ? '#8d959e' : '#b4c8dc');
    scene.fog = new THREE.Fog(fogColor, wet0 > 0.3 ? 120 : 700, wet0 > 0.3 ? 1500 : 5200);
    scene.background = fogColor;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
    return () => {
      scene.fog = null;
    };
  }, [scene, gl, wet0]);

  const tmp = useMemo(
    () => ({
      v: new THREE.Vector3(),
      v2: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      e: new THREE.Euler(0, 0, 0, 'YXZ'),
      lastGear: 1,
      skidTimer: 0,
      voiceAssign: 0,
      voiceIdx: [-1, -1, -1, -1] as number[],
      lastImpact: 0,
      lastLights: 0,
      hudTimer: 0,
      wasPaused: false,
    }),
    [],
  );

  const rbuf = useMemo(() => new Float32Array(9), []);
  const perfMon = useRef({ frames: 0, time: 0, checks: 0, warned: false });
  const readyRef = useRef(false);
  const replayFrame = (dt: number) => {
    const r = uiRef.current.replay;
    const rc = replay.current;
    const rb = rc.buf;
    if (rb.count < 2) return;
    rc.t = Math.min(rb.end, Math.max(rb.start, rc.t + dt * (r.playing ? r.speed : 0)));
    const tt = rc.t;
    if (!tmp.wasPaused) {
      audioRef.current?.setPaused(true);
      tmp.wasPaused = true;
    }
    let fx0 = 0;
    let fy0 = 0;
    let fz0 = 0;
    let fyaw = 0;
    for (let i = 0; i < session.cars.length; i++) {
      const rig = rigs[i];
      const hidden = rb.sample(tt, i, rbuf);
      rig.root.visible = !hidden;
      rig.root.position.set(rbuf[0], rbuf[1] + 0.06, rbuf[2]);
      rig.root.rotation.set(0, rbuf[3], 0);
      rig.body.rotation.set(rbuf[5], 0, -rbuf[6]);
      rig.wheels[0].rotation.x = rig.wheels[1].rotation.x = -rbuf[7];
      rig.wheels[2].rotation.x = rig.wheels[3].rotation.x = -rbuf[8];
      rig.steer[0].rotation.y = rig.steer[1].rotation.y = rbuf[4];
      if (i === r.focus) {
        fx0 = rbuf[0];
        fy0 = rbuf[1];
        fz0 = rbuf[2];
        fyaw = rbuf[3];
      }
    }
    if (rb.sampleSc(tt, rbuf)) {
      if (!sc.root.parent) scene.add(sc.root);
      sc.root.position.set(rbuf[0], rbuf[1] + 0.05, rbuf[2]);
      sc.root.rotation.set(0, rbuf[3], 0);
    } else if (sc.root.parent) scene.remove(sc.root);
    const cam = camera as THREE.PerspectiveCamera;
    const fwdX = -Math.sin(fyaw);
    const fwdZ = -Math.cos(fyaw);
    const cs = camState.current;
    const kart = session.spec.kind === 'kart';
    let fov = 50;
    if (r.cam === 'tv') {
      let best = 0;
      let bd = Infinity;
      for (let k = 0; k < tvCams.length; k++) {
        const c = tvCams[k];
        const d = (c.x - (fx0 + fwdX * 30)) ** 2 + (c.z - (fz0 + fwdZ * 30)) ** 2;
        if (d < bd) {
          bd = d;
          best = k;
        }
      }
      cs.tvSwitch -= dt;
      if (best !== cs.tvIdx && cs.tvSwitch <= 0) {
        cs.tvIdx = best;
        cs.tvSwitch = 2.2;
      }
      const c = tvCams[Math.max(0, cs.tvIdx)];
      cam.position.copy(c);
      cam.lookAt(fx0, fy0 + 0.6, fz0);
      const dist = Math.hypot(c.x - fx0, c.y - fy0, c.z - fz0);
      fov = THREE.MathUtils.clamp(2 * Math.atan(12 / dist) * (180 / Math.PI), 5, 55);
    } else if (r.cam === 'helicoptero') {
      cam.position.set(fx0 - fwdX * 30 + 25, fy0 + 45, fz0 - fwdZ * 30);
      cam.lookAt(fx0 + fwdX * 10, fy0, fz0 + fwdZ * 10);
      fov = 45;
    } else {
      const dist = kart ? 3.8 : 6.8;
      cam.position.set(fx0 - fwdX * dist, fy0 + (kart ? 1.6 : 2.1), fz0 - fwdZ * dist);
      cam.lookAt(fx0 + fwdX * 4, fy0 + 0.9, fz0 + fwdZ * 4);
      fov = 62;
    }
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 5);
    cam.updateProjectionMatrix();
    const sun = sunRef.current;
    if (sun) {
      sun.position.set(fx0 + 90, fy0 + 160, fz0 + 60);
      sun.target.position.set(fx0, fy0, fz0);
      sun.target.updateMatrixWorld();
    }
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const ui = uiRef.current;
    if (ui.replay.active) {
      replayFrame(dt);
      return;
    }
    // monitor de desempenho: sugere gráficos mais leves se o FPS ficar baixo
    const pm = perfMon.current;
    if (!ui.paused && rawDt > 0 && rawDt < 0.5) {
      pm.frames++;
      pm.time += rawDt;
      if (pm.time > 6) {
        const fps = pm.frames / pm.time;
        pm.frames = 0;
        pm.time = 0;
        pm.checks++;
        // sem avisos na tela: a resolução adaptativa cuida do desempenho
        void fps;
      }
    }
    const player = session.player;
    const watching = session.cfg.spectate || ui.watch;
    const focus = watching ? session.cars[ui.spectateIdx] ?? player : player;
    const ctl = readControls(dt, Math.abs(player?.v.u ?? 0) * 3.6);
    const menuOpen = ui.paused || ui.retireCard;
    if (ctl.pause && !ui.retireCard) setUi((u) => ({ ...u, paused: !u.paused }));
    if (!menuOpen && session.phase !== 'formation') {
      // painel de corrida (direcional / Tab, I, K, J, L, Enter)
      if (ctl.mfdPage || ctl.mfdRow || ctl.mfdValue || (ctl.mfdApply && ui.mfd.open)) mfdInput(buildMfd(session, ui, setUi), ui, setUi, ctl);
      else if (ui.mfd.open && performance.now() > ui.mfd.until) setUi((u) => ({ ...u, mfd: { ...u.mfd, open: false } }));
    }
    if (!menuOpen) {
      if (ctl.camera) setUi((u) => ({ ...u, camera: CAMERA_ORDER[(CAMERA_ORDER.indexOf(u.camera) + 1) % CAMERA_ORDER.length] }));
      if (ctl.reset && !watching) session.resetPlayer();
      if (ui.watch) {
        // assistindo: LB/RB (Q/E) troca o piloto, X (P) muda a velocidade
        if (ctl.shiftUp || ctl.shiftDown) {
          const order = session.leaderboard().filter((c) => !c.retired);
          if (order.length) {
            const i = Math.max(0, order.findIndex((c) => c.idx === ui.spectateIdx));
            const next = order[(i + (ctl.shiftUp ? 1 : -1) + order.length) % order.length];
            setUi((u) => ({ ...u, spectateIdx: next.idx }));
          }
        }
        if (ctl.pit) setUi((u) => ({ ...u, speedUp: u.speedUp >= 4 ? 1 : u.speedUp * 2 }));
        const cur = session.cars[ui.spectateIdx];
        if (cur && cur.retired) {
          const lead = session.leaderboard().find((c) => !c.retired);
          if (lead) setUi((u) => ({ ...u, spectateIdx: lead.idx }));
        }
      }
    }
    if (ctl.confirm && session.phase === 'formation' && !ui.paused) session.skipIntro();
    if (!readyRef.current) {
      readyRef.current = true;
      onReady();
    }
    const audio = audioRef.current;
    if (ui.paused !== tmp.wasPaused) {
      audio?.setPaused(ui.paused);
      tmp.wasPaused = ui.paused;
    }
    if (!ui.paused && session.phase !== 'done') {
      session.speedFactor = ui.speedUp;
      session.update(dt, ctl, ctl.pit && !ui.watch);
    }
    if (session.phase === 'done') onDone();
    else if (session.time - replay.current.buf.lastT >= 0.05)
      replay.current.buf.push(
        session.time,
        session.cars.map((c) => ({ x: c.v.x, y: c.v.y, z: c.v.z, yaw: c.v.yaw, steerAngle: c.v.steerAngle, pitch: c.v.pitch, roll: c.v.roll, wheelRot: c.v.wheelRot, hidden: c.retired && c.stuck > 8 })),
        session.scCar ? { x: session.scCar.x, y: session.scCar.y, z: session.scCar.z, yaw: session.scCar.yaw } : null,
      );

    // ---- carros ----
    const wet = session.wetness;
    for (let i = 0; i < session.cars.length; i++) {
      const c = session.cars[i];
      const v = c.v;
      const rig = rigs[i];
      const hidden = c.retired && c.stuck > 8;
      rig.root.visible = !hidden;
      if (hidden) continue;
      rig.root.position.set(v.x, v.y + 0.06, v.z);
      tmp.e.set(-Math.atan(v.proj.slope) * 0.0, v.yaw, 0);
      rig.root.rotation.set(0, v.yaw, 0);
      // inclinação com o terreno
      const slopePitch = Math.atan(v.proj.slope);
      const fwdDot = -(Math.sin(v.yaw) * t.tx[v.proj.index] + Math.cos(v.yaw) * t.tz[v.proj.index]);
      const shake = v.kerbBump > 0.1 && v.speed > 4 ? (Math.random() - 0.5) * 0.012 * Math.min(2, v.kerbBump) : 0;
      rig.body.rotation.set(v.pitch + slopePitch * fwdDot + shake * 0.5, 0, -v.roll + shake);
      rig.body.position.y = shake * 0.6;
      for (let w = 0; w < 4; w++) rig.wheels[w].rotation.x = -v.wheelRot[w];
      for (let w = 0; w < 2; w++) {
        rig.steer[w].rotation.y = v.steerAngle;
        rig.steer[w].rotation.x = slopePitch * fwdDot * 0;
      }
      if (rig.steeringWheel) rig.steeringWheel.rotation.z = v.steerAngle * 2.2;
      rig.rainLight.emissiveIntensity = wet > 0.2 ? (Math.sin(session.time * 12) > 0 ? 3 : 0.4) : v.brake > 0.3 && c.v.spec.kind === 'kart' ? 0 : 0;
      if (rig.frontWing) rig.frontWing.visible = v.damage.frontWing < 0.95;
      // efeitos de partículas
      const speed = v.speed;
      if (speed > 8 && wet > 0.15 && Math.random() < 0.5 + wet * 0.5) {
        const back = v.spec.wheelbase * v.spec.frontWeight + 0.4;
        const bx = v.x + Math.sin(v.yaw) * back;
        const bz = v.z + Math.cos(v.yaw) * back;
        const sp = Math.min(1, speed / 50) * wet;
        fx.spray.emit(bx + (Math.random() - 0.5) * 1.2, v.y + 0.3, bz + (Math.random() - 0.5) * 1.2, v.vx * 0.6, 0.6 + Math.random(), v.vz * 0.6, 1.2 + sp * 2, 3 + sp * 4, 0.9 + sp, 0.18 + sp * 0.25, 0.85, 0.88, 0.92, 1.8);
      }
      const slide = Math.max(v.lockF, v.lockR, v.spinR, Math.max(0, Math.abs(v.slipA[2]) - v.spec.peakSlip * 0.8) * 4);
      if (slide > 0.35 && speed > 3 && wet < 0.3) {
        if (Math.random() < 0.6) {
          const back = v.spec.wheelbase * v.spec.frontWeight;
          fx.smoke.emit(v.x + Math.sin(v.yaw) * back, v.y + 0.25, v.z + Math.cos(v.yaw) * back, v.vx * 0.2, 0.4, v.vz * 0.2, 0.8, 2.5, 1.6, 0.25 * slide, 0.92, 0.92, 0.94, 1.2);
        }
        tmp.skidTimer += dt;
        if (tmp.skidTimer > 0.03 && hi) {
          const a2 = v.spec.wheelbase * (1 - v.spec.frontWeight);
          const b2 = v.spec.wheelbase * v.spec.frontWeight;
          for (let w = 0; w < 4; w++) {
            const front = w < 2;
            if (front && v.lockF < 0.3 && slide < 0.6) continue;
            const side = w % 2 === 0 ? -1 : 1;
            const along = front ? -a2 : b2;
            const lx = Math.cos(v.yaw) * side * (v.spec.trackWidth / 2) + -Math.sin(v.yaw) * -along;
            const lz = -Math.sin(v.yaw) * side * (v.spec.trackWidth / 2) + -Math.cos(v.yaw) * -along;
            fx.skids.add(v.x + lx, v.y, v.z + lz, Math.atan2(v.vx, v.vz), v.spec.kind === 'kart' ? 0.16 : 0.3, Math.max(0.3, speed * 0.04));
          }
        }
      }
      if (c.v.offTrackWheels >= 2 && speed > 5 && (c.v.surface.includes('gravel') || c.v.surface.includes('grass'))) {
        const gravel = c.v.surface.includes('gravel');
        if (Math.random() < 0.7) fx.smoke.emit(v.x, v.y + 0.3, v.z, v.vx * 0.3 + (Math.random() - 0.5) * 2, 1 + Math.random(), v.vz * 0.3 + (Math.random() - 0.5) * 2, 1, 3, 1.4, gravel ? 0.45 : 0.25, gravel ? 0.72 : 0.45, gravel ? 0.64 : 0.4, gravel ? 0.5 : 0.25, 1.4, -0.5);
      }
      if (v.impactTimer > 0.28 && v.impact > 4) {
        for (let k = 0; k < 14; k++) fx.sparks.emit(v.x, v.y + 0.3, v.z, (Math.random() - 0.5) * 12, Math.random() * 5, (Math.random() - 0.5) * 12, 0.25, -0.2, 0.5, 1, 1, 0.65, 0.2, 1, 9);
        if (c === player && audio && session.time - tmp.lastImpact > 0.25) {
          tmp.lastImpact = session.time;
          audio.impact(v.impact);
          rumble(Math.min(1, v.impact / 15), 0.6, 250);
        }
      }
    }
    fx.smoke.update(dt);
    fx.spray.update(dt);
    fx.sparks.update(dt);

    // safety car
    if (session.scCar) {
      if (!sc.root.parent) scene.add(sc.root);
      sc.root.position.set(session.scCar.x, session.scCar.y + 0.05, session.scCar.z);
      sc.root.rotation.set(0, session.scCar.yaw, 0);
      const on = Math.sin(session.time * 14) > 0;
      sc.lights[0].emissiveIntensity = on ? 4 : 0.2;
      sc.lights[1].emissiveIntensity = on ? 0.2 : 4;
    } else if (sc.root.parent) scene.remove(sc.root);

    // luzes de largada e painéis dos fiscais
    for (let k = 0; k < 5; k++) trackScene.startLights[k].emissiveIntensity = session.phase === 'lights' && session.lightsOn > k ? 6 : 0;
    if (session.phase === 'lights' && session.lightsOn !== tmp.lastLights) {
      tmp.lastLights = session.lightsOn;
      if (session.lightsOn > 0) audio?.beep(440, 0.12, 0.12);
    }
    if (session.phase === 'green' && tmp.lastLights === 5) {
      tmp.lastLights = 0;
      audio?.beep(880, 0.35, 0.16);
    }
    for (const mp of trackScene.marshalPanels) {
      let color = '#000000';
      let inten = 0;
      if (session.phase === 'sc' || session.phase === 'vsc') {
        color = '#ffd000';
        inten = Math.sin(session.time * 8) > 0 ? 3 : 0.5;
      } else if (session.inYellow(mp.s + 120)) {
        color = '#ffd000';
        inten = Math.sin(session.time * 8) > 0 ? 3 : 0.4;
      } else if (session.phase === 'red') {
        color = '#ff1a1a';
        inten = 3;
      } else if (session.phase === 'green' && session.raceTime < 20 && session.isRace) {
        color = '#00ff55';
        inten = 2;
      }
      mp.mat.emissive.set(color);
      mp.mat.emissiveIntensity = inten;
    }
    trackScene.setWetness(wet);

    // ---- câmera ----
    if (focus) {
      const v = focus.v;
      const cs = camState.current;
      const fwdX = -Math.sin(v.yaw);
      const fwdZ = -Math.cos(v.yaw);
      const kart = v.spec.kind === 'kart';
      const mode = ui.camera;
      const cam = camera as THREE.PerspectiveCamera;
      let fov = 62;
      const back = ctl.lookBack ? -1 : 1;
      if (session.phase === 'formation') {
        // apresentação cinematográfica do grid
        const tt = 7 - session.introTimer;
        const sp = kart ? 0.55 : 1;
        if (tt < 2.6) {
          // vista alta passando sobre o grid
          const a = -0.6 + tt * 0.28;
          cam.position.set(v.x + Math.cos(a) * 34 * sp + fwdX * 30 * sp, v.y + 16 * sp, v.z + Math.sin(a) * 34 * sp + fwdZ * 30 * sp);
          cam.lookAt(v.x + fwdX * 6, v.y, v.z + fwdZ * 6);
          fov = 52;
        } else if (tt < 4.8) {
          // rasante lateral ao longo do grid
          const k = (tt - 2.6) / 2.2;
          const lx = -Math.cos(v.yaw);
          const lz = Math.sin(v.yaw);
          const along = (24 - k * 30) * sp;
          cam.position.set(v.x + fwdX * along + lx * 6 * sp, v.y + 1.1, v.z + fwdZ * along + lz * 6 * sp);
          cam.lookAt(v.x + fwdX * (along - 8 * sp), v.y + 0.6, v.z + fwdZ * (along - 8 * sp));
          fov = 46;
        } else {
          // gira ao redor do seu carro e encosta atrás dele
          const k = Math.min(1, (tt - 4.8) / 2.2);
          const a = Math.PI * (1 - k) + Math.PI;
          const r = (9 - 3.4 * k) * sp;
          const ax = Math.cos(v.yaw + a) * r;
          const az = -Math.sin(v.yaw + a) * r;
          cam.position.set(v.x + (ax * (1 - k) + -fwdX * r * k), v.y + (3.4 - 1.4 * k) * sp, v.z + (az * (1 - k) + -fwdZ * r * k));
          cam.lookAt(v.x, v.y + 0.7, v.z);
          fov = 55;
        }
        cs.init = false;
        cam.fov = fov;
      } else if (ctl.lookBack) {
        // olhar para trás: corte seco para uma câmera à frente do carro virada para trás
        const ahead = kart ? 2.6 : 4.4;
        const h = kart ? 1.25 : 1.55;
        cam.position.set(v.x + fwdX * ahead, v.y + h, v.z + fwdZ * ahead);
        cam.lookAt(v.x - fwdX * 26, v.y + (kart ? 0.5 : 0.7), v.z - fwdZ * 26);
        cam.rotateZ(-v.roll * 0.3);
        fov = 64;
        cs.back = true;
        cs.init = false;
      } else if (mode === 'perseguicao' || mode === 'perseguicao-longe') {
        const far = mode === 'perseguicao-longe' ? 1.55 : 1;
        const dist = (kart ? 3.7 : 6.6) * far;
        const height = (kart ? 1.55 : 2.1) * far;
        // segue a direção da velocidade parcialmente (sensação de deriva)
        const vel = Math.hypot(v.vx, v.vz);
        let dirX = fwdX;
        let dirZ = fwdZ;
        if (vel > 3) {
          dirX = fwdX * 0.75 + (v.vx / vel) * 0.25;
          dirZ = fwdZ * 0.75 + (v.vz / vel) * 0.25;
          const l = Math.hypot(dirX, dirZ);
          dirX /= l;
          dirZ /= l;
        }
        tmp.v.set(v.x - dirX * dist * back, v.y + height, v.z - dirZ * dist * back);
        tmp.v2.set(v.x + fwdX * 4 * back, v.y + (kart ? 0.7 : 0.95), v.z + fwdZ * 4 * back);
        if (!cs.init) {
          // volta do retrovisor (ou troca de câmera) sem varrer a cena
          cs.pos.copy(tmp.v);
          cs.look.copy(tmp.v2);
          cs.init = true;
          cs.back = false;
        }
        const k = 1 - Math.exp(-dt * 9);
        cs.pos.lerp(tmp.v, k);
        cs.pos.y = Math.max(cs.pos.y, v.y + 0.6);
        cam.position.copy(cs.pos);
        tmp.v2.set(v.x + fwdX * 4 * back, v.y + (kart ? 0.7 : 0.95), v.z + fwdZ * 4 * back);
        cs.look.lerp(tmp.v2, 1 - Math.exp(-dt * 14));
        if (cs.look.lengthSq() === 0) cs.look.copy(tmp.v2);
        cam.lookAt(cs.look);
        fov = 60 + Math.min(14, v.speed * 0.13);
      } else if (mode === 'cockpit' || mode === 'capo') {
        const rig = rigs[focus.idx];
        const local = mode === 'cockpit' ? (kart ? new THREE.Vector3(0, 1.08, 0.1) : new THREE.Vector3(0, 0.86, 0.02)) : kart ? new THREE.Vector3(0, 1.25, 0.35) : new THREE.Vector3(0, 1.12, 0.3);
        rig.body.updateWorldMatrix(true, false);
        tmp.v.copy(local).applyMatrix4(rig.body.matrixWorld);
        cs.shake = Math.max(cs.shake * 0.9, v.kerbBump * 0.012 + v.speed * 0.00012);
        tmp.v.x += (Math.random() - 0.5) * cs.shake;
        tmp.v.y += (Math.random() - 0.5) * cs.shake;
        cam.position.copy(tmp.v);
        tmp.v2.set(v.x + fwdX * 30 * back, v.y + (kart ? 0.6 : 0.55), v.z + fwdZ * 30 * back);
        cam.lookAt(tmp.v2);
        cam.rotateZ(-v.roll * 0.4);
        fov = mode === 'cockpit' ? 72 : 66;
        cs.init = false;
      } else {
        // TV: câmera mais próxima à frente do carro
        let best = -1;
        let bd = Infinity;
        for (let k = 0; k < tvCams.length; k++) {
          const c = tvCams[k];
          const d = (c.x - (v.x + fwdX * 30)) ** 2 + (c.z - (v.z + fwdZ * 30)) ** 2;
          if (d < bd) {
            bd = d;
            best = k;
          }
        }
        cs.tvSwitch -= dt;
        if (best !== cs.tvIdx && cs.tvSwitch <= 0) {
          cs.tvIdx = best;
          cs.tvSwitch = 2.5;
        }
        const c = tvCams[Math.max(0, cs.tvIdx)];
        cam.position.copy(c);
        tmp.v2.set(v.x, v.y + 0.6, v.z);
        cam.lookAt(tmp.v2);
        const dist = c.distanceTo(tmp.v2);
        fov = THREE.MathUtils.clamp(2 * Math.atan(14 / dist) * (180 / Math.PI), 6, 60);
        cs.init = false;
      }
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 4);
      cam.updateProjectionMatrix();

      // sol e sombras acompanham o carro em foco
      const sun = sunRef.current;
      if (sun) {
        // a câmera de sombra cobre a área ao redor do carro em foco (atualizada uma vez)
        const sc = sun.shadow.camera as THREE.OrthographicCamera;
        if (sc.right !== 80) {
          sc.left = -80;
          sc.right = 80;
          sc.top = 80;
          sc.bottom = -80;
          sc.near = 20;
          sc.far = 420;
          sc.updateProjectionMatrix();
          sun.shadow.bias = -0.00025;
          sun.shadow.normalBias = 0.03;
        }
        // encaixa a posição na grade de texels para a sombra não "tremer" com o movimento
        const texel = 160 / sun.shadow.mapSize.x;
        const cx = Math.round(v.x / texel) * texel;
        const cz = Math.round(v.z / texel) * texel;
        sun.position.set(cx + 90, v.y + 160, cz + 60);
        sun.target.position.set(cx, v.y, cz);
        sun.target.updateMatrixWorld();
      }

      // chuva
      fx.rain.update(dt, cam.position.x, cam.position.y, cam.position.z, session.rainIntensity, v.vx, v.vz);

      // ---- áudio ----
      if (audio) {
        const p = focus;
        const pv = p.v;
        const interior = mode === 'cockpit' || mode === 'capo';
        audio.player.update(pv.rpm, Math.max(pv.throttle, 0.05), settings.engineVolume * (p.pit.state === 'stopped' ? 0.3 : 1), pv.limiter);
        if (pv.gear !== tmp.lastGear) {
          if (pv.gear > tmp.lastGear) audio.shift();
          tmp.lastGear = pv.gear;
        }
        const squeal = Math.max(0, Math.abs(pv.slipA[0]) / pv.spec.peakSlip - 0.85, Math.abs(pv.slipA[2]) / (pv.spec.peakSlip / 1.32) - 0.85, pv.lockF, pv.spinR) * (pv.offTrackWheels > 1 ? 0 : 1) * (1 - wet);
        audio.ambience(pv.speed, Math.min(1, squeal) * Math.min(1, pv.speed / 8), session.rainIntensity, 0.6, pv.kerbBump, interior);
        audio.setListener(cam.position.x, cam.position.y, cam.position.z, fwdX, 0, fwdZ);
        // vozes 3D dos rivais mais próximos
        tmp.voiceAssign -= dt;
        if (tmp.voiceAssign <= 0) {
          tmp.voiceAssign = 0.4;
          const near = session.cars
            .filter((c) => c !== p && !c.retired)
            .map((c) => ({ i: c.idx, d: (c.v.x - pv.x) ** 2 + (c.v.z - pv.z) ** 2 }))
            .sort((x, y) => x.d - y.d)
            .slice(0, audio.others.length);
          tmp.voiceIdx = near.map((n) => n.i);
        }
        for (let k = 0; k < audio.others.length; k++) {
          const idx = tmp.voiceIdx[k];
          const voice = audio.others[k];
          if (idx === undefined || idx < 0) {
            voice.update(1000, 0, 0, false);
            continue;
          }
          const o = session.cars[idx].v;
          voice.update(o.rpm, Math.max(0.1, o.throttle), settings.engineVolume * 0.9, o.limiter);
          voice.setPosition(o.x, o.y + 0.5, o.z);
        }
      }
      if (player && !session.cfg.spectate && player.v.kerbBump > 0.4 && player.v.speed > 5) rumble(0, Math.min(1, player.v.kerbBump * 0.4), 60);

      // ---- HUD rápido ----
      const h = fastHud.current;
      const pv = focus.v;
      const kmh = Math.abs(pv.u) * 3.6;
      if (h.speed) h.speed.textContent = String(Math.round(settings.units === 'mph' ? kmh * 0.621 : kmh));
      if (h.gear) h.gear.textContent = pv.gear === -1 ? 'R' : pv.gear === 0 ? 'N' : String(pv.gear);
      const rpmFrac = (pv.rpm - pv.spec.idleRpm) / (pv.spec.maxRpm - pv.spec.idleRpm);
      if (h.rpm) h.rpm.style.transform = `scaleX(${Math.max(0, Math.min(1, rpmFrac))})`;
      if (h.leds) {
        const lit = Math.max(0, Math.min(10, Math.round((rpmFrac - 0.72) / 0.026)));
        const kids = h.leds.children;
        for (let k = 0; k < kids.length; k++) (kids[k] as HTMLElement).dataset.on = k < lit ? (pv.limiter ? 'blink' : '1') : '0';
      }
      if (h.thr) h.thr.style.transform = `scaleY(${pv.throttle})`;
      if (h.brk) h.brk.style.transform = `scaleY(${pv.brake})`;
      if (h.laptime) h.laptime.textContent = focus.lap >= 0 && session.phase !== 'lights' ? fmtRun(session.time - focus.lapStart) : '—';
    }
  });

  const sunI = wet0 > 0.3 ? 0.9 : 2.6;
  const shadowSize = quality === 'ultra' ? 4096 : quality === 'alto' ? 2048 : 1024;
  return (
    <>
      <Sky distance={4500} sunPosition={[400, wet0 > 0.3 ? 120 : 150, 200]} turbidity={wet0 > 0.3 ? 18 : 1.8} rayleigh={wet0 > 0.3 ? 4 : 3.2} mieCoefficient={wet0 > 0.3 ? 0.006 : 0.0025} mieDirectionalG={0.85} />
      <hemisphereLight args={[wet0 > 0.3 ? '#9aa3ad' : '#cfe3ff', '#4a5a3a', wet0 > 0.3 ? 1.1 : 0.85]} />
      <directionalLight
        ref={sunRef}
        intensity={sunI}
        color={wet0 > 0.3 ? '#dfe6ee' : '#fff3e0'}
        castShadow={quality !== 'baixo'}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-70}
        shadow-camera-right={70}
        shadow-camera-top={70}
        shadow-camera-bottom={-70}
        shadow-camera-near={10}
        shadow-camera-far={400}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={2} position={[0, 20, 0]} rotation-x={Math.PI / 2} scale={[60, 60, 1]} color={wet0 > 0.3 ? '#b8c0c8' : '#ffffff'} />
        <Lightformer intensity={1.2} position={[30, 6, 0]} rotation-y={-Math.PI / 2} scale={[40, 6, 1]} color="#dfe9ff" />
        <Lightformer intensity={1.2} position={[-30, 6, 0]} rotation-y={Math.PI / 2} scale={[40, 6, 1]} color="#fff1dd" />
        <Lightformer intensity={0.6} position={[0, -5, 0]} rotation-x={-Math.PI / 2} scale={[60, 60, 1]} color="#3a4a30" />
      </Environment>
      {quality !== 'baixo' && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={quality === 'ultra' ? 0.75 : 0.55} luminanceThreshold={0.88} luminanceSmoothing={0.2} mipmapBlur />
          <HueSaturation saturation={wet0 > 0.3 ? -0.12 : 0.08} />
          <BrightnessContrast contrast={0.06} />
          <Vignette eskil={false} offset={0.25} darkness={0.55} />
          <SMAA />
        </EffectComposer>
      )}
    </>
  );
}

function fmtRun(t: number) {
  if (!isFinite(t) || t < 0) return '—';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
