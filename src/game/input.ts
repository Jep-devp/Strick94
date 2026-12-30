import { ConnectedPadInfo, ControllerBrand, ControllerLayout, PlayerInput } from './types';

function emptyInput(): PlayerInput {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    curveMod: false,
    jockey: false,
    switchPressed: false,
    switchHeld: false,
    passHeld: false,
    passPressed: false,
    passReleased: false,
    shootHeld: false,
    shootPressed: false,
    shootReleased: false,
    lobHeld: false,
    lobPressed: false,
    lobReleased: false,
    throughHeld: false,
    throughPressed: false,
    throughReleased: false,
    skillPressed: false,
    pausePressed: false,
    confirmPressed: false,
    backPressed: false,
    navX: 0,
    navY: 0,
    bumperL: false,
    bumperR: false,
  };
}

export function detectBrand(id: string): ControllerBrand {
  const s = id.toLowerCase();
  if (s.includes('playstation') || s.includes('dualshock') || s.includes('dualsense') || s.includes('054c')) {
    return 'PLAYSTATION';
  }
  if (s.includes('xbox') || s.includes('xinput') || s.includes('045e')) {
    return 'XBOX';
  }
  if (s.includes('nintendo') || s.includes('switch') || s.includes('pro controller') || s.includes('057e')) {
    return 'SWITCH';
  }
  return 'GENERIC';
}

interface PrevButtonState {
  pass: boolean;
  shoot: boolean;
  lob: boolean;
  through: boolean;
  switchBtn: boolean;
  skill: boolean;
  pause: boolean;
  back: boolean;
  confirm: boolean;
  bumperL: boolean;
  bumperR: boolean;
  navX: number;
  navY: number;
  navHoldTime: number;
}

function emptyPrev(): PrevButtonState {
  return {
    pass: false,
    shoot: false,
    lob: false,
    through: false,
    switchBtn: false,
    skill: false,
    pause: false,
    back: false,
    confirm: false,
    bumperL: false,
    bumperR: false,
    navX: 0,
    navY: 0,
    navHoldTime: 0,
  };
}

export class InputManager {
  private keys = new Set<string>();
  private keyPrev: Record<0 | 1, PrevButtonState> = { 0: emptyPrev(), 1: emptyPrev() };
  private padPrev = new Map<number, PrevButtonState>();
  private padsInfo: ConnectedPadInfo[] = [];
  private onPadsChanged?: (pads: ConnectedPadInfo[]) => void;

  // Virtual touch controls state (merged into Player 1)
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchHeld = {
    pass: false,
    shoot: false,
    lob: false,
    through: false,
    sprint: false,
  };
  private touchPrev = { pass: false, shoot: false, lob: false, through: false };

