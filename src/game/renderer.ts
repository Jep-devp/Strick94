import {
  BALL_R,
  CENTER_CIRCLE_R,
  GOAL_DEPTH,
  GOAL_H,
  GOAL_W,
  HALF_H,
  HALF_W,
  PEN_BOX_H,
  PEN_BOX_W,
  PEN_SPOT_X,
  PITCH_H,
  PITCH_W,
  PenaltyState,
  SetPieceType,
  SIX_BOX_H,
  SIX_BOX_W,
  TeamData,
  TeamSide,
  Weather,
} from './types';

export interface RenderPlayer {
  id: number;
  team: TeamSide;
  role: string;
  name: string;
  num: number;
  skin: string;
  hair: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  stridePhase: number;
  stamina: number;
  isGk: boolean;
  isControlledBy: -1 | 0 | 1;
  isNextSwitch: -1 | 0 | 1;
  slidingTimer: number;
  diveTimer: number;
  diveDirY: number;
  kickAnimTimer: number;
  celebrateTimer: number;
  stunTimer: number;
  charge: number;
  chargeType: 'NONE' | 'PASS' | 'SHOOT' | 'LOB';
  yellowCards: number;
}

export interface RenderBall {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  rot: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  type: 'TURF' | 'DUST' | 'SPARK' | 'CONFETTI' | 'SPLASH' | 'RING';
}

export interface RenderState {
  camX: number;
  camY: number;
  camZoom: number;
  shakeX: number;
  shakeY: number;
  time: number;
  weather: Weather;
  homeTeam: TeamData;
  awayTeam: TeamData;
  homeAttacksRight: boolean;
  players: RenderPlayer[];
  ball: RenderBall;
  particles: Particle[];
  netBillowLeft: number;
  netBillowRight: number;
  crowdExcitement: number;
  setPiece: SetPieceType;
  setPieceTeam: TeamSide;
  setPieceAimX: number;
  setPieceAimY: number;
  ballOwnerId: number;
  isReplaying: boolean;
  isTwoPlayer: boolean;
  isDemo: boolean;
  penalty: PenaltyState | null;
}

interface Projected {
  sx: number;
  sy: number;
  scale: number;
}

const SPONSOR_BOARDS = [
  { text: "STRIKER '94", bg: '#b91c1c', fg: '#fde047' },
  { text: 'COPA MUNDIAL', bg: '#1e3a8a', fg: '#ffffff' },
  { text: 'TURBO BOOT', bg: '#111827', fg: '#34d399' },
  { text: 'ARCADE TV', bg: '#f59e0b', fg: '#111827' },
  { text: 'GOLDEN GOAL', bg: '#047857', fg: '#fef08a' },
  { text: 'WORLD CUP 94', bg: '#1d4ed8', fg: '#fde047' },
  { text: 'MEGA KICK', bg: '#7f1d1d', fg: '#ffffff' },
  { text: 'CLASSIC 16', bg: '#0f172a', fg: '#38bdf8' },
];

export class BroadcastRenderer {
  private spectators: Array<{ xRatio: number; row: number; color: string; skin: string; phase: number; flag: boolean }> = [];
  private raindrops: Array<{ x: number; y: number; speed: number; len: number }> = [];
  private cachedHomeId = '';
  private cachedAwayId = '';

  constructor() {
    for (let i = 0; i < 90; i++) {
      this.raindrops.push({
        x: Math.random(),
        y: Math.random(),
        speed: 0.7 + Math.random() * 0.65,
        len: 14 + Math.random() * 14,
      });
    }
  }

  private ensureCrowd(home: TeamData, away: TeamData) {
    if (this.cachedHomeId === home.id && this.cachedAwayId === away.id && this.spectators.length > 0) {
      return;
    }
    this.cachedHomeId = home.id;
    this.cachedAwayId = away.id;
    this.spectators = [];
    const skins = ['#f1ccb0', '#e3b289', '#c68d62', '#8c5a37', '#5a3822'];
    const neutrals = ['#cbd5e1', '#94a3b8', '#475569', '#334155', '#e2e8f0'];

    for (let row = 0; row < 5; row++) {
      const count = 135;
      for (let i = 0; i < count; i++) {
        const xRatio = i / count;
        const r = Math.random();
        let color: string;
        if (xRatio < 0.48 && r < 0.68) {
          color = Math.random() < 0.75 ? home.kit.primary : home.kit.secondary;
        } else if (xRatio > 0.52 && r < 0.68) {
          color = Math.random() < 0.75 ? away.kit.primary : away.kit.secondary;
        } else {
          color = neutrals[Math.floor(Math.random() * neutrals.length)];
        }
        this.spectators.push({
          xRatio: xRatio + (Math.random() - 0.5) * 0.005,
          row,
          color,
          skin: skins[Math.floor(Math.random() * skins.length)],
          phase: Math.random() * Math.PI * 2,
          flag: Math.random() < 0.045,
        });
      }
    }
  }

