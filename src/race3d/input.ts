// Entrada do jogador: teclado e controle (Gamepad API), com suavização de direção.
import type { VehicleInput } from './vehicle/vehicle';

export interface Controls extends VehicleInput {
  pit: boolean;
  camera: boolean;
  reset: boolean;
  pause: boolean;
  confirm: boolean;
  lookBack: boolean;
  usingGamepad: boolean;
  // painel de corrida (MFD)
  mfdPage: -1 | 0 | 1;
  mfdRow: -1 | 0 | 1;
  mfdValue: -1 | 0 | 1;
  mfdApply: boolean;
}

const keys = new Set<string>();
const pressed = new Set<string>();

function onDown(e: KeyboardEvent) {
  if (!keys.has(e.code)) pressed.add(e.code);
  keys.add(e.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
}
function onUp(e: KeyboardEvent) {
  keys.delete(e.code);
}
function onBlur() {
  keys.clear();
}

let attached = 0;
export function attachInput() {
  if (attached++ === 0) {
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
  }
  return () => {
    if (--attached === 0) {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
      keys.clear();
    }
  };
}

const state: Controls = {
  throttle: 0,
  brake: 0,
  steer: 0,
  shiftUp: false,
  shiftDown: false,
  pit: false,
  camera: false,
  reset: false,
  pause: false,
  confirm: false,
  lookBack: false,
  usingGamepad: false,
  mfdPage: 0,
  mfdRow: 0,
  mfdValue: 0,
  mfdApply: false,
};

let kbSteer = 0;

// calibração do controle (vem das Opções)
const calib = { deadzone: 0.08, linearity: 1.5, saturation: 1, trigger: 0.03, vibration: true };
export function setPadCalibration(c: Partial<typeof calib>) {
  Object.assign(calib, c);
}
let lastPadButtons: boolean[] = [];

function edge(code: string) {
  if (pressed.has(code)) {
    pressed.delete(code);
    return true;
  }
  return false;
}

export function readControls(dt: number, speed: number): Controls {
  // teclado
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  const up = keys.has('ArrowUp') || keys.has('KeyW');
  const down = keys.has('ArrowDown') || keys.has('KeyS') || keys.has('Space');
  const target = (left ? 1 : 0) - (right ? 1 : 0);
  // direção do teclado: rápida para virar, mais rápida para voltar, mais lenta em alta velocidade
  const rate = (target === 0 ? 5.5 : 3.2) * (1 - Math.min(0.55, speed / 140));
  const d = target - kbSteer;
  kbSteer += Math.sign(d) * Math.min(Math.abs(d), rate * dt * (Math.sign(d) !== Math.sign(kbSteer) && kbSteer !== 0 ? 1.8 : 1));
  let steer = kbSteer;
  let throttle = up ? 1 : 0;
  let brake = down ? 1 : 0;
  let shiftUp = edge('KeyE') || edge('ShiftRight');
  let shiftDown = edge('KeyQ') || edge('ControlRight');
  let pit = edge('KeyP');
  let camera = edge('KeyC');
  let reset = edge('KeyR');
  let pause = edge('Escape');
  let confirm = edge('Enter') || edge('NumpadEnter');
  let lookBack = keys.has('KeyB');
  let usingGamepad = false;
  // painel: Tab troca a página, I/K escolhem a linha, J/L mudam o valor, Enter confirma
  let mfdPage: -1 | 0 | 1 = edge('Tab') ? (keys.has('ShiftLeft') || keys.has('ShiftRight') ? -1 : 1) : 0;
  let mfdRow: -1 | 0 | 1 = edge('KeyI') ? -1 : edge('KeyK') ? 1 : 0;
  const mfdValue: -1 | 0 | 1 = edge('KeyJ') ? -1 : edge('KeyL') ? 1 : 0;
  let mfdApply = confirm;

  // controle
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    if (!gp || !gp.connected) continue;
    const ax = gp.axes[0] ?? 0;
    const dead = calib.deadzone;
    const sat = Math.max(0.5, calib.saturation);
    const sx = Math.abs(ax) < dead ? 0 : Math.min(1, (Math.abs(ax) - dead) / Math.max(0.05, sat - dead)) * Math.sign(ax);
    const curved = Math.sign(sx) * Math.pow(Math.abs(sx), calib.linearity);
    const trig = (x: number) => (x <= calib.trigger ? 0 : Math.min(1, (x - calib.trigger) / (1 - calib.trigger)));
    const rt = trig(gp.buttons[7]?.value ?? 0);
    const lt = trig(gp.buttons[6]?.value ?? 0);
    if (Math.abs(curved) > 0.01 || rt > 0.02 || lt > 0.02) usingGamepad = true;
    if (usingGamepad || Math.abs(curved) > 0.01) {
      steer = -curved;
      throttle = Math.max(throttle, rt);
      brake = Math.max(brake, lt);
    }
    const btn = (i: number) => !!gp.buttons[i]?.pressed;
    const was = (i: number) => !!lastPadButtons[i];
    if (btn(5) && !was(5)) shiftUp = true;
    if (btn(4) && !was(4)) shiftDown = true;
    if (btn(0) && !was(0)) shiftUp = shiftUp || false;
    if (btn(3) && !was(3)) camera = true;
    if (btn(2) && !was(2)) pit = true;
    if (btn(9) && !was(9)) pause = true;
    if (btn(0) && !was(0)) confirm = true;
    if (btn(8) && !was(8)) reset = true;
    if (btn(1)) lookBack = true;
    // direcional: esquerda/direita trocam a página do painel, cima/baixo escolhem a linha, A aplica
    if (btn(14) && !was(14)) mfdPage = -1;
    if (btn(15) && !was(15)) mfdPage = 1;
    if (btn(12) && !was(12)) mfdRow = -1;
    if (btn(13) && !was(13)) mfdRow = 1;
    if (btn(0) && !was(0)) mfdApply = true;
    lastPadButtons = gp.buttons.map((b) => b.pressed);
    break;
  }
  state.throttle = throttle;
  state.brake = brake;
  state.steer = steer;
  state.shiftUp = shiftUp;
  state.shiftDown = shiftDown;
  state.pit = pit;
  state.camera = camera;
  state.reset = reset;
  state.pause = pause;
  state.confirm = confirm;
  state.lookBack = lookBack;
  state.usingGamepad = usingGamepad;
  state.mfdPage = mfdPage;
  state.mfdRow = mfdRow;
  state.mfdValue = mfdValue;
  state.mfdApply = mfdApply;
  return state;
}

export function rumble(strong: number, weak: number, ms: number) {
  if (!calib.vibration) return;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    const act = (gp as unknown as { vibrationActuator?: { playEffect: (t: string, p: object) => Promise<unknown> } })?.vibrationActuator;
    if (act) act.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => {});
  }
}

export function clearPressed() {
  pressed.clear();
}