  private p1Brand: ControllerBrand = 'KEYBOARD';
  private p2Brand: ControllerBrand = 'KEYBOARD';

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space' ||
      code === 'Tab'
    ) {
      e.preventDefault();
    }
    this.keys.add(code);
    if (this.padsInfo.filter((p) => p.assignedSlot === 0).length === 0) {
      this.p1Brand = 'KEYBOARD';
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchHeld = { pass: false, shoot: false, lob: false, through: false, sprint: false };
  };

  private onGamepadEvent = () => {
    this.scanPads();
  };

  constructor(onPadsChanged?: (pads: ConnectedPadInfo[]) => void) {
    this.onPadsChanged = onPadsChanged;
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('gamepadconnected', this.onGamepadEvent);
    window.addEventListener('gamepaddisconnected', this.onGamepadEvent);
    this.scanPads();
  }

  destroy() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('gamepadconnected', this.onGamepadEvent);
    window.removeEventListener('gamepaddisconnected', this.onGamepadEvent);
  }

  setTouchMove(x: number, y: number) {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
  }

  setTouchButton(btn: 'pass' | 'shoot' | 'lob' | 'through' | 'sprint', held: boolean) {
    this.touchHeld[btn] = held;
  }

  private scanPads(): Gamepad[] {
    const raw = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
    const connected = raw.filter((g): g is Gamepad => g !== null && g.connected);
    const nextInfo: ConnectedPadInfo[] = connected.map((g, idx) => ({
      index: g.index,
      name: g.id.length > 34 ? g.id.slice(0, 34) + '…' : g.id,
      brand: detectBrand(g.id),
      assignedSlot: idx === 0 ? 0 : idx === 1 ? 1 : -1,
    }));

    const changed =
      nextInfo.length !== this.padsInfo.length ||
      nextInfo.some((p, i) => p.index !== this.padsInfo[i]?.index || p.assignedSlot !== this.padsInfo[i]?.assignedSlot);

    this.padsInfo = nextInfo;
    this.p1Brand = nextInfo[0]?.brand ?? 'KEYBOARD';
    this.p2Brand = nextInfo[1]?.brand ?? 'KEYBOARD';

    if (changed) {
      this.onPadsChanged?.(nextInfo);
    }
    return connected;
  }

  getPadsInfo(): ConnectedPadInfo[] {
    return this.padsInfo;
  }

  getBrands(): [ControllerBrand, ControllerBrand] {
    return [this.p1Brand, this.p2Brand];
  }

  rumble(slot: 0 | 1, intensity: number, durationMs: number) {
    const padInfo = this.padsInfo.find((p) => p.assignedSlot === slot);
    if (!padInfo) return;
    const raw = navigator.getGamepads ? navigator.getGamepads()[padInfo.index] : null;
    if (!raw) return;
    const actuator = raw.vibrationActuator as
      | { playEffect?: (type: string, params: Record<string, number>) => Promise<unknown> }
      | undefined;
    if (actuator && typeof actuator.playEffect === 'function') {
      actuator
        .playEffect('dual-rumble', {
          startDelay: 0,
          duration: durationMs,
          weakMagnitude: Math.min(1, intensity * 0.7),
          strongMagnitude: Math.min(1, intensity),
        })
        .catch(() => {});
    }
  }

  poll(isTwoPlayer: boolean, layout: ControllerLayout = 'FC_CLASSIC', dt = 0.016): [PlayerInput, PlayerInput] {
    const connected = this.scanPads();
    const p1 = emptyInput();
    const p2 = emptyInput();

    this.mergeInto(p1, this.readKeyboardP1(isTwoPlayer, layout, dt));
    if (isTwoPlayer) {
      this.mergeInto(p2, this.readKeyboardP2(layout, dt));
    }
    this.mergeInto(p1, this.readTouch());

    if (connected[0]) {
      this.mergeInto(p1, this.readGamepad(connected[0], layout, dt));
    }
    if (connected[1]) {
      this.mergeInto(p2, this.readGamepad(connected[1], layout, dt));
    }

    return [p1, p2];
  }

  private computeNav(prev: PrevButtonState, rawX: number, rawY: number, dt: number): { navX: number; navY: number } {
    const nx = rawX > 0.45 ? 1 : rawX < -0.45 ? -1 : 0;
    const ny = rawY > 0.45 ? 1 : rawY < -0.45 ? -1 : 0;
    let outX = 0;
    let outY = 0;

    if (nx !== prev.navX || ny !== prev.navY) {
      outX = nx !== prev.navX ? nx : 0;
      outY = ny !== prev.navY ? ny : 0;
      prev.navHoldTime = 0;
    } else if (nx !== 0 || ny !== 0) {
      prev.navHoldTime += dt;
      if (prev.navHoldTime > 0.34) {
        prev.navHoldTime = 0.2; // crisp menu repeat rate
        outX = nx;
        outY = ny;
      }
    } else {
      prev.navHoldTime = 0;
    }

    prev.navX = nx;
    prev.navY = ny;
    return { navX: outX, navY: outY };
  }

  private readTouch(): PlayerInput {
    const inp = emptyInput();
    inp.moveX = this.touchMoveX;
    inp.moveY = this.touchMoveY;
    inp.sprint = this.touchHeld.sprint;
    inp.passHeld = this.touchHeld.pass;
    inp.shootHeld = this.touchHeld.shoot;
    inp.lobHeld = this.touchHeld.lob;
    inp.throughHeld = this.touchHeld.through;

    inp.passPressed = inp.passHeld && !this.touchPrev.pass;
    inp.passReleased = !inp.passHeld && this.touchPrev.pass;
    inp.shootPressed = inp.shootHeld && !this.touchPrev.shoot;
    inp.shootReleased = !inp.shootHeld && this.touchPrev.shoot;
    inp.lobPressed = inp.lobHeld && !this.touchPrev.lob;
    inp.lobReleased = !inp.lobHeld && this.touchPrev.lob;
    inp.throughPressed = inp.throughHeld && !this.touchPrev.through;
    inp.throughReleased = !inp.throughHeld && this.touchPrev.through;

    this.touchPrev.pass = inp.passHeld;
    this.touchPrev.shoot = inp.shootHeld;
    this.touchPrev.lob = inp.lobHeld;
    this.touchPrev.through = inp.throughHeld;
    return inp;
  }

  private readKeyboardP1(isTwoPlayer: boolean, layout: ControllerLayout, dt: number): PlayerInput {
    const k = this.keys;
    const inp = emptyInput();
    let mx = 0;
    let my = 0;

    if (k.has('KeyA') || (!isTwoPlayer && k.has('ArrowLeft'))) mx -= 1;
    if (k.has('KeyD') || (!isTwoPlayer && k.has('ArrowRight'))) mx += 1;
    if (k.has('KeyW') || (!isTwoPlayer && k.has('ArrowUp'))) my -= 1;
    if (k.has('KeyS') || (!isTwoPlayer && k.has('ArrowDown'))) my += 1;

    if (mx !== 0 && my !== 0) {
      const inv = 1 / Math.SQRT2;
      mx *= inv;
      my *= inv;
    }
    inp.moveX = mx;
    inp.moveY = my;

    // FC 26 Keyboard Layout (mirrors classic EA FC PC defaults!)
    // Sprint: E or Shift (RT/R2 equivalent)
    inp.sprint = k.has('ShiftLeft') || k.has('KeyE') || (!isTwoPlayer && k.has('ShiftRight'));
    // Finesse / Teammate Contain (RB/R1): Z or F
    inp.curveMod = k.has('KeyZ') || (!isTwoPlayer && k.has('KeyU'));
    // Jockey / Skill (LT/L2): C
    inp.jockey = k.has('KeyC');
    // Switch Player / Chip (LB/L1): Q or Tab
    const switchHeld = k.has('KeyQ') || k.has('Tab');

    // Classic FC Face Actions:
    // Short Pass / Contain (A/X): S? No, WASD is move, so Space / J / S-free ergonomic keys:
    //   Pass (A/✕)      = Space or X (or F in 2P)
    //   Shoot / Stand   = D-free -> J or K or Enter? Wait: keep crisp, easy memorable keys:
    //   Pass (A/✕)      = Space or J
    //   Shoot (B/○)     = K (or G in 2P) — Classic FC
    //   Lob/Slide (X/□) = L (or F in 2P) — Classic FC
    //   Through/GK (Y/△)= I (or R in 2P)
    // Also support classic retro Z/X/C/V seamlessly? Keep FC crisp:
    const passHeld = isTwoPlayer
      ? k.has('KeyF') || k.has('Space')
      : k.has('Space') || k.has('KeyJ') || k.has('KeyF');
    const rawCircleHeld = isTwoPlayer ? k.has('KeyG') : k.has('KeyK') || k.has('KeyG') || k.has('KeyX');
    const rawSquareHeld = isTwoPlayer ? k.has('KeyH') : k.has('KeyL') || k.has('KeyH');
    const throughHeld = isTwoPlayer ? k.has('KeyR') : k.has('KeyI') || k.has('KeyR') || k.has('KeyV');

    const shootHeld = layout === 'FC_CLASSIC' ? rawCircleHeld : rawSquareHeld;
    const lobHeld = layout === 'FC_CLASSIC' ? rawSquareHeld : rawCircleHeld;

    const pauseHeld = k.has('Escape') || k.has('KeyP');
    const enterHeld = k.has('Enter');
    const backHeld = k.has('Escape') || k.has('Backspace');

    const prev = this.keyPrev[0];
    inp.switchHeld = switchHeld;
    inp.switchPressed = switchHeld && !prev.switchBtn;
    inp.passHeld = passHeld;
    inp.passPressed = passHeld && !prev.pass;
    inp.passReleased = !passHeld && prev.pass;
    inp.shootHeld = shootHeld;
    inp.shootPressed = shootHeld && !prev.shoot;
    inp.shootReleased = !shootHeld && prev.shoot;
    inp.lobHeld = lobHeld;
    inp.lobPressed = lobHeld && !prev.lob;
    inp.lobReleased = !lobHeld && prev.lob;
    inp.throughHeld = throughHeld;
    inp.throughPressed = throughHeld && !prev.through;
    inp.throughReleased = !throughHeld && prev.through;
    inp.skillPressed = inp.jockey && !prev.skill;
    inp.pausePressed = pauseHeld && !prev.pause;

    const confirmRaw = enterHeld || passHeld;
    inp.confirmPressed = confirmRaw && !prev.confirm;
    inp.backPressed = backHeld && !prev.back;
    inp.bumperL = k.has('BracketLeft') || (k.has('KeyQ') && !prev.bumperL);
    inp.bumperR = k.has('BracketRight') || (k.has('KeyE') && !prev.bumperR);

    const { navX, navY } = this.computeNav(prev, mx, my, dt);
    inp.navX = navX;
    inp.navY = navY;

    prev.pass = passHeld;
    prev.shoot = shootHeld;
    prev.lob = lobHeld;
    prev.through = throughHeld;
    prev.switchBtn = switchHeld;
    prev.skill = inp.jockey;
    prev.pause = pauseHeld;
    prev.confirm = confirmRaw;
    prev.back = backHeld;
    prev.bumperL = k.has('BracketLeft') || k.has('KeyQ');
    prev.bumperR = k.has('BracketRight') || k.has('KeyE');
    return inp;
  }

  private readKeyboardP2(layout: ControllerLayout, dt: number): PlayerInput {
    const k = this.keys;
    const inp = emptyInput();
    let mx = 0;
    let my = 0;
    if (k.has('ArrowLeft')) mx -= 1;
    if (k.has('ArrowRight')) mx += 1;
    if (k.has('ArrowUp')) my -= 1;
    if (k.has('ArrowDown')) my += 1;
    if (mx !== 0 && my !== 0) {
      const inv = 1 / Math.SQRT2;
      mx *= inv;
      my *= inv;
    }
    inp.moveX = mx;
    inp.moveY = my;
    inp.sprint = k.has('ShiftRight') || k.has('Numpad0');
    inp.curveMod = k.has('KeyO') || k.has('Semicolon');
    inp.jockey = k.has('KeyM');
    const switchHeld = k.has('KeyU') || k.has('Numpad7');

    const passHeld = k.has('KeyJ') || k.has('Comma');
    const rawCircleHeld = k.has('KeyK') || k.has('Period');
    const rawSquareHeld = k.has('KeyL') || k.has('Slash');
    const throughHeld = k.has('KeyI') || k.has('Quote');

    const shootHeld = layout === 'FC_CLASSIC' ? rawCircleHeld : rawSquareHeld;
    const lobHeld = layout === 'FC_CLASSIC' ? rawSquareHeld : rawCircleHeld;

    const prev = this.keyPrev[1];
    inp.switchHeld = switchHeld;
    inp.switchPressed = switchHeld && !prev.switchBtn;
    inp.passHeld = passHeld;
    inp.passPressed = passHeld && !prev.pass;
    inp.passReleased = !passHeld && prev.pass;
    inp.shootHeld = shootHeld;
    inp.shootPressed = shootHeld && !prev.shoot;
    inp.shootReleased = !shootHeld && prev.shoot;
    inp.lobHeld = lobHeld;
    inp.lobPressed = lobHeld && !prev.lob;
    inp.lobReleased = !lobHeld && prev.lob;
    inp.throughHeld = throughHeld;
    inp.throughPressed = throughHeld && !prev.through;
    inp.throughReleased = !throughHeld && prev.through;
    inp.skillPressed = inp.jockey && !prev.skill;

    const { navX, navY } = this.computeNav(prev, mx, my, dt);
    inp.navX = navX;
    inp.navY = navY;

    prev.pass = passHeld;
    prev.shoot = shootHeld;
    prev.lob = lobHeld;
    prev.through = throughHeld;
    prev.switchBtn = switchHeld;
    prev.skill = inp.jockey;
    return inp;
  }

  private readGamepad(pad: Gamepad, layout: ControllerLayout, dt: number): PlayerInput {
    const inp = emptyInput();
    const btns = pad.buttons;
    const isPressed = (i: number) => !!btns[i]?.pressed;
    const val = (i: number) => btns[i]?.value ?? 0;

    // Left stick with radial deadzone
    let ax = pad.axes[0] ?? 0;
    let ay = pad.axes[1] ?? 0;
    const mag = Math.hypot(ax, ay);
    const deadzone = 0.2;
    if (mag < deadzone) {
      ax = 0;
      ay = 0;
    } else {
      const scaled = Math.min(1, (mag - deadzone) / (1 - deadzone));
      ax = (ax / mag) * scaled;
      ay = (ay / mag) * scaled;
    }

    // D-pad support (standard mapping 12-15)
    let dx = 0;
    let dy = 0;
    if (isPressed(12)) dy -= 1;
    if (isPressed(13)) dy += 1;
    if (isPressed(14)) dx -= 1;
    if (isPressed(15)) dx += 1;
    if (dx !== 0 || dy !== 0) {
      if (dx !== 0 && dy !== 0) {
        dx *= 1 / Math.SQRT2;
        dy *= 1 / Math.SQRT2;
      }
      ax = dx;
      ay = dy;
    }

    inp.moveX = ax;
    inp.moveY = ay;

    // ==== AUTHENTIC EA FC 26 / FIFA STANDARD MAPPING ====
    // RT / R2 (button 7): SPRINT
    // RB / R1 (button 5): FINESSE CURVE SHOT / DRIVEN PASS / TEAMMATE CONTAIN
    // LB / L1 (button 4): SWITCH PLAYER (Defense) / CHIP SHOT (Attack)
    // LT / L2 (button 6): JOCKEY (Defense) / SKILL & FLAIR CONTROL (Attack)
    // Right Stick flick (axes 2/3): Skill Move Feint!
    // A / Cross  (0): Short Pass (Atk) / Contain-Press (Def)
    // Y / Triangle (3): Through Ball (Atk) / GK Rush (Def)
    // FC_CLASSIC:
    //   B / Circle (1): Shoot (Atk) / Stand Tackle (Def)
    //   X / Square (2): Lob / Cross (Atk) / Slide Tackle (Def)
    // FC_ALTERNATE:
    //   X / Square (2): Shoot (Atk) / Stand Tackle (Def)
    //   B / Circle (1): Lob / Cross (Atk) / Slide Tackle (Def)
    // Start / Options / Menu (9): Pause
    // View / Share / Back (8): Instant Replay / Menu Back

    inp.sprint = isPressed(7) || val(7) > 0.25;
    inp.curveMod = isPressed(5); // RB / R1
    inp.jockey = isPressed(6) || val(6) > 0.25; // LT / L2
    const switchHeld = isPressed(4); // LB / L1

    const passHeld = isPressed(0); // A / ✕
    const circleHeld = isPressed(1); // B / ○
    const squareHeld = isPressed(2); // X / □
    const throughHeld = isPressed(3); // Y / △

    const shootHeld = layout === 'FC_CLASSIC' ? circleHeld : squareHeld;
    const lobHeld = layout === 'FC_CLASSIC' ? squareHeld : circleHeld;

    // Right Stick flick for authentic FC skill moves!
    const rsMag = Math.hypot(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
    const skillHeld = rsMag > 0.68 || isPressed(11);
    const pauseHeld = isPressed(9);
    const backHeld = isPressed(1) || isPressed(8); // B / ○ always backs out of menus!
    const confirmHeld = isPressed(0); // A / ✕ always confirms in menus!
    const lbHeld = isPressed(4);
    const rbHeld = isPressed(5);

    let prev = this.padPrev.get(pad.index);
    if (!prev) {
      prev = emptyPrev();
      this.padPrev.set(pad.index, prev);
    }

    inp.switchHeld = switchHeld;
    inp.switchPressed = switchHeld && !prev.switchBtn;
    inp.passHeld = passHeld;
    inp.passPressed = passHeld && !prev.pass;
    inp.passReleased = !passHeld && prev.pass;
    inp.shootHeld = shootHeld;
    inp.shootPressed = shootHeld && !prev.shoot;
    inp.shootReleased = !shootHeld && prev.shoot;
    inp.lobHeld = lobHeld;
    inp.lobPressed = lobHeld && !prev.lob;
    inp.lobReleased = !lobHeld && prev.lob;
    inp.throughHeld = throughHeld;
    inp.throughPressed = throughHeld && !prev.through;
    inp.throughReleased = !throughHeld && prev.through;
    inp.skillPressed = (skillHeld && !prev.skill) || (inp.jockey && !prev.skill);
    inp.pausePressed = pauseHeld && !prev.pause;

    inp.confirmPressed = confirmHeld && !prev.confirm;
    inp.backPressed = backHeld && !prev.back;
    inp.bumperL = lbHeld && !prev.bumperL;
    inp.bumperR = rbHeld && !prev.bumperR;

    const { navX, navY } = this.computeNav(prev, ax, ay, dt);
    inp.navX = navX;
    inp.navY = navY;

    prev.pass = passHeld;
    prev.shoot = shootHeld;
    prev.lob = lobHeld;
    prev.through = throughHeld;
    prev.switchBtn = switchHeld;
    prev.skill = skillHeld;
    prev.pause = pauseHeld;
    prev.confirm = confirmHeld;
    prev.back = backHeld;
    prev.bumperL = lbHeld;
    prev.bumperR = rbHeld;
    return inp;
  }

  private mergeInto(target: PlayerInput, src: PlayerInput) {
    if (Math.hypot(src.moveX, src.moveY) > Math.hypot(target.moveX, target.moveY)) {
      target.moveX = src.moveX;
      target.moveY = src.moveY;
    }
    target.sprint = target.sprint || src.sprint;
    target.curveMod = target.curveMod || src.curveMod;
    target.jockey = target.jockey || src.jockey;
    target.switchHeld = target.switchHeld || src.switchHeld;
    target.switchPressed = target.switchPressed || src.switchPressed;
    target.passHeld = target.passHeld || src.passHeld;
    target.passPressed = target.passPressed || src.passPressed;
    target.passReleased = target.passReleased || src.passReleased;
    target.shootHeld = target.shootHeld || src.shootHeld;
    target.shootPressed = target.shootPressed || src.shootPressed;
    target.shootReleased = target.shootReleased || src.shootReleased;
    target.lobHeld = target.lobHeld || src.lobHeld;
    target.lobPressed = target.lobPressed || src.lobPressed;
    target.lobReleased = target.lobReleased || src.lobReleased;
    target.throughHeld = target.throughHeld || src.throughHeld;
    target.throughPressed = target.throughPressed || src.throughPressed;
    target.throughReleased = target.throughReleased || src.throughReleased;
    target.skillPressed = target.skillPressed || src.skillPressed;
    target.pausePressed = target.pausePressed || src.pausePressed;
    target.confirmPressed = target.confirmPressed || src.confirmPressed;
    target.backPressed = target.backPressed || src.backPressed;
    target.bumperL = target.bumperL || src.bumperL;
    target.bumperR = target.bumperR || src.bumperR;
    if (src.navX !== 0) target.navX = src.navX;
    if (src.navY !== 0) target.navY = src.navY;
  }
}