  private project(wx: number, wy: number, wz: number, w: number, h: number, state: RenderState): Projected {
    // 2.5D Oblique trapezoid broadcast projection
    const ny = Math.max(-0.35, Math.min(1.25, wy / PITCH_H));
    // Perspective factor from far touchline (0.76) to near touchline (1.07)
    const persp = 0.76 + ny * 0.31;
    const baseFit = Math.min(w / 1180, h / 720) * state.camZoom;
    const s = baseFit * persp;

    const horizonY = h * 0.56 - (state.camY - HALF_H) * baseFit * 0.34;
    const pitchVertScale = 0.56; // classic broadcast oblique vertical compression

    const sx = w * 0.5 + (wx - state.camX) * s + state.shakeX;
    const sy =
      horizonY +
      (wy - HALF_H) * baseFit * pitchVertScale * (0.87 + ny * 0.16) -
      wz * s * 0.92 +
      state.shakeY;

    return { sx, sy, scale: s };
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState) {
    this.ensureCrowd(state.homeTeam, state.awayTeam);
    ctx.save();

    // 1. Stadium Background / Sky / Upper Stand
    this.drawBackdrop(ctx, w, h, state);

    // 2. Turf Apron, Pitch Surface, Stripes & Chalk Lines
    this.drawPitch(ctx, w, h, state);

    // 3. Far Touchline Boards & Dugout
    this.drawPerimeterBoards(ctx, w, h, state);

    // 4. Corner Flags
    this.drawCornerFlags(ctx, w, h, state);

    // 5. Goals Back Layer (back net + rear posts)
    this.drawGoalBack(ctx, w, h, state, 'LEFT');
    this.drawGoalBack(ctx, w, h, state, 'RIGHT');

    // 6. Set Piece Aim Guide / Penalty Target
    this.drawSetPieceGuides(ctx, w, h, state);

    // 7. Ground-level Particle Rings & Turf Shadows
    this.drawBallShadow(ctx, w, h, state);

    // 8. Depth-sorted entities (players + ball)
    const drawList: Array<{ y: number; draw: () => void }> = [];

    for (const p of state.players) {
      drawList.push({
        y: p.y,
        draw: () => this.drawPlayer(ctx, w, h, state, p),
      });
    }

    drawList.push({
      y: state.ball.y + (state.ball.x < 0 || state.ball.x > PITCH_W ? -10 : 0),
      draw: () => this.drawBall(ctx, w, h, state),
    });

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    // 9. Goals Front Layer (crossbar + front posts over ball inside goal)
    this.drawGoalFront(ctx, w, h, state, 'LEFT');
    this.drawGoalFront(ctx, w, h, state, 'RIGHT');

    // 10. Active Player Indicators & Charge Bars (drawn above sprites so always crisp)
    for (const p of state.players) {
      if (p.isControlledBy !== -1 || p.isNextSwitch !== -1) {
        this.drawPlayerMarker(ctx, w, h, state, p);
      }
    }

    // 11. Particles (turf, sparks, splashes, confetti)
    this.drawParticles(ctx, w, h, state);

    // 12. Atmospheric Weather & Lighting Pools
    this.drawAtmosphere(ctx, w, h, state);

    // 13. Classic Retro Broadcast Minimap Radar (hide on Title Demo)
    if (!state.isDemo && !state.penalty?.active) {
      this.drawRadar(ctx, w, h, state);
    }

    ctx.restore();
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (state.weather === 'NIGHT') {
      grad.addColorStop(0, '#09111f');
      grad.addColorStop(0.32, '#132036');
      grad.addColorStop(0.42, '#173a28');
      grad.addColorStop(1, '#0d2618');
    } else if (state.weather === 'RAIN') {
      grad.addColorStop(0, '#2a3744');
      grad.addColorStop(0.32, '#3a4958');
      grad.addColorStop(0.42, '#1c4d2d');
      grad.addColorStop(1, '#123820');
    } else {
      grad.addColorStop(0, '#2c5b8c');
      grad.addColorStop(0.22, '#4d82b0');
      grad.addColorStop(0.34, '#245d36');
      grad.addColorStop(1, '#124221');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Far stadium terrace stands behind the boards
    const topLeft = this.project(-280, -45, 0, w, h, state);
    const topRight = this.project(PITCH_W + 280, -45, 0, w, h, state);
    const standH = Math.max(76, 128 * topLeft.scale);
    const standTop = topLeft.sy - standH;

    // Concrete terraced base
    ctx.fillStyle = state.weather === 'NIGHT' ? '#1a2333' : state.weather === 'RAIN' ? '#36414d' : '#3d4652';
    ctx.fillRect(0, standTop, w, standH + 22);

    // Roof fascia bar
    ctx.fillStyle = state.weather === 'NIGHT' ? '#0f1622' : '#252c36';
    ctx.fillRect(0, standTop - 16, w, 18);

    // Bright floodlight towers glow in night mode
    if (state.weather === 'NIGHT') {
      const towers = [w * 0.14, w * 0.86];
      for (const tx of towers) {
        const lg = ctx.createRadialGradient(tx, standTop + 4, 6, tx, standTop + 4, 150);
        lg.addColorStop(0, 'rgba(255, 248, 210, 0.85)');
        lg.addColorStop(0.25, 'rgba(255, 242, 180, 0.28)');
        lg.addColorStop(1, 'rgba(255, 242, 180, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(tx, standTop + 4, 150, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Horizontal step risers
    const rowH = standH / 5;
    for (let r = 0; r < 5; r++) {
      ctx.fillStyle = r % 2 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(0, standTop + r * rowH, w, rowH * 0.5);
    }

    // Animated retro pixel crowd
    const crowdWidth = topRight.sx - topLeft.sx;
    const bounceAmp = 1.1 + state.crowdExcitement * 7.5;
    const bounceFreq = 4.5 + state.crowdExcitement * 9;

    for (const sp of this.spectators) {
      const sx = topLeft.sx + sp.xRatio * crowdWidth;
      if (sx < -12 || sx > w + 12) continue;
      const jump = Math.max(0, Math.sin(state.time * bounceFreq + sp.phase)) * bounceAmp;
      const sy = standTop + 14 + sp.row * rowH - jump;
      const pSize = Math.max(4, Math.min(8, 6.5 * topLeft.scale));

      // Torso
      ctx.fillStyle = sp.color;
      ctx.fillRect(Math.round(sx - pSize * 0.55), Math.round(sy), Math.round(pSize * 1.1), Math.round(pSize * 1.4));
      // Head
      ctx.fillStyle = sp.skin;
      ctx.fillRect(Math.round(sx - pSize * 0.35), Math.round(sy - pSize * 0.7), Math.round(pSize * 0.7), Math.round(pSize * 0.7));

      // Occasional waving flag
      if (sp.flag && (state.crowdExcitement > 0.25 || Math.sin(state.time * 2 + sp.phase) > 0.2)) {
        const wave = Math.sin(state.time * 9 + sp.phase) * 3;
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(Math.round(sx + pSize * 0.45), Math.round(sy - pSize * 2.2), 1.5, pSize * 2.2);
        ctx.fillStyle = sp.color;
        ctx.fillRect(Math.round(sx + pSize * 0.55), Math.round(sy - pSize * 2.1 + wave * 0.3), pSize * 1.4, pSize * 0.85);
      }
    }

    // Subtle grandstand shadow cast at far touchline on sunny day
    if (state.weather === 'SUNNY') {
      const shTop = this.project(-200, 0, 0, w, h, state);
      const shBot = this.project(PITCH_W + 200, 95, 0, w, h, state);
      const sg = ctx.createLinearGradient(0, shTop.sy, 0, shBot.sy);
      sg.addColorStop(0, 'rgba(8, 28, 16, 0.22)');
      sg.addColorStop(1, 'rgba(8, 28, 16, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, shTop.sy, w, shBot.sy - shTop.sy);
    }
  }

  private drawPitch(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState) {
    // Dark green apron outside lines
    const apNW = this.project(-190, -45, 0, w, h, state);
    const apNE = this.project(PITCH_W + 190, -45, 0, w, h, state);
    const apSE = this.project(PITCH_W + 230, PITCH_H + 115, 0, w, h, state);
    const apSW = this.project(-230, PITCH_H + 115, 0, w, h, state);

    ctx.beginPath();
    ctx.moveTo(apNW.sx, apNW.sy);
    ctx.lineTo(apNE.sx, apNE.sy);
    ctx.lineTo(apSE.sx, apSE.sy);
    ctx.lineTo(apSW.sx, apSW.sy);
    ctx.closePath();
    ctx.fillStyle = state.weather === 'NIGHT' ? '#124626' : state.weather === 'RAIN' ? '#1d5630' : '#1b7231';
    ctx.fill();

    // Alternating mowed vertical grass stripes inside playable pitch
    const numStripes = 12;
    const stripeW = PITCH_W / numStripes;
    const lightGrass =
      state.weather === 'NIGHT' ? '#1c6d37' : state.weather === 'RAIN' ? '#236e3b' : '#2a9c44';
    const darkGrass =
      state.weather === 'NIGHT' ? '#165a2d' : state.weather === 'RAIN' ? '#1d5d32' : '#22873a';

    for (let i = 0; i < numStripes; i++) {
      const x0 = i * stripeW;
      const x1 = x0 + stripeW;
      const p0 = this.project(x0, 0, 0, w, h, state);
      const p1 = this.project(x1, 0, 0, w, h, state);
      const p2 = this.project(x1, PITCH_H, 0, w, h, state);
      const p3 = this.project(x0, PITCH_H, 0, w, h, state);

      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.lineTo(p3.sx, p3.sy);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? lightGrass : darkGrass;
      ctx.fill();
    }

    // Subtle worn dirt patches inside goalmouths for classic authenticity
    for (const gx of [36, PITCH_W - 36]) {
      const gp = this.project(gx, HALF_H, 0, w, h, state);
      ctx.save();
      ctx.translate(gp.sx, gp.sy);
      ctx.scale(1, 0.45);
      const rg = ctx.createRadialGradient(0, 0, 8, 0, 0, 68 * gp.scale);
      rg.addColorStop(0, 'rgba(116, 92, 54, 0.34)');
      rg.addColorStop(1, 'rgba(116, 92, 54, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, 68 * gp.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Crisp Chalk Pitch Markings
    const lineColor = state.weather === 'NIGHT' ? 'rgba(244, 252, 246, 0.88)' : 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = lineColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawLine = (x1: number, y1: number, x2: number, y2: number, lw = 2.6) => {
      const a = this.project(x1, y1, 0, w, h, state);
      const b = this.project(x2, y2, 0, w, h, state);
      ctx.lineWidth = Math.max(1.5, lw * ((a.scale + b.scale) * 0.5));
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    };

    const drawRect = (x: number, y: number, rw: number, rh: number) => {
      const a = this.project(x, y, 0, w, h, state);
      const b = this.project(x + rw, y, 0, w, h, state);
      const c = this.project(x + rw, y + rh, 0, w, h, state);
      const d = this.project(x, y + rh, 0, w, h, state);
      ctx.lineWidth = Math.max(1.6, 2.7 * ((a.scale + d.scale) * 0.5));
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.lineTo(c.sx, c.sy);
      ctx.lineTo(d.sx, d.sy);
      ctx.closePath();
      ctx.stroke();
    };

    const drawArc = (cx: number, cy: number, r: number, startAng: number, endAng: number, segs = 28) => {
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const ang = startAng + (endAng - startAng) * (i / segs);
        const pt = this.project(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, 0, w, h, state);
        if (i === 0) ctx.moveTo(pt.sx, pt.sy);
        else ctx.lineTo(pt.sx, pt.sy);
      }
      ctx.lineWidth = Math.max(1.5, 2.5 * this.project(cx, cy, 0, w, h, state).scale);
      ctx.stroke();
    };

    // Outer boundary
    drawRect(0, 0, PITCH_W, PITCH_H);
    // Halfway line
    drawLine(HALF_W, 0, HALF_W, PITCH_H, 2.8);
    // Center circle & spot
    drawArc(HALF_W, HALF_H, CENTER_CIRCLE_R, 0, Math.PI * 2, 42);
    const cs = this.project(HALF_W, HALF_H, 0, w, h, state);
    ctx.fillStyle = lineColor;
    ctx.beginPath();
    ctx.ellipse(cs.sx, cs.sy, Math.max(3, 5.5 * cs.scale), Math.max(2, 3 * cs.scale), 0, 0, Math.PI * 2);
    ctx.fill();

    // Left penalty & 6-yard boxes
    drawRect(0, HALF_H - PEN_BOX_H / 2, PEN_BOX_W, PEN_BOX_H);
    drawRect(0, HALF_H - SIX_BOX_H / 2, SIX_BOX_W, SIX_BOX_H);
    drawArc(PEN_SPOT_X, HALF_H, 92, -0.78, 0.78, 16);
    const lps = this.project(PEN_SPOT_X, HALF_H, 0, w, h, state);
    ctx.beginPath();
    ctx.ellipse(lps.sx, lps.sy, Math.max(2.6, 4.8 * lps.scale), Math.max(1.8, 2.7 * lps.scale), 0, 0, Math.PI * 2);
    ctx.fill();

    // Right penalty & 6-yard boxes
    drawRect(PITCH_W - PEN_BOX_W, HALF_H - PEN_BOX_H / 2, PEN_BOX_W, PEN_BOX_H);
    drawRect(PITCH_W - SIX_BOX_W, HALF_H - SIX_BOX_H / 2, SIX_BOX_W, SIX_BOX_H);
    drawArc(PITCH_W - PEN_SPOT_X, HALF_H, 92, Math.PI - 0.78, Math.PI + 0.78, 16);
    const rps = this.project(PITCH_W - PEN_SPOT_X, HALF_H, 0, w, h, state);
    ctx.beginPath();
    ctx.ellipse(rps.sx, rps.sy, Math.max(2.6, 4.8 * rps.scale), Math.max(1.8, 2.7 * rps.scale), 0, 0, Math.PI * 2);
    ctx.fill();

    // Corner arcs
    drawArc(0, 0, 26, 0, Math.PI * 0.5, 8);
    drawArc(PITCH_W, 0, 26, Math.PI * 0.5, Math.PI, 8);
    drawArc(PITCH_W, PITCH_H, 26, Math.PI, Math.PI * 1.5, 8);
    drawArc(0, PITCH_H, 26, Math.PI * 1.5, Math.PI * 2, 8);
  }

  private drawPerimeterBoards(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState) {
    const boardCount = SPONSOR_BOARDS.length;
    const totalW = PITCH_W + 240;
    const segW = totalW / boardCount;
    const boardH = 26;

    for (let i = 0; i < boardCount; i++) {
      const b = SPONSOR_BOARDS[i];
      const x0 = -120 + i * segW;
      const x1 = x0 + segW - 6;
      const bl = this.project(x0, -28, 0, w, h, state);
      const br = this.project(x1, -28, 0, w, h, state);
      const tl = this.project(x0, -28, boardH, w, h, state);
      const tr = this.project(x1, -28, boardH, w, h, state);

      if (br.sx < -20 || bl.sx > w + 20) continue;

      ctx.fillStyle = b.bg;
      ctx.beginPath();
      ctx.moveTo(tl.sx, tl.sy);
      ctx.lineTo(tr.sx, tr.sy);
      ctx.lineTo(br.sx, br.sy);
      ctx.lineTo(bl.sx, bl.sy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Label text
      const cx = (tl.sx + br.sx) * 0.5;
      const cy = (tl.sy + br.sy) * 0.5;
      const fontSize = Math.max(8, Math.round(13 * bl.scale));
      ctx.fillStyle = b.fg;
      ctx.font = `800 ${fontSize}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.text, cx, cy);
    }

    // Center dugout canopy
    for (const dx of [HALF_W - 140, HALF_W + 140]) {
      const a = this.project(dx - 44, -46, 0, w, h, state);
      const b = this.project(dx + 44, -46, 0, w, h, state);
      const c = this.project(dx + 44, -46, 32, w, h, state);
      const d = this.project(dx - 44, -46, 32, w, h, state);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.lineTo(c.sx, c.sy);
      ctx.lineTo(d.sx, d.sy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(d.sx, d.sy);
      ctx.lineTo(c.sx, c.sy);
      ctx.stroke();
    }
  }

  private drawCornerFlags(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState) {
    const corners = [
      { x: 0, y: 0 },
      { x: PITCH_W, y: 0 },
      { x: 0, y: PITCH_H },
      { x: PITCH_W, y: PITCH_H },
    ];
    for (const c of corners) {
      const base = this.project(c.x, c.y, 0, w, h, state);
      const top = this.project(c.x, c.y, 32, w, h, state);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = Math.max(1.5, 2.2 * base.scale);
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy);
      ctx.lineTo(top.sx, top.sy);
      ctx.stroke();

      const wave = Math.sin(state.time * 7 + c.x * 0.01) * 4 * base.scale;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(top.sx, top.sy);
      ctx.lineTo(top.sx + 13 * base.scale, top.sy + 3 * base.scale + wave * 0.4);
      ctx.lineTo(top.sx, top.sy + 8 * base.scale);
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawGoalBack(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState, side: 'LEFT' | 'RIGHT') {
    const dir = side === 'LEFT' ? -1 : 1;
    const gx = side === 'LEFT' ? 0 : PITCH_W;
    const backX = gx + dir * GOAL_DEPTH;
    const yTop = HALF_H - GOAL_W / 2;
    const yBot = HALF_H + GOAL_W / 2;
    const billow = (side === 'LEFT' ? state.netBillowLeft : state.netBillowRight) * dir;

    // Ground shadow
    const sh0 = this.project(gx, yTop, 0, w, h, state);
    const sh1 = this.project(backX, yTop, 0, w, h, state);
    const sh2 = this.project(backX, yBot, 0, w, h, state);
    const sh3 = this.project(gx, yBot, 0, w, h, state);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.moveTo(sh0.sx, sh0.sy);
    ctx.lineTo(sh1.sx, sh1.sy);
    ctx.lineTo(sh2.sx, sh2.sy);
    ctx.lineTo(sh3.sx, sh3.sy);
    ctx.closePath();
    ctx.fill();

    // Back mesh vertical & horizontal lines with spring billow
    const meshColor = 'rgba(241, 245, 249, 0.56)';
    ctx.strokeStyle = meshColor;
    ctx.lineWidth = 1;

    // Back wall grid
    const cols = 8;
    const rows = 5;
    for (let r = 0; r <= rows; r++) {
      const z = (r / rows) * GOAL_H;
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const y = yTop + (c / cols) * GOAL_W;
        const bulge = Math.sin((c / cols) * Math.PI) * Math.sin((r / rows) * Math.PI) * billow * 16;
        const p = this.project(backX + bulge, y, z, w, h, state);
        if (c === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
    }
    for (let c = 0; c <= cols; c++) {
      const y = yTop + (c / cols) * GOAL_W;
      ctx.beginPath();
      for (let r = 0; r <= rows; r++) {
        const z = (r / rows) * GOAL_H;
        const bulge = Math.sin((c / cols) * Math.PI) * Math.sin((r / rows) * Math.PI) * billow * 16;
        const p = this.project(backX + bulge, y, z, w, h, state);
        if (r === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
    }

    // Far side net (top)
    for (let d = 1; d <= 4; d++) {
      const px = gx + dir * (d / 4) * GOAL_DEPTH;
      const a = this.project(px, yTop, 0, w, h, state);
      const b = this.project(px, yTop, GOAL_H, w, h, state);
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    }
    for (let r = 0; r <= 4; r++) {
      const z = (r / 4) * GOAL_H;
      const a = this.project(gx, yTop, z, w, h, state);
      const b = this.project(backX, yTop, z, w, h, state);
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    }

    // Roof net
    for (let c = 1; c < cols; c++) {
      const y = yTop + (c / cols) * GOAL_W;
      const a = this.project(gx, y, GOAL_H, w, h, state);
      const b = this.project(backX, y, GOAL_H, w, h, state);
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    }

    // Rear support stanchion poles
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.8)';
    ctx.lineWidth = 2.2;
    const bt0 = this.project(backX, yTop, 0, w, h, state);
    const bt1 = this.project(backX, yTop, GOAL_H, w, h, state);
    ctx.beginPath();
    ctx.moveTo(bt0.sx, bt0.sy);
    ctx.lineTo(bt1.sx, bt1.sy);
    ctx.stroke();
  }

  private drawGoalFront(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState, side: 'LEFT' | 'RIGHT') {
    const dir = side === 'LEFT' ? -1 : 1;
    const gx = side === 'LEFT' ? 0 : PITCH_W;
    const backX = gx + dir * GOAL_DEPTH;
    const yTop = HALF_H - GOAL_W / 2;
    const yBot = HALF_H + GOAL_W / 2;

    // Near side net (subtle transparent mesh)
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.34)';
    ctx.lineWidth = 1;
    for (let d = 1; d <= 3; d++) {
      const px = gx + dir * (d / 4) * GOAL_DEPTH;
      const a = this.project(px, yBot, 0, w, h, state);
      const b = this.project(px, yBot, GOAL_H, w, h, state);
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    }
    for (let r = 1; r <= 3; r++) {
      const z = (r / 4) * GOAL_H;
      const a = this.project(gx, yBot, z, w, h, state);
      const b = this.project(backX, yBot, z, w, h, state);
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    }

    // Thick crisp white painted goal frame (posts + crossbar)
    const pTB = this.project(gx, yTop, 0, w, h, state);
    const pTT = this.project(gx, yTop, GOAL_H, w, h, state);
    const pBB = this.project(gx, yBot, 0, w, h, state);
    const pBT = this.project(gx, yBot, GOAL_H, w, h, state);
    const pw = Math.max(3.5, 6.2 * pBB.scale);

    // Subtle dark outline so white posts pop against crowd
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = pw + 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pTB.sx, pTB.sy);
    ctx.lineTo(pTT.sx, pTT.sy);
    ctx.lineTo(pBT.sx, pBT.sy);
    ctx.lineTo(pBB.sx, pBB.sy);
    ctx.stroke();

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = pw;
    ctx.beginPath();
    ctx.moveTo(pTB.sx, pTB.sy);
    ctx.lineTo(pTT.sx, pTT.sy);
    ctx.lineTo(pBT.sx, pBT.sy);
    ctx.lineTo(pBB.sx, pBB.sy);
    ctx.stroke();
  }

  private drawSetPieceGuides(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState) {
    // Interactive Penalty Shootout Aim Target inside the goal mouth
    if (state.penalty?.active && state.penalty.phase === 'AIM') {
      const targetX = state.homeAttacksRight ? PITCH_W : 0;
      const goalY = HALF_H + state.penalty.aimX * (GOAL_W * 0.44);
      const goalZ = 14 + state.penalty.aimY * (GOAL_H - 22);
      const pt = this.project(targetX, goalY, goalZ, w, h, state);

      const pulse = 1 + Math.sin(state.time * 12) * 0.14;
      const r = 16 * pt.scale * pulse;
      ctx.save();
      ctx.strokeStyle = state.penalty.charging ? '#facc15' : '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pt.sx - r * 1.4, pt.sy);
      ctx.lineTo(pt.sx + r * 1.4, pt.sy);
      ctx.moveTo(pt.sx, pt.sy - r * 1.4);
      ctx.lineTo(pt.sx, pt.sy + r * 1.4);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (state.setPiece === 'NONE' || state.setPiece === 'KICKOFF') return;
    if (state.isDemo) return;

    const bx = state.ball.x;
    const by = state.ball.y;
    const len = 95;
    const p0 = this.project(bx, by, 2, w, h, state);
    const p1 = this.project(bx + state.setPieceAimX * len, by + state.setPieceAimY * len, 2, w, h, state);

    ctx.save();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(p0.sx, p0.sy);
    ctx.lineTo(p1.sx, p1.sy);
    ctx.stroke();
    ctx.setLineDash([]);

    // Arrowhead
    const ang = Math.atan2(p1.sy - p0.sy, p1.sx - p0.sx);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(p1.sx, p1.sy);
    ctx.lineTo(p1.sx - Math.cos(ang - 0.5) * 12, p1.sy - Math.sin(ang - 0.5) * 12);
    ctx.lineTo(p1.sx - Math.cos(ang + 0.5) * 12, p1.sy - Math.sin(ang + 0.5) * 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawBallShadow(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState) {
    const bp = this.project(state.ball.x, state.ball.y, 0, w, h, state);
    const hFactor = Math.max(0.35, 1 - state.ball.z / 240);
    const rx = Math.max(4, BALL_R * 1.15 * bp.scale * hFactor);
    const ry = rx * 0.48;
    ctx.fillStyle = `rgba(0, 0, 0, ${0.42 * hFactor})`;
    ctx.beginPath();
    ctx.ellipse(bp.sx, bp.sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawBall(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState) {
    const { x, y, z, vx, vy, rot } = state.ball;
    const p = this.project(x, y, z + BALL_R * 0.5, w, h, state);
    const r = Math.max(4.5, BALL_R * p.scale * (1 + Math.min(0.28, z / 320)));

    // Subtle squash/stretch along high velocity shots
    const speed = Math.hypot(vx, vy);
    const stretch = speed > 440 ? Math.min(1.24, 1 + (speed - 440) / 1400) : 1;

    ctx.save();
    ctx.translate(p.sx, p.sy);
    if (stretch > 1.02) {
      const ang = Math.atan2(vy * 0.55, vx);
      ctx.rotate(ang);
      ctx.scale(stretch, 1 / stretch);
      ctx.rotate(-ang);
    }

    // Crisp retro classic Telstar/Questra ball
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Dark outline
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.2, 1.8 * p.scale);
    ctx.stroke();

    // Rotating classic black pentagon patches
    ctx.fillStyle = '#111827';
    for (let i = 0; i < 3; i++) {
      const a = rot + i * ((Math.PI * 2) / 3);
      const px = Math.cos(a) * r * 0.48;
      const py = Math.sin(a) * r * 0.42;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Specular highlight
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(-r * 0.28, -r * 0.3, r * 0.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState, p: RenderPlayer) {
    const team = p.team === 0 ? state.homeTeam : state.awayTeam;
    const kit = team.kit;
    const proj = this.project(p.x, p.y, 0, w, h, state);
    const s = proj.scale;
    const facingRight = p.facingX >= -0.05;
    const speed = Math.hypot(p.vx, p.vy);
    const running = speed > 22;
    const stride = running ? Math.sin(p.stridePhase) : 0;

    // Grounded oval shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    const shW = p.slidingTimer > 0 || p.diveTimer > 0 ? 22 * s : 12.5 * s;
    ctx.ellipse(proj.sx, proj.sy + 1, shW, 5.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Active player ring beneath feet
    if (p.isControlledBy !== -1 && !state.isDemo) {
      const ringColor = p.isControlledBy === 0 ? '#fde047' : '#38bdf8';
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = Math.max(2, 2.6 * s);
      ctx.beginPath();
      ctx.ellipse(proj.sx, proj.sy + 1, 16 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(proj.sx, proj.sy);

    const shirtMain = p.isGk ? kit.gkPrimary : kit.primary;
    const shirtSec = p.isGk ? '#f8fafc' : kit.secondary;
    const shortsColor = p.isGk ? kit.gkShorts : kit.shorts;

    // Dive animation for goalkeeper
    if (p.diveTimer > 0) {
      const dir = p.diveDirY >= 0 ? 1 : -1;
      ctx.rotate(dir * 1.15);
      ctx.translate(0, -10 * s);
    } else if (p.slidingTimer > 0) {
      // Slide tackle horizontal lean
      ctx.rotate(facingRight ? -0.95 : 0.95);
      ctx.translate(0, -4 * s);
    } else if (p.stunTimer > 0) {
      ctx.rotate(Math.sin(state.time * 28) * 0.16);
    }

    const bob = running ? Math.abs(Math.sin(p.stridePhase)) * 3.5 * s : Math.sin(state.time * 3 + p.id) * 0.6 * s;
    const dirSign = facingRight ? 1 : -1;
    const legSwing = stride * 7 * s;
    const kickExt = p.kickAnimTimer > 0 ? Math.sin(p.kickAnimTimer * 18) * 9 * s * dirSign : 0;

    // Boots & Socks (left leg / right leg)
    const drawLeg = (ox: number, swing: number) => {
      // Sock
      ctx.fillStyle = p.isGk ? '#111827' : kit.socks;
      ctx.fillRect(ox - 2.6 * s, -12 * s - bob + Math.abs(swing) * 0.15, 5.2 * s, 9 * s);
      // Boot
      ctx.fillStyle = '#18181b';
      ctx.fillRect(ox - 3 * s + dirSign * 1.2 * s, -4 * s - bob * 0.5, 6.8 * s, 4 * s);
    };

    drawLeg(-4 * s - legSwing, -legSwing);
    drawLeg(3.5 * s + legSwing + kickExt, legSwing);

    // Shorts
    ctx.fillStyle = shortsColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1, 1.3 * s);
    ctx.fillRect(-8 * s, -19 * s - bob, 16 * s, 8.5 * s);
    ctx.strokeRect(-8 * s, -19 * s - bob, 16 * s, 8.5 * s);

    // Torso / Retro Jersey
    const jerseyTop = -34 * s - bob;
    const jerseyW = 18 * s;
    const jerseyH = 16 * s;

    ctx.fillStyle = shirtMain;
    ctx.fillRect(-jerseyW / 2, jerseyTop, jerseyW, jerseyH);

    // Jersey authentic pattern
    if (!p.isGk) {
      if (kit.pattern === 'STRIPES') {
        ctx.fillStyle = shirtSec;
        for (let sx = -jerseyW / 2 + 2.5 * s; sx < jerseyW / 2 - 1 * s; sx += 5.5 * s) {
          ctx.fillRect(sx, jerseyTop, 2.8 * s, jerseyH);
        }
      } else if (kit.pattern === 'HOOPS') {
        ctx.fillStyle = shirtSec;
        ctx.fillRect(-jerseyW / 2, jerseyTop + 4 * s, jerseyW, 3.2 * s);
        ctx.fillRect(-jerseyW / 2, jerseyTop + 10.5 * s, jerseyW, 2.8 * s);
      } else if (kit.pattern === 'CHEST_STRIPE') {
        ctx.fillStyle = shirtSec;
        ctx.fillRect(-jerseyW / 2, jerseyTop + 4.5 * s, jerseyW, 4.2 * s);
      } else if (kit.pattern === 'SASH') {
        ctx.fillStyle = shirtSec;
        ctx.beginPath();
        ctx.moveTo(-jerseyW / 2, jerseyTop);
        ctx.lineTo(-jerseyW / 2 + 5 * s, jerseyTop);
        ctx.lineTo(jerseyW / 2, jerseyTop + jerseyH);
        ctx.lineTo(jerseyW / 2 - 5 * s, jerseyTop + jerseyH);
        ctx.closePath();
        ctx.fill();
      } else if (kit.pattern === 'HALVES') {
        ctx.fillStyle = shirtSec;
        ctx.fillRect(0, jerseyTop, jerseyW / 2, jerseyH);
      }
    }

    // Jersey outline
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.1, 1.4 * s);
    ctx.strokeRect(-jerseyW / 2, jerseyTop, jerseyW, jerseyH);

    // Tiny vintage collar
    ctx.fillStyle = p.isGk ? '#f8fafc' : kit.collar;
    ctx.fillRect(-4 * s, jerseyTop - 1 * s, 8 * s, 3 * s);

    // Arms (raised in goal celebration, stretched for GK dive, swinging while running)
    const armRaise = p.celebrateTimer > 0 ? -13 * s : -stride * 4.5 * s;
    const armH = p.celebrateTimer > 0 ? 11 * s : 9 * s;
    // Left arm sleeve + forearm
    ctx.fillStyle = shirtMain;
    ctx.fillRect(-jerseyW / 2 - 4 * s, jerseyTop + 1 * s + Math.min(0, armRaise * 0.5), 4.5 * s, 6 * s);
    ctx.fillStyle = p.isGk ? '#f8fafc' : p.skin;
    ctx.fillRect(-jerseyW / 2 - 4 * s, jerseyTop + 5 * s + armRaise, 4 * s, armH * 0.55);
    // Right arm
    ctx.fillStyle = shirtMain;
    ctx.fillRect(jerseyW / 2 - 0.5 * s, jerseyTop + 1 * s + Math.min(0, armRaise * 0.5), 4.5 * s, 6 * s);
    ctx.fillStyle = p.isGk ? '#f8fafc' : p.skin;
    ctx.fillRect(jerseyW / 2 - 0.5 * s, jerseyTop + 5 * s - (p.celebrateTimer > 0 ? -armRaise : armRaise), 4 * s, armH * 0.55);

    // Goalkeeper gloves accent
    if (p.isGk) {
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-jerseyW / 2 - 4.5 * s, jerseyTop + 8.5 * s + armRaise, 4.8 * s, 4 * s);
      ctx.fillRect(jerseyW / 2 - 0.5 * s, jerseyTop + 8.5 * s - armRaise, 4.8 * s, 4 * s);
    }

    // Back/chest squad number (crisp tiny pixel-readable numeral)
    if (s > 0.48) {
      ctx.fillStyle = p.isGk ? '#0f172a' : kit.numberColor;
      ctx.font = `700 ${Math.max(7, Math.round(9.5 * s))}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), 0, jerseyTop + jerseyH * 0.55);
    }

    // Head
    const headY = jerseyTop - 6.5 * s;
    ctx.fillStyle = p.skin;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1, 1.3 * s);
    ctx.beginPath();
    ctx.arc(0, headY, 6.2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Retro hair cap
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.arc(0, headY - 1.5 * s, 6.1 * s, Math.PI, Math.PI * 2);
    ctx.fill();
    // Classic side tuft for iconic flair
    if (p.name === 'VALDERRAMA' || p.name === 'GULLIT' || p.name === 'LALAS') {
      ctx.beginPath();
      ctx.arc(-3.5 * s, headY - 1 * s, 3.8 * s, 0, Math.PI * 2);
      ctx.arc(3.5 * s, headY - 1 * s, 3.8 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Little eyes facing direction
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(dirSign * 1.8 * s - 1 * s, headY - 0.5 * s, 1.7 * s, 1.7 * s);

    ctx.restore();
  }

  private drawPlayerMarker(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState, p: RenderPlayer) {
    if (state.isDemo) return;
    const headTop = this.project(p.x, p.y, 58, w, h, state);
    const s = headTop.scale;

    if (p.isControlledBy !== -1) {
      const bob = Math.sin(state.time * 9) * 3;
      const color = p.isControlledBy === 0 ? '#fde047' : '#38bdf8';
      const label = state.isTwoPlayer ? (p.isControlledBy === 0 ? 'P1' : 'P2') : '▼';

      ctx.save();
      ctx.translate(headTop.sx, headTop.sy + bob);

      // Triangle chevron pointer
      ctx.fillStyle = color;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(-7.5 * s, -6 * s);
      ctx.lineTo(7.5 * s, -6 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (state.isTwoPlayer) {
        ctx.font = `800 ${Math.max(10, Math.round(11 * s))}px "Chakra Petch", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = color;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.strokeText(label, 0, -11 * s);
        ctx.fillText(label, 0, -11 * s);
      }

      // Live shot/pass/lob power charge bar directly above active player
      if (p.charge > 0.02 && p.chargeType !== 'NONE') {
        const barW = 42;
        const barH = 7;
        const bx = -barW / 2;
        const by = -22 * s;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);

        const cColor =
          p.chargeType === 'SHOOT'
            ? p.charge > 0.85
              ? '#ef4444'
              : p.charge > 0.5
              ? '#f59e0b'
              : '#fde047'
            : p.chargeType === 'LOB'
            ? '#38bdf8'
            : '#22c55e';
        ctx.fillStyle = cColor;
        ctx.fillRect(bx, by, barW * Math.min(1, p.charge), barH);
      }

      ctx.restore();
    } else if (p.isNextSwitch !== -1) {
      // Subtle translucent hollow chevron indicating next switch target
      ctx.save();
      ctx.translate(headTop.sx, headTop.sy + 2);
      ctx.strokeStyle = p.isNextSwitch === 0 ? 'rgba(253, 224, 71, 0.6)' : 'rgba(56, 189, 248, 0.6)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 3);
      ctx.lineTo(-5 * s, -4 * s);
      ctx.lineTo(5 * s, -4 * s);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState) {
    for (const pt of state.particles) {
      const p = this.project(pt.x, pt.y, pt.z, w, h, state);
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (pt.type === 'RING') {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 2;
        const rad = pt.size * (1.8 - alpha) * p.scale;
        ctx.beginPath();
        ctx.ellipse(p.sx, p.sy, rad, rad * 0.48, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.type === 'CONFETTI') {
        ctx.fillStyle = pt.color;
        ctx.translate(p.sx, p.sy);
        ctx.rotate(state.time * 8 + pt.vx * 0.1);
        ctx.fillRect(-pt.size * 0.7, -pt.size * 0.35, pt.size * 1.4, pt.size * 0.7);
      } else {
        ctx.fillStyle = pt.color;
        const sz = Math.max(2, pt.size * p.scale);
        ctx.fillRect(p.sx - sz * 0.5, p.sy - sz * 0.5, sz, sz);
      }
      ctx.restore();
    }
  }

  private drawAtmosphere(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState) {
    if (state.weather === 'NIGHT') {
      // Soft radial stadium floodlight pool over active action
      const bp = this.project(state.ball.x, state.ball.y, 0, w, h, state);
      const g = ctx.createRadialGradient(bp.sx, bp.sy, 40, bp.sx, bp.sy, Math.max(w, h) * 0.65);
      g.addColorStop(0, 'rgba(255, 252, 230, 0.08)');
      g.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(4, 9, 20, 0.38)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    if (state.weather === 'RAIN') {
      ctx.save();
      ctx.strokeStyle = 'rgba(210, 230, 250, 0.35)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (const r of this.raindrops) {
        const rx = ((r.x - state.time * r.speed * 0.35) % 1 + 1) % 1;
        const ry = ((r.y + state.time * r.speed * 1.35) % 1 + 1) % 1;
        const sx = rx * w;
        const sy = ry * h;
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - r.len * 0.38, sy + r.len);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Brief VHS vintage replay border tint
    if (state.isReplaying) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, w - 20, h - 20);
    }
  }

  private drawRadar(ctx: CanvasRenderingContext2D, w: number, h: number, state: RenderState) {
    const rw = Math.min(182, Math.max(132, w * 0.145));
    const rh = rw * (PITCH_H / PITCH_W);
    const rx = w * 0.5 - rw * 0.5;
    const ry = h - rh - 14;

    ctx.save();
    // Translucent dark stadium glass panel (no backdrop-filter!)
    ctx.fillStyle = 'rgba(7, 22, 13, 0.78)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);

    // Mini pitch markings
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rx + rw * 0.5, ry);
    ctx.lineTo(rx + rw * 0.5, ry + rh);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rx + rw * 0.5, ry + rh * 0.5, rh * 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(rx, ry + rh * 0.25, rw * 0.15, rh * 0.5);
    ctx.strokeRect(rx + rw * 0.85, ry + rh * 0.25, rw * 0.15, rh * 0.5);

    // Players
    for (const p of state.players) {
      const px = rx + (p.x / PITCH_W) * rw;
      const py = ry + (p.y / PITCH_H) * rh;
      const color = p.team === 0 ? state.homeTeam.kit.primary : state.awayTeam.kit.primary;
      ctx.fillStyle = color;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, p.isControlledBy !== -1 ? 3.8 : 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (p.isControlledBy !== -1) {
        ctx.strokeStyle = p.isControlledBy === 0 ? '#fde047' : '#38bdf8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(px, py, 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Ball dot
    const bx = rx + (state.ball.x / PITCH_W) * rw;
    const by = ry + (state.ball.y / PITCH_H) * rh;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