export function getControlLabels(brand: ControllerBrand, layout: ControllerLayout = 'FC_CLASSIC') {
  const isClassic = layout === 'FC_CLASSIC';
  if (brand === 'PLAYSTATION') {
    return {
      pass: '✕',
      shoot: isClassic ? '○' : '□',
      lob: isClassic ? '□' : '○',
      through: '△',
      switchDef: 'L1',
      sprint: 'R2',
      finesse: 'R1',
      jockey: 'L2',
      skill: 'R-Stick / L2',
      pause: 'OPTIONS',
      back: '○',
      label: 'PlayStation Pad',
    };
  }
  if (brand === 'XBOX') {
    return {
      pass: 'A',
      shoot: isClassic ? 'B' : 'X',
      lob: isClassic ? 'X' : 'B',
      through: 'Y',
      switchDef: 'LB',
      sprint: 'RT',
      finesse: 'RB',
      jockey: 'LT',
      skill: 'R-Stick / LT',
      pause: 'MENU',
      back: 'B',
      label: 'Xbox Controller',
    };
  }
  if (brand === 'SWITCH') {
    return {
      pass: 'B',
      shoot: isClassic ? 'A' : 'Y',
      lob: isClassic ? 'Y' : 'A',
      through: 'X',
      switchDef: 'L',
      sprint: 'ZR',
      finesse: 'R',
      jockey: 'ZL',
      skill: 'R-Stick / ZL',
      pause: '+',
      back: 'A',
      label: 'Switch Controller',
    };
  }
  if (brand === 'GENERIC') {
    return {
      pass: 'A',
      shoot: isClassic ? 'B' : 'X',
      lob: isClassic ? 'X' : 'B',
      through: 'Y',
      switchDef: 'L1',
      sprint: 'R2',
      finesse: 'R1',
      jockey: 'L2',
      skill: 'R-Stick',
      pause: 'START',
      back: 'B',
      label: 'Gamepad',
    };
  }
  return {
    pass: 'Space / J',
    shoot: isClassic ? 'K / X' : 'L',
    lob: isClassic ? 'L' : 'K',
    through: 'I / V',
    switchDef: 'Q / Tab',
    sprint: 'Shift / E',
    finesse: 'Z',
    jockey: 'C',
    skill: 'C',
    pause: 'Esc',
    back: 'Esc',
    label: 'Keyboard',
  };
}
