import { audio } from './audio';
import { InputManager } from './input';
import { BroadcastRenderer, Particle, RenderBall, RenderPlayer, RenderState } from './renderer';
import { getTeamById } from './teams';
import {
  BALL_R,
  CENTER_CIRCLE_R,
  ConnectedPadInfo,
  FORMATIONS,
  GameScreen,
  GOAL_DEPTH,
  GOAL_H,
  GOAL_POST_R,
  GOAL_W,
  GoalEvent,
  GRAVITY,
  HALF_H,
  HALF_W,
  HudSnapshot,
  MatchSettings,
  MatchStats,
  MatchSubPhase,
  PEN_BOX_H,
  PEN_BOX_W,
  PEN_SPOT_X,
  PenaltyState,
  PITCH_H,
  PITCH_W,
  PLAYER_R,
  PlayerInput,
  PlayerRole,
  SetPieceType,
  TeamData,
  TeamSide,
} from './types';

interface SimPlayer extends RenderPlayer {
  homeRole: PlayerRole;
  anchorX: number;
  anchorY: number;
  dribbleCd: number;
  tackleCd: number;
  skillCd: number;
  passBufferTimer: number;
  shootBufferTimer: number;
  lobBufferTimer: number;
  throughBufferTimer: number;
  aiThinkTimer: number;
  aiTargetX: number;
  aiTargetY: number;
  speedStat: number;
  shootStat: number;
  passStat: number;
  defStat: number;
  slideVx: number;
  slideVy: number;
}

interface ReplayFrame {
  ball: RenderBall;
  players: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    fx: number;
    fy: number;
    stride: number;
    sliding: number;
    dive: number;
    diveDir: number;
    kick: number;
    cel: number;
  }>;
  netL: number;
  netR: number;
}

function createEmptyStats(): MatchStats {
  return {
    possession: [0, 0],
    shots: [0, 0],
    shotsOnTarget: [0, 0],
    saves: [0, 0],
    tackles: [0, 0],
    corners: [0, 0],
    fouls: [0, 0],
    yellowCards: [0, 0],
  };
}

export class SoccerEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new BroadcastRenderer();
  private input: InputManager;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onMenuInput?: (input: PlayerInput, screen: GameScreen) => void;
  private onMatchComplete?: (
    score: [number, number],
    penaltyScore: [number, number] | null,
    stats: MatchStats,
    goals: GoalEvent[]
  ) => void;

  private rafId: number | null = null;
  private lastTs = 0;
  private hudEmitTimer = 0;
  private simTime = 0;
  private hitstopTimer = 0;

  private settings: MatchSettings;
  private screen: GameScreen = 'TITLE';
  private subPhase: MatchSubPhase = 'LIVE';
  private setPiece: SetPieceType = 'KICKOFF';
  private setPieceTeam: TeamSide = 0;
  private setPieceTimer = 0;
  private setPieceAimX = 1;
  private setPieceAimY = 0;
  private phaseTimer = 0;

  private homeTeam: TeamData;
  private awayTeam: TeamData;
  private players: SimPlayer[] = [];
  private ball: RenderBall = { x: HALF_W, y: HALF_H, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, rot: 0 };
  private ballOwnerId = -1;
  private lastTouchTeam: TeamSide = 0;
  private lastTouchPlayerId = -1;
  private shotCandidateTeam: TeamSide | -1 = -1;
  private shotCandidateTimer = 0;
  private gkHoldTimer = 0;
  private gkHolderId = -1;
  private kickoffWaiting = true;

  private activeIds: [number, number] = [6, 13]; // [P1 playerId, P2 playerId]
  private nextSwitchIds: [number, number] = [-1, -1];
  private score: [number, number] = [0, 0];
  private half: 1 | 2 | 3 | 4 = 1;
  private matchClockSec = 0; // real elapsed seconds inside current half
  private stats: MatchStats = createEmptyStats();
  private goals: GoalEvent[] = [];

  private bannerText = '';
  private bannerSubtext = '';
  private bannerColor = '#fde047';
  private bannerKey = 0;
  private cardFlash: { team: TeamSide; playerName: string; color: 'YELLOW' | 'RED' } | null = null;
  private cardFlashTimer = 0;

  private camX = HALF_W;
  private camY = HALF_H;
  private camZoom = 1.04;
  private shakeMag = 0;
  private netBillowLeft = 0;
  private netBillowRight = 0;
  private crowdExcitement = 0.08;
  private particles: Particle[] = [];

  // Instant Goal Replay Ring Buffer (~3.6s at ~30fps sampling)
  private replayBuffer: ReplayFrame[] = [];
  private replayRecordAccum = 0;
  private replayIndex = 0;
  private replayActiveFrames: ReplayFrame[] = [];
  private isReplaying = false;

  // Penalty Shootout state
  private penalty: PenaltyState | null = null;
  private penaltyResultTimer = 0;

  private pads: ConnectedPadInfo[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private cssW = 1280;
  private cssH = 720;

  constructor(
    canvas: HTMLCanvasElement,
    initialSettings: MatchSettings,
    onHudUpdate: (snap: HudSnapshot) => void,
    onMatchComplete?: (
      score: [number, number],
      penaltyScore: [number, number] | null,
      stats: MatchStats,
      goals: GoalEvent[]
    ) => void,
    onMenuInput?: (input: PlayerInput, screen: GameScreen) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context unavailable');
    this.ctx = context;

    this.settings = { ...initialSettings };
    this.onHudUpdate = onHudUpdate;
    this.onMatchComplete = onMatchComplete;
    this.onMenuInput = onMenuInput;
    this.homeTeam = getTeamById(this.settings.homeTeamId);
    this.awayTeam = getTeamById(this.settings.awayTeamId);
    audio.setMuted(this.settings.muted);

    this.input = new InputManager((pads) => {
      this.pads = pads;
      this.emitHud();
    });
    this.pads = this.input.getPadsInfo();

    this.handleResize();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    if (canvas.parentElement) this.resizeObserver.observe(canvas.parentElement);

    this.startDemoBackground();
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  destroy() {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.input.destroy();
  }

  // ---- External UI Controls ----

  updateSettings(partial: Partial<MatchSettings>) {
    const teamChanged =
      (partial.homeTeamId && partial.homeTeamId !== this.settings.homeTeamId) ||
      (partial.awayTeamId && partial.awayTeamId !== this.settings.awayTeamId);

    this.settings = { ...this.settings, ...partial };
    audio.setMuted(this.settings.muted);
    this.homeTeam = getTeamById(this.settings.homeTeamId);
    this.awayTeam = getTeamById(this.settings.awayTeamId);

    if (teamChanged && this.screen === 'TITLE') {
      this.spawnTeams();
      this.resetPositionsForKickoff(0);
    }
    this.emitHud();
  }

  setScreen(screen: GameScreen) {
    this.screen = screen;
    if (screen === 'TITLE') {
      this.startDemoBackground();
    }
    this.emitHud();
  }

  startMatch(overrideSettings?: Partial<MatchSettings>) {
    audio.unlock();
    if (overrideSettings) {
      this.settings = { ...this.settings, ...overrideSettings };
    }
    this.homeTeam = getTeamById(this.settings.homeTeamId);
    this.awayTeam = getTeamById(this.settings.awayTeamId);
    this.score = [0, 0];
    this.half = 1;
    this.matchClockSec = 0;
    this.stats = createEmptyStats();
    this.goals = [];
    this.particles = [];
    this.replayBuffer = [];
    this.replayActiveFrames = [];
    this.isReplaying = false;
    this.cardFlash = null;
    this.penalty = null;
    this.shotCandidateTeam = -1;
    this.shotCandidateTimer = 0;

    this.spawnTeams();

    if (this.settings.mode === 'PENALTIES') {
      this.screen = 'PLAYING';
      this.startPenaltyShootout(false);
    } else {
      this.screen = 'PLAYING';
      this.subPhase = 'SET_PIECE';
      this.setPiece = 'KICKOFF';
      this.setPieceTeam = 0;
      this.kickoffWaiting = true;
      this.resetPositionsForKickoff(0);
      this.showBanner('KICK OFF', `${this.homeTeam.shortName} VS ${this.awayTeam.shortName}`, '#fde047');
      audio.playWhistle('SHORT');
      this.input.rumble(0, 0.35, 160);
    }
    this.emitHud();
  }

  startPenaltyShootout(fromDraw = true) {
    audio.unlock();
    this.screen = 'PLAYING';
    this.isReplaying = false;
    this.penalty = {
      active: true,
      kickerTeam: 0,
      round: 1,
      turnInRound: 0,
      scores: fromDraw ? [0, 0] : [0, 0],
      history: [[], []],
      phase: 'AIM',
      timer: 0,
      aimX: 0,
      aimY: 0.35,
      power: 0,
      charging: false,
      keeperDive: 0,
      resultText: '',
      isSuddenDeath: false,
    };
    this.setupPenaltyKick();
    this.showBanner('PENALTY SHOOTOUT', 'BEST OF 5 ROUNDS', '#facc15');
    audio.playWhistle('DOUBLE');
    this.emitHud();
  }

  startSecondHalf() {
    audio.unlock();
    if (this.half === 1) {
      this.half = 2;
      this.matchClockSec = 0;
      this.screen = 'PLAYING';
      this.subPhase = 'SET_PIECE';
      this.setPiece = 'KICKOFF';
      this.setPieceTeam = 1;
      this.kickoffWaiting = true;
      this.resetPositionsForKickoff(1);
      this.showBanner('2ND HALF', 'TEAMS SWITCH ENDS', '#fde047');
      audio.playWhistle('SHORT');
      this.emitHud();
    } else if (this.half === 2) {
      this.half = 3;
      this.matchClockSec = 0;
      this.screen = 'PLAYING';
      this.subPhase = 'SET_PIECE';
      this.setPiece = 'KICKOFF';
      this.setPieceTeam = 0;
      this.kickoffWaiting = true;
      this.resetPositionsForKickoff(0);
      this.showBanner('EXTRA TIME', '1ST PERIOD', '#facc15');
      audio.playWhistle('SHORT');
      this.emitHud();
    } else if (this.half === 3) {
      this.half = 4;
      this.matchClockSec = 0;
      this.screen = 'PLAYING';
      this.subPhase = 'SET_PIECE';
      this.setPiece = 'KICKOFF';
      this.setPieceTeam = 1;
      this.kickoffWaiting = true;
      this.resetPositionsForKickoff(1);
      this.showBanner('EXTRA TIME', '2ND PERIOD', '#facc15');
      audio.playWhistle('SHORT');
      this.emitHud();
    }
  }

  togglePause() {
    if (this.screen === 'PLAYING') {
      this.screen = 'PAUSED';
      audio.playUiBlip('BACK');
      this.emitHud();
    } else if (this.screen === 'PAUSED') {
      this.screen = 'PLAYING';
      audio.playUiBlip('CONFIRM');
      this.emitHud();
    }
  }

  skipReplayOrCelebration() {
    if (this.subPhase === 'REPLAY' || this.subPhase === 'GOAL_CELEBRATION') {
      this.isReplaying = false;
      this.subPhase = 'SET_PIECE';
      this.setPiece = 'KICKOFF';
      const concedeTeam: TeamSide = this.lastScoredTeam === 0 ? 1 : 0;
      this.setPieceTeam = concedeTeam;
      this.kickoffWaiting = true;
      this.resetPositionsForKickoff(concedeTeam);
      audio.playWhistle('SHORT');
      this.emitHud();
    }
  }

  triggerInstantReplay() {
    if (this.replayActiveFrames.length > 20 && this.screen === 'PLAYING') {
      this.subPhase = 'REPLAY';
      this.isReplaying = true;
      this.replayIndex = 0;
      this.emitHud();
    }
  }

  setTouchMove(x: number, y: number) {
    this.input.setTouchMove(x, y);
  }

  setTouchButton(btn: 'pass' | 'shoot' | 'lob' | 'through' | 'sprint', held: boolean) {
    audio.unlock();
    this.input.setTouchButton(btn, held);
  }

  unlockAudio() {
    audio.unlock();
  }

  private lastScoredTeam: TeamSide = 0;

  private startDemoBackground() {
    this.homeTeam = getTeamById(this.settings.homeTeamId);
    this.awayTeam = getTeamById(this.settings.awayTeamId);
    this.score = [0, 0];
    this.half = 1;
    this.matchClockSec = 0;
    this.penalty = null;
    this.isReplaying = false;
    this.subPhase = 'LIVE';
    this.setPiece = 'NONE';
    this.kickoffWaiting = false;
    this.spawnTeams();
    this.resetPositionsForKickoff(0);
    this.kickoffWaiting = false;
    this.setPiece = 'NONE';
    this.subPhase = 'LIVE';
    // Give initial gentle kick in demo
    this.ball.vx = 180;
    this.ball.vy = (Math.random() - 0.5) * 120;
    this.camX = HALF_W;
    this.camY = HALF_H;
  }

  private handleResize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cssW = Math.max(320, rect.width);
    this.cssH = Math.max(240, rect.height);
    this.canvas.width = Math.round(this.cssW * dpr);
    this.canvas.height = Math.round(this.cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private isHomeAttackingRight(): boolean {
    return this.half === 1 || this.half === 3;
  }

  private attackDir(team: TeamSide): 1 | -1 {
    const homeRight = this.isHomeAttackingRight();
    if (team === 0) return homeRight ? 1 : -1;
    return homeRight ? -1 : 1;
  }

  private opponentGoalX(team: TeamSide): number {
    return this.attackDir(team) === 1 ? PITCH_W : 0;
  }

  private ownGoalX(team: TeamSide): number {
    return this.attackDir(team) === 1 ? 0 : PITCH_W;
  }

  private spawnTeams() {
    this.players = [];
    let idCounter = 0;

    const addTeam = (team: TeamData, side: TeamSide) => {
      const formKey = side === 0 ? this.settings.homeFormation : this.settings.awayFormation;
      const form = FORMATIONS[formKey];

      team.players.forEach((pd) => {
        const slot = form[pd.role];
        const p: SimPlayer = {
          id: idCounter++,
          team: side,
          role: pd.role,
          homeRole: pd.role,
          name: pd.name,
          num: pd.num,
          skin: pd.skin,
          hair: pd.hair,
          x: HALF_W,
          y: HALF_H,
          vx: 0,
          vy: 0,
          facingX: side === 0 ? 1 : -1,
          facingY: 0,
          stridePhase: Math.random() * 6,
          stamina: 1,
          isGk: pd.role === 'GK',
          isControlledBy: -1,
          isNextSwitch: -1,
          slidingTimer: 0,
          diveTimer: 0,
          diveDirY: 0,
          kickAnimTimer: 0,
          celebrateTimer: 0,
          stunTimer: 0,
          charge: 0,
          chargeType: 'NONE',
          yellowCards: 0,
          anchorX: slot.x * PITCH_W,
          anchorY: slot.y * PITCH_H,
          dribbleCd: 0,
          tackleCd: 0,
          skillCd: 0,
          passBufferTimer: 0,
          shootBufferTimer: 0,
          lobBufferTimer: 0,
          throughBufferTimer: 0,
          aiThinkTimer: Math.random() * 0.25,
          aiTargetX: HALF_W,
          aiTargetY: HALF_H,
          speedStat: team.ratings.speed / 100,
          shootStat: team.ratings.shoot / 100,
          passStat: team.ratings.pass / 100,
          defStat: team.ratings.defense / 100,
          slideVx: 0,
          slideVy: 0,
        };
        this.players.push(p);
      });
    };

    addTeam(this.homeTeam, 0);
    addTeam(this.awayTeam, 1);
    this.activeIds = [6, 13];
  }

  private resetPositionsForKickoff(kickingTeam: TeamSide) {
    this.ball = { x: HALF_W, y: HALF_H, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, rot: 0 };
    this.ballOwnerId = -1;
    this.gkHoldTimer = 0;
    this.gkHolderId = -1;
    this.shotCandidateTeam = -1;
    this.shotCandidateTimer = 0;
    this.netBillowLeft = 0;
    this.netBillowRight = 0;

    for (const p of this.players) {
      const formKey = p.team === 0 ? this.settings.homeFormation : this.settings.awayFormation;
      const slot = FORMATIONS[formKey][p.homeRole];
      const dir = this.attackDir(p.team);
      // Place strictly in own half
      let px: number;
      if (dir === 1) {
        px = slot.x * (HALF_W - 22) * 1.1;
        if (px > HALF_W - 34) px = HALF_W - 34;
      } else {
        px = PITCH_W - slot.x * (HALF_W - 22) * 1.1;
        if (px < HALF_W + 34) px = HALF_W + 34;
      }
      let py = slot.y * PITCH_H;

      // Kickoff striker stands right beside the center spot
      if (p.homeRole === 'FWD_R') {
        if (p.team === kickingTeam) {
          px = HALF_W - dir * 18;
          py = HALF_H;
        } else {
          px = HALF_W - dir * (CENTER_CIRCLE_R + 24);
          py = HALF_H;
        }
      } else if (p.homeRole === 'FWD_L') {
        if (p.team === kickingTeam) {
          px = HALF_W - dir * 48;
          py = HALF_H - 64;
        } else {
          px = HALF_W - dir * (CENTER_CIRCLE_R + 40);
          py = HALF_H + 54;
        }
      }

      p.x = px;
      p.y = py;
      p.vx = 0;
      p.vy = 0;
      p.facingX = dir;
      p.facingY = 0;
      p.slidingTimer = 0;
      p.diveTimer = 0;
      p.celebrateTimer = 0;
      p.stunTimer = 0;
      p.kickAnimTimer = 0;
      p.charge = 0;
      p.chargeType = 'NONE';
      p.dribbleCd = 0;
      p.tackleCd = 0;
      p.stamina = Math.min(1, p.stamina + 0.25);
    }

    // Select kickoff strikers as active controlled players
    const homeFwd = this.players.find((p) => p.team === 0 && p.homeRole === 'FWD_R');
    const awayFwd = this.players.find((p) => p.team === 1 && p.homeRole === 'FWD_R');
    if (homeFwd) this.activeIds[0] = homeFwd.id;
    if (awayFwd) this.activeIds[1] = awayFwd.id;

    this.camX = HALF_W;
    this.camY = HALF_H;
  }

  private showBanner(text: string, subtext: string, color: string) {
    this.bannerText = text;
    this.bannerSubtext = subtext;
    this.bannerColor = color;
    this.bannerKey++;
  }

  // ---- Main 60fps Loop ----

  private loop = (ts: number) => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(rawDt, 0.05);

    const isTwoP = this.settings.mode === 'FRIENDLY_2P';
    const [inp1, inp2] = this.input.poll(isTwoP, this.settings.ctrlLayout, dt);

    // Pause during active gameplay
    if (this.screen === 'PLAYING' && (inp1.pausePressed || inp2.pausePressed)) {
      this.togglePause();
    } else if (this.screen !== 'PLAYING') {
      // Forward crisp controller + keyboard navigation to React menus!
      const hasMenuAction =
        inp1.navX !== 0 ||
        inp1.navY !== 0 ||
        inp1.confirmPressed ||
        inp1.backPressed ||
        inp1.pausePressed ||
        inp1.bumperL ||
        inp1.bumperR;
      if (hasMenuAction) {
        this.onMenuInput?.(inp1, this.screen);
      }
    }

    if (this.screen === 'TITLE') {
      this.stepSimulation(dt, null, null, true);
    } else if (this.screen === 'PLAYING') {
      this.stepSimulation(dt, inp1, isTwoP ? inp2 : null, false);
    }

    this.renderFrame();

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.06) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  };

  private stepSimulation(dt: number, inp1: PlayerInput | null, inp2: PlayerInput | null, isDemo: boolean) {
    this.simTime += dt;

    // Decay screen shake & net billow & crowd excitement
    this.shakeMag *= Math.pow(0.002, dt);
    if (this.shakeMag < 0.25) this.shakeMag = 0;
    this.netBillowLeft *= Math.pow(0.03, dt);
    this.netBillowRight *= Math.pow(0.03, dt);

    const danger =
      Math.max(0, 1 - Math.abs(this.ball.x) / 360) + Math.max(0, 1 - Math.abs(PITCH_W - this.ball.x) / 360);
    const targetCrowd =
      this.subPhase === 'GOAL_CELEBRATION' ? 1 : Math.min(0.68, 0.08 + danger * 0.42 + (this.penalty?.active ? 0.35 : 0));
    this.crowdExcitement += (targetCrowd - this.crowdExcitement) * Math.min(1, dt * 3);
    audio.setCrowdIntensity(isDemo ? 0.04 : this.crowdExcitement);

    if (this.cardFlashTimer > 0) {
      this.cardFlashTimer -= dt;
      if (this.cardFlashTimer <= 0) this.cardFlash = null;
    }

    // Update particles regardless of hitstop
    this.updateParticles(dt);

    // Hitstop micro-freeze for crunchy heavy impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    // Dedicated Penalty Shootout simulation
    if (this.penalty?.active && !isDemo) {
      this.stepPenaltyShootout(dt, inp1, inp2);
      this.updateCamera(dt, true);
      return;
    }

    // Instant Goal Replay playback
    if (this.subPhase === 'REPLAY' && !isDemo) {
      if (inp1?.passPressed || inp1?.shootPressed || inp1?.confirmPressed) {
        this.skipReplayOrCelebration();
        return;
      }
      this.replayIndex += dt * 16.5; // ~0.55x slow motion
      const idx = Math.min(this.replayActiveFrames.length - 1, Math.floor(this.replayIndex));
      const frame = this.replayActiveFrames[idx];
      if (frame) {
        this.ball = { ...frame.ball };
        this.netBillowLeft = frame.netL;
        this.netBillowRight = frame.netR;
        frame.players.forEach((fp, i) => {
          const p = this.players[i];
          if (!p) return;
          p.x = fp.x;
          p.y = fp.y;
          p.vx = fp.vx;
          p.vy = fp.vy;
          p.facingX = fp.fx;
          p.facingY = fp.fy;
          p.stridePhase = fp.stride;
          p.slidingTimer = fp.sliding;
          p.diveTimer = fp.dive;
          p.diveDirY = fp.diveDir;
          p.kickAnimTimer = fp.kick;
          p.celebrateTimer = fp.cel;
        });
      }
      this.updateCamera(dt, false);
      if (this.replayIndex >= this.replayActiveFrames.length + 10) {
        this.skipReplayOrCelebration();
      }
      return;
    }

    // Goal Celebration phase
    if (this.subPhase === 'GOAL_CELEBRATION') {
      this.phaseTimer -= dt;
      this.updateBallPhysics(dt, true);
      for (const p of this.players) {
        if (p.team === this.lastScoredTeam) {
          p.celebrateTimer = 1;
          // Sprint joyfully toward corner flag
          const tx = p.homeRole === 'FWD_R' || p.homeRole === 'FWD_L' ? (this.lastScoredTeam === 0 ? PITCH_W - 80 : 80) : this.ball.x;
          const ty = HALF_H + (p.id % 2 === 0 ? -90 : 90);
          const dx = tx - p.x;
          const dy = ty - p.y;
          const d = Math.hypot(dx, dy);
          if (d > 48) {
            p.vx = (dx / d) * 145;
            p.vy = (dy / d) * 145;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.stridePhase += dt * 11;
          } else {
            p.vx *= 0.9;
            p.vy *= 0.9;
          }
        } else {
          p.vx *= 0.88;
          p.vy *= 0.88;
        }
      }
      // Subtle confetti bursts
      if (Math.random() < 0.35) {
        const cTeam = this.lastScoredTeam === 0 ? this.homeTeam : this.awayTeam;
        const colors = [cTeam.kit.primary, cTeam.kit.secondary, '#fde047', '#ffffff'];
        this.spawnParticle({
          x: this.camX + (Math.random() - 0.5) * 620,
          y: this.camY + (Math.random() - 0.5) * 280,
          z: 180 + Math.random() * 80,
          vx: (Math.random() - 0.5) * 80,
          vy: (Math.random() - 0.5) * 40,
          vz: -40 - Math.random() * 40,
          life: 1.6,
          maxLife: 1.6,
          size: 5 + Math.random() * 3,
          color: colors[Math.floor(Math.random() * colors.length)],
          gravity: 110,
          type: 'CONFETTI',
        });
      }

      this.updateCamera(dt, false);

      // Skip celebration early if user taps Pass/Shoot
      if (!isDemo && this.phaseTimer < 1.9 && (inp1?.passPressed || inp1?.shootPressed)) {
        this.skipReplayOrCelebration();
        return;
      }

      if (this.phaseTimer <= 0) {
        if (!isDemo && this.replayActiveFrames.length > 24) {
          this.subPhase = 'REPLAY';
          this.isReplaying = true;
          this.replayIndex = 0;
          this.emitHud();
        } else {
          this.skipReplayOrCelebration();
        }
      }
      return;
    }

    // Advance match clock during live play (not demo)
    if (!isDemo && (this.subPhase === 'LIVE' || this.setPiece === 'KICKOFF')) {
      const halfLimit = this.half >= 3 ? Math.round(this.settings.halfSeconds * 0.45) : this.settings.halfSeconds;
      if (this.subPhase === 'LIVE') {
        this.matchClockSec += dt;
        // Track possession %
        if (this.ballOwnerId !== -1) {
          const owner = this.players.find((p) => p.id === this.ballOwnerId);
          if (owner) this.stats.possession[owner.team] += dt;
        } else {
          this.stats.possession[this.lastTouchTeam] += dt * 0.5;
        }
      }
      if (this.matchClockSec >= halfLimit) {
        this.endCurrentHalf();
        return;
      }
    }

    // Set piece timer & aim control
    if (this.subPhase === 'SET_PIECE' && this.setPiece !== 'KICKOFF') {
      this.stepSetPiece(dt, inp1, inp2, isDemo);
      this.updateCamera(dt, false);
      return;
    }

    // Update shot tracking for saves/on-target
    if (this.shotCandidateTimer > 0) {
      this.shotCandidateTimer -= dt;
      if (this.shotCandidateTimer <= 0) this.shotCandidateTeam = -1;
    }

    // Auto-select best active player when defending/chasing
    if (!isDemo) {
      this.updateActivePlayerAssignment(0, inp1);
      if (inp2) {
        this.updateActivePlayerAssignment(1, inp2);
      }
    }

    // Reset marker flags
    for (const p of this.players) {
      p.isControlledBy = -1;
      p.isNextSwitch = -1;
    }
    if (!isDemo) {
      const p1 = this.players.find((p) => p.id === this.activeIds[0]);
      if (p1) p1.isControlledBy = 0;
      const n1 = this.findBestSwitchCandidate(0, this.activeIds[0]);
      if (n1) n1.isNextSwitch = 0;
      if (inp2) {
        const p2 = this.players.find((p) => p.id === this.activeIds[1]);
        if (p2) p2.isControlledBy = 1;
        const n2 = this.findBestSwitchCandidate(1, this.activeIds[1]);
        if (n2) n2.isNextSwitch = 1;
      }
    }

    // Pick 1 nearest AI presser per team so nobody clumps into a beehive!
    const presserIds: [number, number] = [
      this.findClosestFieldPlayer(0, this.ball.x, this.ball.y, isDemo ? -1 : this.activeIds[0]),
      this.findClosestFieldPlayer(1, this.ball.x, this.ball.y, inp2 ? this.activeIds[1] : -1),
    ];

    // Step every player
    for (const p of this.players) {
      if (p.dribbleCd > 0) p.dribbleCd -= dt;
      if (p.tackleCd > 0) p.tackleCd -= dt;
      if (p.skillCd > 0) p.skillCd -= dt;
      if (p.kickAnimTimer > 0) p.kickAnimTimer -= dt;
      if (p.celebrateTimer > 0) p.celebrateTimer -= dt;
      if (p.stunTimer > 0) p.stunTimer -= dt;
      if (p.passBufferTimer > 0) p.passBufferTimer -= dt;
      if (p.shootBufferTimer > 0) p.shootBufferTimer -= dt;
      if (p.lobBufferTimer > 0) p.lobBufferTimer -= dt;
      if (p.throughBufferTimer > 0) p.throughBufferTimer -= dt;

      if (p.isControlledBy === 0 && inp1) {
        this.stepHumanPlayer(p, inp1, 0, dt);
      } else if (p.isControlledBy === 1 && inp2) {
        this.stepHumanPlayer(p, inp2, 1, dt);
      } else if (p.isGk) {
        this.stepGoalkeeperAi(p, dt, isDemo ? null : p.team === 0 ? inp1 : inp2);
      } else {
        this.stepAiPlayer(p, dt, p.id === presserIds[p.team], isDemo);
      }
    }

    // Goalkeeper holding ball punt timer
    if (this.gkHolderId !== -1) {
      const gk = this.players.find((p) => p.id === this.gkHolderId);
      if (gk) {
        this.ball.x = gk.x + gk.facingX * 14;
        this.ball.y = gk.y + gk.facingY * 4;
        this.ball.z = 22;
        this.ball.vx = 0;
        this.ball.vy = 0;
        this.ball.vz = 0;
        this.gkHoldTimer -= dt;
        const humanInput = gk.isControlledBy === 0 ? inp1 : gk.isControlledBy === 1 ? inp2 : null;
        if (this.gkHoldTimer <= 0 || humanInput?.passPressed || humanInput?.shootPressed || humanInput?.lobPressed) {
          this.gkDistribute(gk, humanInput);
        }
      }
    }

    // Soft player-to-player separation so sprites don't stack invisibly
    this.resolvePlayerCollisions();

    // Update 3D ball physics & goal/boundary checks
    if (this.gkHolderId === -1) {
      this.updateBallPhysics(dt, false);
    }

    // Check ball interactions (dribble catch, interception, GK save)
    if (this.gkHolderId === -1) {
      this.resolveBallOwnership();
    }

    // Record instant replay frame (~30fps)
    this.replayRecordAccum += dt;
    if (this.replayRecordAccum >= 0.033 && !isDemo) {
      this.replayRecordAccum = 0;
      this.pushReplayFrame();
    }

    this.updateCamera(dt, false);
  }

  private pushReplayFrame() {
    this.replayBuffer.push({
      ball: { ...this.ball },
      players: this.players.map((p) => ({
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        fx: p.facingX,
        fy: p.facingY,
        stride: p.stridePhase,
        sliding: p.slidingTimer,
        dive: p.diveTimer,
        diveDir: p.diveDirY,
        kick: p.kickAnimTimer,
        cel: p.celebrateTimer,
      })),
      netL: this.netBillowLeft,
      netR: this.netBillowRight,
    });
    if (this.replayBuffer.length > 105) {
      this.replayBuffer.shift();
    }
  }

  private endCurrentHalf() {
    audio.playWhistle(this.half === 2 || this.half === 4 ? 'TRIPLE' : 'DOUBLE');
    this.isReplaying = false;

    if (this.half === 1) {
      this.screen = 'HALF_TIME';
      this.emitHud();
      return;
    }

    // Draw handling
    if (this.score[0] === this.score[1]) {
      if (this.settings.mode === 'CUP' || this.settings.extraTimeEnabled) {
        if (this.half === 2) {
          this.screen = 'HALF_TIME'; // transition to Extra Time
          this.emitHud();
          return;
        } else if (this.half === 3) {
          this.screen = 'HALF_TIME';
          this.emitHud();
          return;
        } else if (this.half === 4) {
          this.startPenaltyShootout(true);
          return;
        }
      }
    }

    this.screen = 'FULL_TIME';
    this.onMatchComplete?.(this.score, null, this.stats, this.goals);
    this.emitHud();
  }

  // ---- Human Control ----

  private stepHumanPlayer(p: SimPlayer, inp: PlayerInput, slot: 0 | 1, dt: number) {
    if (p.stunTimer > 0) {
      p.vx *= Math.pow(0.05, dt);
      p.vy *= Math.pow(0.05, dt);
      this.moveAndClampPlayer(p, dt);
      return;
    }

    // Handle active slide tackle momentum
    if (p.slidingTimer > 0) {
      p.slidingTimer -= dt;
      p.vx = p.slideVx;
      p.vy = p.slideVy;
      p.slideVx *= Math.pow(0.08, dt);
      p.slideVy *= Math.pow(0.08, dt);
      this.moveAndClampPlayer(p, dt);
      if (Math.random() < 0.7) {
        this.spawnTurfBurst(p.x, p.y, 1);
      }
      this.checkSlideTackleHit(p);
      return;
    }

    const ownsBall = this.ballOwnerId === p.id;
    const teamOwnsBall = this.ballOwnerId !== -1 && this.players.find((x) => x.id === this.ballOwnerId)?.team === p.team;

    // Input buffering (makes one-touch volleys & passes super responsive!)
    if (inp.passPressed) p.passBufferTimer = 0.18;
    if (inp.shootPressed) p.shootBufferTimer = 0.18;
    if (inp.lobPressed) p.lobBufferTimer = 0.18;
    if (inp.throughPressed) p.throughBufferTimer = 0.18;

    // Movement velocity
    const moveMag = Math.hypot(inp.moveX, inp.moveY);
    const sprinting = inp.sprint && moveMag > 0.2 && p.stamina > 0.08;
    if (sprinting) {
      p.stamina = Math.max(0.02, p.stamina - dt * 0.22);
    } else {
      p.stamina = Math.min(1, p.stamina + dt * (moveMag > 0.1 ? 0.1 : 0.26));
    }

    const baseSpeed = 192 + p.speedStat * 46;
    const rainPenalty = this.settings.weather === 'RAIN' ? 0.96 : 1;
    const dribbleFactor = ownsBall ? 0.91 : 1.0;
    const sprintMult = sprinting ? 1.24 : 1.0;
    const maxSpeed = baseSpeed * dribbleFactor * sprintMult * rainPenalty;

    if (moveMag > 0.05) {
      const tx = inp.moveX * maxSpeed;
      const ty = inp.moveY * maxSpeed;
      const accel = ownsBall ? 13 : 16;
      p.vx += (tx - p.vx) * Math.min(1, accel * dt);
      p.vy += (ty - p.vy) * Math.min(1, accel * dt);
      p.facingX = inp.moveX / moveMag;
      p.facingY = inp.moveY / moveMag;
    } else {
      p.vx *= Math.pow(0.002, dt);
      p.vy *= Math.pow(0.002, dt);
    }

    this.moveAndClampPlayer(p, dt);

    // Subtle sprint turf flecks
    if (sprinting && Math.random() < 0.22) {
      this.spawnTurfBurst(p.x - p.facingX * 8, p.y - p.facingY * 4, 1);
    }

    // ---- Skill Move / Quick Feint Burst ----
    if (inp.skillPressed && p.skillCd <= 0 && ownsBall) {
      p.skillCd = 0.85;
      p.vx += p.facingX * 155 - p.facingY * 70;
      p.vy += p.facingY * 155 + p.facingX * 70;
      p.dribbleCd = 0.08;
      this.spawnTurfBurst(p.x, p.y, 4);
      audio.playKick(0.28);
      this.input.rumble(slot, 0.25, 70);
    }

    // Keep ball led nicely ahead when dribbling
    if (ownsBall) {
      const lead = sprinting ? 20 : 14;
      const bx = p.x + p.facingX * lead;
      const by = p.y + p.facingY * lead * 0.88;
      this.ball.x += (bx - this.ball.x) * Math.min(1, dt * 18);
      this.ball.y += (by - this.ball.y) * Math.min(1, dt * 18);
      this.ball.z = Math.max(0, this.ball.z * 0.7);
      this.ball.vx = p.vx;
      this.ball.vy = p.vy;
      this.ball.vz = 0;
      this.ball.rot += Math.hypot(p.vx, p.vy) * dt * 0.04;
    }

    // ---- FC 26 Actions WITH BALL (or close enough for one-touch volley!) ----
    const ballDist = Math.hypot(this.ball.x - p.x, this.ball.y - p.y);
    const canKick = ownsBall || (ballDist < 36 && this.ball.z < 38 && !teamOwnsBall && p.dribbleCd <= 0);

    if (canKick) {
      // Charge Shoot (B/O Classic, X/Square Alt)
      // Hold RB/R1 for Finesse Curve Shot, LB/L1 for Chip Shot!
      if (inp.shootHeld && (p.chargeType === 'NONE' || p.chargeType === 'SHOOT')) {
        p.chargeType = 'SHOOT';
        p.charge = Math.min(1, p.charge + dt * 1.48);
      } else if (p.chargeType === 'SHOOT' && !inp.shootHeld) {
        const pow = Math.max(0.24, p.charge);
        p.charge = 0;
        p.chargeType = 'NONE';
        this.executeShot(p, pow, inp.moveX, inp.moveY, inp.curveMod, slot, inp.switchHeld);
      } else if (p.chargeType === 'NONE' && inp.lobHeld) {
        p.chargeType = 'LOB';
        p.charge = Math.min(1, p.charge + dt * 1.38);
      } else if (p.chargeType === 'LOB' && !inp.lobHeld) {
        const pow = Math.max(0.3, p.charge);
        p.charge = 0;
        p.chargeType = 'NONE';
        this.executeLob(p, pow, inp.moveX, inp.moveY, slot);
      } else if (p.chargeType === 'NONE' && inp.passHeld) {
        p.chargeType = 'PASS';
        p.charge = Math.min(1, p.charge + dt * 2.15);
      } else if (p.chargeType === 'PASS' && !inp.passHeld) {
        const pow = Math.max(0.22, p.charge);
        p.charge = 0;
        p.chargeType = 'NONE';
        // RB/R1 + Pass = Driven fast ground laser!
        this.executePass(p, inp.curveMod ? Math.max(0.85, pow) : pow, inp.moveX, inp.moveY, false, slot);
      } else if (p.chargeType === 'NONE' && p.throughBufferTimer > 0 && ownsBall) {
        p.throughBufferTimer = 0;
        this.executePass(p, 0.72, inp.moveX, inp.moveY, true, slot);
      } else if (p.chargeType === 'NONE' && ownsBall && p.shootBufferTimer > 0 && !inp.shootHeld) {
        p.shootBufferTimer = 0;
        this.executeShot(p, 0.62, inp.moveX, inp.moveY, inp.curveMod, slot, inp.switchHeld);
      } else if (p.chargeType === 'NONE' && ownsBall && p.passBufferTimer > 0 && !inp.passHeld) {
        p.passBufferTimer = 0;
        this.executePass(p, inp.curveMod ? 0.85 : 0.52, inp.moveX, inp.moveY, false, slot);
      }
      return;
    }

    // Cancel stale charge if lost ball
    if (p.charge > 0) {
      p.charge = 0;
      p.chargeType = 'NONE';
    }

    // ---- AUTHENTIC FC 26 ACTIONS WITHOUT BALL (Defense) ----
    // LB / L1: Switch Player!
    if (inp.switchPressed) {
      const next = this.findBestSwitchCandidate(p.team, p.id);
      if (next) {
        this.activeIds[slot] = next.id;
        audio.playUiBlip('MOVE');
      }
      return;
    }

    // A / X (passHeld): CONTAIN / PRESS ball carrier smoothly!
    if (inp.passHeld) {
      const dx = this.ball.x - p.x;
      const dy = this.ball.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 24) {
        const containSpeed = maxSpeed * (inp.jockey ? 0.86 : 1.02);
        p.vx = (dx / d) * containSpeed;
        p.vy = (dy / d) * containSpeed;
        p.facingX = dx / d;
        p.facingY = dy / d;
        this.moveAndClampPlayer(p, dt);
      }
    } else if (inp.jockey) {
      // LT / L2: Tight Jockey lateral shuffle facing the ball!
      const dx = this.ball.x - p.x;
      const dy = this.ball.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      p.facingX = dx / d;
      p.facingY = dy / d;
    }

    // B / O (Classic) / X / Square (Alt): STAND TACKLE!
    if (inp.shootPressed && p.tackleCd <= 0) {
      this.performStandTackle(p, slot);
    } else if (inp.lobPressed && p.tackleCd <= 0) {
      // X / Square (Classic) / B / O (Alt): SLIDE TACKLE!
      this.performSlideTackle(p, slot);
    }
  }

  private performStandTackle(p: SimPlayer, slot: 0 | 1 | -1) {
    p.tackleCd = 0.42;
    p.kickAnimTimer = 0.2;
    const dx = this.ball.x - p.x;
    const dy = this.ball.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 46 && this.ball.z < 26) {
      const owner = this.players.find((x) => x.id === this.ballOwnerId);
      if (owner && owner.team !== p.team) {
        owner.stunTimer = 0.35;
        owner.dribbleCd = 0.45;
        this.ballOwnerId = p.id;
        this.lastTouchTeam = p.team;
        this.lastTouchPlayerId = p.id;
        this.stats.tackles[p.team]++;
        this.kickoffWaiting = false;
        this.setPiece = 'NONE';
        this.subPhase = 'LIVE';
        this.hitstopTimer = 0.032;
        this.shakeMag = 4;
        this.spawnTurfBurst(this.ball.x, this.ball.y, 6);
        audio.playKick(0.5);
        if (slot !== -1) this.input.rumble(slot, 0.45, 110);
      } else if (!owner) {
        this.ballOwnerId = p.id;
        this.lastTouchTeam = p.team;
        this.lastTouchPlayerId = p.id;
        audio.playKick(0.32);
      }
    } else if (d > 1) {
      // Small lunging poke forward
      p.vx += (dx / d) * 110;
      p.vy += (dy / d) * 110;
    }
  }

  private performSlideTackle(p: SimPlayer, slot: 0 | 1 | -1) {
    p.tackleCd = 0.92;
    p.slidingTimer = 0.36;
    const speed = 325;
    let dx = p.facingX;
    let dy = p.facingY;
    const bd = Math.hypot(this.ball.x - p.x, this.ball.y - p.y);
    if (bd < 130 && bd > 4) {
      // Slight magnetic aim toward ball so slides feel crisp & fair
      dx = (this.ball.x - p.x) / bd * 0.6 + p.facingX * 0.4;
      dy = (this.ball.y - p.y) / bd * 0.6 + p.facingY * 0.4;
      const m = Math.hypot(dx, dy);
      dx /= m;
      dy /= m;
    }
    p.facingX = dx;
    p.facingY = dy;
    p.slideVx = dx * speed;
    p.slideVy = dy * speed;
    audio.playSlideTackle();
    this.spawnTurfBurst(p.x, p.y, 8);
    if (slot !== -1) this.input.rumble(slot, 0.35, 120);
  }

  private checkSlideTackleHit(p: SimPlayer) {
    const ballDist = Math.hypot(this.ball.x - p.x, this.ball.y - p.y);
    if (ballDist < 29 && this.ball.z < 20 && p.dribbleCd <= 0) {
      const prevOwner = this.players.find((x) => x.id === this.ballOwnerId);
      if (prevOwner && prevOwner.team !== p.team) {
        prevOwner.stunTimer = 0.55;
        prevOwner.dribbleCd = 0.6;
        this.stats.tackles[p.team]++;
      }
      this.ballOwnerId = -1;
      p.dribbleCd = 0.35;
      this.lastTouchTeam = p.team;
      this.lastTouchPlayerId = p.id;
      this.ball.vx = p.facingX * 260 + (Math.random() - 0.5) * 40;
      this.ball.vy = p.facingY * 260 + (Math.random() - 0.5) * 40;
      this.ball.vz = 65;
      this.hitstopTimer = 0.04;
      this.shakeMag = 6;
      this.spawnTurfBurst(this.ball.x, this.ball.y, 10);
      audio.playKick(0.65);
      return;
    }

    // Check reckless foul against opponent without touching ball
    for (const opp of this.players) {
      if (opp.team === p.team || opp.isGk || opp.stunTimer > 0) continue;
      const d = Math.hypot(opp.x - p.x, opp.y - p.y);
      if (d < 25 && ballDist > 42) {
        opp.stunTimer = 0.65;
        if (this.settings.fouls === 'CLASSIC' && this.screen === 'PLAYING' && this.subPhase === 'LIVE') {
          this.triggerFoul(p, opp);
          return;
        }
      }
    }
  }

  private triggerFoul(fouler: SimPlayer, victim: SimPlayer) {
    this.stats.fouls[fouler.team]++;
    fouler.yellowCards++;
    this.stats.yellowCards[fouler.team]++;
    audio.playWhistle('LONG');
    this.shakeMag = 5;
    this.cardFlash = {
      team: fouler.team,
      playerName: `${fouler.num}. ${fouler.name}`,
      color: 'YELLOW',
    };
    this.cardFlashTimer = 2.4;

    // Check penalty box foul
    const victimGoalX = this.ownGoalX(fouler.team);
    const inBox =
      Math.abs(victim.x - victimGoalX) < PEN_BOX_W &&
      Math.abs(victim.y - HALF_H) < PEN_BOX_H * 0.5;

    this.ballOwnerId = -1;
    this.subPhase = 'SET_PIECE';
    this.setPiece = 'FREE_KICK';
    this.setPieceTeam = victim.team;
    this.setPieceTimer = 1.6;
    this.ball.x = Math.max(40, Math.min(PITCH_W - 40, victim.x));
    this.ball.y = Math.max(40, Math.min(PITCH_H - 40, victim.y));
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.setPieceAimX = this.attackDir(victim.team);
    this.setPieceAimY = 0;
    this.showBanner(
      inBox ? 'FOUL · FREE KICK' : 'YELLOW CARD',
      `${fouler.name} BOOKED`,
      '#facc15'
    );
  }

  // ---- Kicking Actions ----

  private executePass(
    p: SimPlayer,
    power01: number,
    aimX: number,
    aimY: number,
    isThrough: boolean,
    slot: 0 | 1 | -1
  ) {
    this.kickoffWaiting = false;
    this.setPiece = 'NONE';
    this.subPhase = 'LIVE';

    const ax = Math.hypot(aimX, aimY) > 0.15 ? aimX : p.facingX;
    const ay = Math.hypot(aimX, aimY) > 0.15 ? aimY : p.facingY;
    const aLen = Math.hypot(ax, ay) || 1;
    const dx = ax / aLen;
    const dy = ay / aLen;

    const target = this.findPassTarget(p, dx, dy, isThrough);
    let tx = dx;
    let ty = dy;
    let speed = 380 + power01 * 210;

    if (target) {
      const lead = isThrough ? 95 : 22;
      const gx = target.x + (isThrough ? this.attackDir(p.team) * lead : target.vx * 0.22);
      const gy = target.y + target.vy * 0.24;
      const vx = gx - p.x;
      const vy = gy - p.y;
      const dist = Math.hypot(vx, vy) || 1;
      tx = vx / dist;
      ty = vy / dist;
      speed = Math.max(330, Math.min(640, dist * (isThrough ? 1.55 : 1.45) + 160));
    }

    const err = (1 - p.passStat) * 0.1;
    const ang = Math.atan2(ty, tx) + (Math.random() - 0.5) * err;
    this.ball.vx = Math.cos(ang) * speed;
    this.ball.vy = Math.sin(ang) * speed;
    this.ball.vz = isThrough ? 45 : 14;
    this.ball.spin = 0;
    this.ballOwnerId = -1;
    p.dribbleCd = 0.24;
    p.kickAnimTimer = 0.22;
    this.lastTouchTeam = p.team;
    this.lastTouchPlayerId = p.id;
    audio.playKick(0.38 + power01 * 0.25);
    this.spawnWhitePuff(this.ball.x, this.ball.y, 3);
    if (slot !== -1) this.input.rumble(slot, 0.2, 60);

    // Smooth auto-switch to receiving teammate in 1P/2P so play feels fluid!
    if (target && slot !== -1 && this.settings.autoSwitch) {
      this.activeIds[slot] = target.id;
    }
  }

  private executeLob(p: SimPlayer, power01: number, aimX: number, aimY: number, slot: 0 | 1 | -1) {
    this.kickoffWaiting = false;
    this.setPiece = 'NONE';
    this.subPhase = 'LIVE';

    const ax = Math.hypot(aimX, aimY) > 0.15 ? aimX : p.facingX;
    const ay = Math.hypot(aimX, aimY) > 0.15 ? aimY : p.facingY;
    const len = Math.hypot(ax, ay) || 1;
    const dx = ax / len;
    const dy = ay / len;

    const speed = 340 + power01 * 255;
    this.ball.vx = dx * speed;
    this.ball.vy = dy * speed;
    this.ball.vz = 215 + power01 * 175;
    this.ball.spin = (Math.random() - 0.5) * 0.5;
    this.ballOwnerId = -1;
    p.dribbleCd = 0.28;
    p.kickAnimTimer = 0.24;
    this.lastTouchTeam = p.team;
    this.lastTouchPlayerId = p.id;
    audio.playKick(0.62);
    this.spawnTurfBurst(this.ball.x, this.ball.y, 5);
    if (slot !== -1) this.input.rumble(slot, 0.35, 95);
  }

  private executeShot(
    p: SimPlayer,
    power01: number,
    aimX: number,
    aimY: number,
    finesseMod: boolean,
    slot: 0 | 1 | -1,
    chipMod = false
  ) {
    this.kickoffWaiting = false;
    this.setPiece = 'NONE';
    this.subPhase = 'LIVE';

    const gx = this.opponentGoalX(p.team);
    const dir = this.attackDir(p.team);

    // Intuitive FC aiming: hold Up/Down to pick top or bottom corner; neutral aims away from keeper!
    let targetY = HALF_H;
    const oppGk = this.players.find((x) => x.team !== p.team && x.isGk);
    if (Math.abs(aimY) > 0.16) {
      targetY = HALF_H + aimY * (GOAL_W * 0.43);
    } else if (oppGk) {
      targetY = oppGk.y > HALF_H ? HALF_H - GOAL_W * 0.34 : HALF_H + GOAL_W * 0.34;
    } else {
      targetY = HALF_H + (p.y > HALF_H ? -1 : 1) * GOAL_W * 0.3;
    }

    let vx = gx - p.x;
    let vy = targetY - p.y;
    const dist = Math.hypot(vx, vy) || 1;
    vx /= dist;
    vy /= dist;

    // Respect explicit backward clearance if stick held hard away from goal
    if (aimX * dir < -0.62) {
      vx = aimX;
      vy = aimY;
      const m = Math.hypot(vx, vy) || 1;
      vx /= m;
      vy /= m;
    }

    const powerStat = 0.92 + p.shootStat * 0.16;
    let speed: number;
    let vz: number;
    let spinAmount = 0;

    if (chipMod) {
      // Authentic FC L1/LB Chip Shot — delicate high arc over a rushing keeper!
      speed = (375 + power01 * 185) * powerStat;
      vz = 265 + power01 * 115;
      spinAmount = 0;
    } else if (finesseMod) {
      // Authentic FC R1/RB Finesse Curve Shot — placed smoothly around the keeper!
      speed = (500 + power01 * 270) * powerStat;
      vz = 68 + power01 * 105;
      // Bend inward from the outside side toward far corner
      spinAmount = (p.y >= HALF_H ? 1 : -1) * 2.55;
    } else {
      // Blistering power shot — stays cleanly under crossbar unless massively overcharged!
      speed = (545 + power01 * 320) * powerStat;
      const overcharge = power01 > 0.93 ? (power01 - 0.93) * 14 : 0;
      vz = 54 + power01 * 135 + overcharge * 135;
      spinAmount = aimY * -0.9;
    }

    const inaccuracy = finesseMod
      ? (1 - p.shootStat) * 0.055
      : (1 - p.shootStat) * 0.085 + (power01 > 0.94 ? 0.1 : 0);
    const finalAng = Math.atan2(vy, vx) + (Math.random() - 0.5) * inaccuracy;

    this.ball.vx = Math.cos(finalAng) * speed;
    this.ball.vy = Math.sin(finalAng) * speed;
    this.ball.vz = vz;
    this.ball.spin = spinAmount;

    this.ballOwnerId = -1;
    p.dribbleCd = 0.26;
    p.kickAnimTimer = 0.26;
    this.lastTouchTeam = p.team;
    this.lastTouchPlayerId = p.id;
    this.stats.shots[p.team]++;
    if (vx * dir > 0.35 && Math.abs(targetY - HALF_H) < GOAL_W * 0.54) {
      this.stats.shotsOnTarget[p.team]++;
      this.shotCandidateTeam = p.team;
      this.shotCandidateTimer = 1.6;
    }

    audio.playKick(chipMod ? 0.52 : 0.78 + power01 * 0.22);
    this.spawnWhitePuff(this.ball.x, this.ball.y, 7);
    if (power01 > 0.6 && !chipMod) {
      this.hitstopTimer = 0.036;
      this.shakeMag = Math.max(this.shakeMag, 6 + power01 * 5);
    }
    if (slot !== -1) this.input.rumble(slot, 0.45 + power01 * 0.4, 150);
  }

  private findPassTarget(p: SimPlayer, dirX: number, dirY: number, isThrough: boolean): SimPlayer | null {
    let best: SimPlayer | null = null;
    let bestScore = -Infinity;
    const attack = this.attackDir(p.team);

    for (const mate of this.players) {
      if (mate.team !== p.team || mate.id === p.id) continue;
      const dx = mate.x - p.x;
      const dy = mate.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 42 || dist > 720) continue;

      const dot = (dx / dist) * dirX + (dy / dist) * dirY;
      if (dot < 0.22) continue;

      const forwardBonus = isThrough ? (dx * attack) / 400 : 0;
      const score = dot * 2.2 - dist / 650 + forwardBonus;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  // ---- Set Pieces ----

  private stepSetPiece(dt: number, inp1: PlayerInput | null, inp2: PlayerInput | null, isDemo: boolean) {
    const takerTeam = this.setPieceTeam;
    const taker = this.players.find((p) => p.id === this.activeIds[takerTeam]) || this.players.find((p) => p.team === takerTeam && !p.isGk)!;
    if (!taker) return;

    const isHumanTaker = !isDemo && (takerTeam === 0 || (takerTeam === 1 && inp2 !== null));
    const hInp = takerTeam === 0 ? inp1 : inp2;

    if (isHumanTaker && hInp) {
      if (Math.hypot(hInp.moveX, hInp.moveY) > 0.2) {
        const len = Math.hypot(hInp.moveX, hInp.moveY);
        this.setPieceAimX = hInp.moveX / len;
        this.setPieceAimY = hInp.moveY / len;
      }
      this.setPieceTimer -= dt;
      if (hInp.passPressed || hInp.shootPressed || hInp.lobPressed || this.setPieceTimer <= -1.2) {
        if (this.setPiece === 'CORNER' || this.setPiece === 'GOAL_KICK' || hInp.lobPressed) {
          this.executeLob(taker, 0.72, this.setPieceAimX, this.setPieceAimY, takerTeam);
        } else {
          this.executePass(taker, 0.65, this.setPieceAimX, this.setPieceAimY, false, takerTeam);
        }
      }
    } else {
      this.setPieceTimer -= dt;
      if (this.setPieceTimer <= 0) {
        const dir = this.attackDir(takerTeam);
        const ax = this.setPiece === 'CORNER' ? -dir * 0.45 : dir * 0.85;
        const ay = this.setPiece === 'CORNER' ? (this.ball.y < HALF_H ? 0.85 : -0.85) : (Math.random() - 0.5) * 0.5;
        if (this.setPiece === 'CORNER' || this.setPiece === 'GOAL_KICK') {
          this.executeLob(taker, 0.7, ax, ay, -1);
        } else {
          this.executePass(taker, 0.62, ax, ay, false, -1);
        }
      }
    }
  }

  private triggerOutOfBounds(type: SetPieceType, team: TeamSide, bx: number, by: number) {
    this.ballOwnerId = -1;
    this.gkHolderId = -1;
    this.subPhase = 'SET_PIECE';
    this.setPiece = type;
    this.setPieceTeam = team;
    this.setPieceTimer = 1.65;
    this.ball.x = bx;
    this.ball.y = by;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.spin = 0;

    const dir = this.attackDir(team);
    this.setPieceAimX = type === 'CORNER' ? -dir * 0.3 : dir;
    this.setPieceAimY = type === 'THROW_IN' ? (by < HALF_H ? 1 : -1) : type === 'CORNER' ? (by < HALF_H ? 1 : -1) : 0;

    // Teleport taker cleanly next to ball
    const taker = this.players.find((p) => p.team === team && !p.isGk);
    if (taker) {
      taker.x = bx - this.setPieceAimX * 14;
      taker.y = by - this.setPieceAimY * 14;
      taker.vx = 0;
      taker.vy = 0;
      taker.facingX = this.setPieceAimX;
      taker.facingY = this.setPieceAimY;
      this.activeIds[team] = taker.id;
    }

    if (type === 'CORNER') this.stats.corners[team]++;
    audio.playWhistle('SHORT');

    const label =
      type === 'THROW_IN'
        ? 'THROW IN'
        : type === 'CORNER'
        ? 'CORNER KICK'
        : 'GOAL KICK';
    const tData = team === 0 ? this.homeTeam : this.awayTeam;
    this.showBanner(label, tData.name.toUpperCase(), '#f8fafc');
  }

  // ---- AI Players & Goalkeepers ----

  private stepGoalkeeperAi(gk: SimPlayer, dt: number, humanInp: PlayerInput | null) {
    if (gk.diveTimer > 0) {
      gk.diveTimer -= dt;
      gk.x += gk.vx * dt;
      gk.y += gk.vy * dt;
      gk.vx *= Math.pow(0.15, dt);
      gk.vy *= Math.pow(0.15, dt);
      return;
    }

    const goalX = this.ownGoalX(gk.team);
    const dir = this.attackDir(gk.team);
    const diffMult = this.settings.difficulty === 'ROOKIE' ? 0.8 : this.settings.difficulty === 'LEGEND' ? 1.15 : 0.98;

    // Allow human keeper rush with Y/V/Triangle!
    const rushing = humanInp?.throughHeld && this.ballOwnerId !== gk.id;

    let targetX = goalX + dir * 24;
    let targetY = HALF_H + (this.ball.y - HALF_H) * 0.42;
    targetY = Math.max(HALF_H - GOAL_W * 0.42, Math.min(HALF_H + GOAL_W * 0.42, targetY));

    const ballThreat = Math.abs(this.ball.x - goalX) < 340 && this.ball.vx * dir < -180;
    if (rushing) {
      targetX = this.ball.x;
      targetY = this.ball.y;
    } else if (ballThreat && this.ball.z < GOAL_H + 20) {
      // Predict Y where ball crosses goal line
      const tCross = (goalX - this.ball.x) / (this.ball.vx || -1);
      if (tCross > 0 && tCross < 0.7) {
        const predY = this.ball.y + this.ball.vy * tCross;
        if (Math.abs(predY - HALF_H) < GOAL_W * 0.56) {
          targetY = Math.max(HALF_H - GOAL_W * 0.48, Math.min(HALF_H + GOAL_W * 0.48, predY));
          // Trigger acrobatic dive if ball close and moving fast!
          if (tCross < 0.34 && Math.abs(predY - gk.y) > 20 && Math.abs(this.ball.vx) > 280) {
            gk.diveTimer = 0.42;
            gk.diveDirY = predY >= gk.y ? 1 : -1;
            gk.vy = gk.diveDirY * 260 * diffMult;
            gk.vx = dir * 20;
            this.spawnTurfBurst(gk.x, gk.y, 4);
            return;
          }
        }
      }
    }

    const dx = targetX - gk.x;
    const dy = targetY - gk.y;
    const dist = Math.hypot(dx, dy);
    const maxSpeed = (rushing ? 245 : 195) * diffMult;
    if (dist > 4) {
      gk.vx = (dx / dist) * Math.min(maxSpeed, dist * 7);
      gk.vy = (dy / dist) * Math.min(maxSpeed, dist * 7);
      gk.facingX = Math.sign(this.ball.x - gk.x) || dir;
      gk.facingY = 0;
    } else {
      gk.vx *= 0.8;
      gk.vy *= 0.8;
    }
    this.moveAndClampPlayer(gk, dt);
  }

  private gkDistribute(gk: SimPlayer, humanInp: PlayerInput | null) {
    this.gkHolderId = -1;
    this.ballOwnerId = -1;
    gk.dribbleCd = 0.6;
    const dir = this.attackDir(gk.team);
    let ax: number = dir;
    let ay = (Math.random() - 0.5) * 0.6;
    if (humanInp && Math.hypot(humanInp.moveX, humanInp.moveY) > 0.2) {
      ax = humanInp.moveX;
      ay = humanInp.moveY;
    }
    const len = Math.hypot(ax, ay) || 1;
    this.ball.vx = (ax / len) * 440;
    this.ball.vy = (ay / len) * 440;
    this.ball.vz = 195;
    this.ball.z = 22;
    audio.playKick(0.66);
    this.spawnWhitePuff(gk.x, gk.y, 4);
  }

  private stepAiPlayer(p: SimPlayer, dt: number, isPresser: boolean, isDemo: boolean) {
    if (p.stunTimer > 0) {
      p.vx *= Math.pow(0.05, dt);
      p.vy *= Math.pow(0.05, dt);
      this.moveAndClampPlayer(p, dt);
      return;
    }
    if (p.slidingTimer > 0) {
      p.slidingTimer -= dt;
      p.vx = p.slideVx;
      p.vy = p.slideVy;
      p.slideVx *= Math.pow(0.08, dt);
      p.slideVy *= Math.pow(0.08, dt);
      this.moveAndClampPlayer(p, dt);
      this.checkSlideTackleHit(p);
      return;
    }

    const diff = this.settings.difficulty;
    const diffMult = isDemo ? 0.96 : diff === 'ROOKIE' ? 0.78 : diff === 'LEGEND' ? 1.12 : 0.94;
    const formKey = p.team === 0 ? this.settings.homeFormation : this.settings.awayFormation;
    const slot = FORMATIONS[formKey][p.homeRole];
    const dir = this.attackDir(p.team);
    const ownsBall = this.ballOwnerId === p.id;
    const owner = this.ballOwnerId !== -1 ? this.players.find((x) => x.id === this.ballOwnerId) : null;
    const teamHasBall = owner?.team === p.team;

    const maxSpeed = (176 + p.speedStat * 42) * diffMult;

    if (ownsBall) {
      const gx = this.opponentGoalX(p.team);
      const distGoal = Math.hypot(gx - p.x, HALF_H - p.y);
      p.aiThinkTimer -= dt;

      // Shoot when inside attacking range with a lane!
      if (distGoal < 330 && Math.random() < dt * (distGoal < 210 ? 3.5 : 1.4)) {
        this.executeShot(p, 0.52 + Math.random() * 0.34, dir, (Math.random() - 0.5) * 0.8, Math.random() < 0.35, -1);
        return;
      }

      // Check close opponent pressure -> pass!
      const nearestOpp = this.findNearestOpponent(p);
      if (p.aiThinkTimer <= 0 && nearestOpp && nearestOpp.dist < 92) {
        p.aiThinkTimer = 0.55;
        const fwdMate = this.findPassTarget(p, dir, (Math.random() - 0.5) * 0.6, Math.random() < 0.35);
        if (fwdMate) {
          this.executePass(p, 0.58, fwdMate.x - p.x, fwdMate.y - p.y, false, -1);
          return;
        }
      }

      // Otherwise dribble toward goal with slight weaving
      const weaveY = HALF_H + Math.sin(this.simTime * 2 + p.id) * 90;
      const dx = gx - p.x;
      const dy = weaveY - p.y;
      const d = Math.hypot(dx, dy) || 1;
      p.vx = (dx / d) * maxSpeed * 0.88;
      p.vy = (dy / d) * maxSpeed * 0.88;
      p.facingX = dx / d;
      p.facingY = dy / d;
      this.moveAndClampPlayer(p, dt);

      const lead = 15;
      this.ball.x += (p.x + p.facingX * lead - this.ball.x) * Math.min(1, dt * 17);
      this.ball.y += (p.y + p.facingY * lead * 0.85 - this.ball.y) * Math.min(1, dt * 17);
      this.ball.z = 0;
      this.ball.vx = p.vx;
      this.ball.vy = p.vy;
      this.ball.rot += Math.hypot(p.vx, p.vy) * dt * 0.04;
      return;
    }

    // Off-the-ball movement: either Presser chasing ball, or Tactical Formation Runner!
    let tx: number;
    let ty: number;

    if (isPresser && (!teamHasBall || !owner)) {
      tx = this.ball.x;
      ty = this.ball.y;
      // Attempt tackle if opponent dribbling close
      if (owner && owner.team !== p.team && p.tackleCd <= 0) {
        const od = Math.hypot(owner.x - p.x, owner.y - p.y);
        if (od < 42 && Math.random() < dt * (diff === 'LEGEND' ? 4.2 : diff === 'ROOKIE' ? 1.5 : 2.8)) {
          this.performStandTackle(p, -1);
        } else if (od > 50 && od < 92 && Math.random() < dt * (diff === 'LEGEND' ? 0.65 : 0.25)) {
          this.performSlideTackle(p, -1);
        }
      }
    } else {
      // Shift tactical anchor with ball phase so team moves together cleanly!
      const ballXNorm = this.ball.x / PITCH_W;
      const baseX = dir === 1 ? slot.x * PITCH_W : PITCH_W - slot.x * PITCH_W;
      const phaseShift = (ballXNorm - 0.5) * 440 + (teamHasBall ? dir * 110 : -dir * 70);
      tx = Math.max(85, Math.min(PITCH_W - 85, baseX + phaseShift));
      const ballYOffset = (this.ball.y - HALF_H) * 0.34;
      ty = Math.max(55, Math.min(PITCH_H - 55, slot.y * PITCH_H + ballYOffset));

      // Keep out of center circle on kickoff wait
      if (this.kickoffWaiting && p.team !== this.setPieceTeam) {
        const dCenter = Math.hypot(tx - HALF_W, ty - HALF_H);
        if (dCenter < CENTER_CIRCLE_R + 25) {
          tx -= dir * 60;
        }
      }
    }

    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 10) {
      const spd = isPresser ? maxSpeed * 0.96 : maxSpeed * 0.8;
      const wantVx = (dx / d) * Math.min(spd, d * 5.2);
      const wantVy = (dy / d) * Math.min(spd, d * 5.2);
      p.vx += (wantVx - p.vx) * Math.min(1, dt * 10);
      p.vy += (wantVy - p.vy) * Math.min(1, dt * 10);
      p.facingX = dx / d;
      p.facingY = dy / d;
    } else {
      p.vx *= Math.pow(0.02, dt);
      p.vy *= Math.pow(0.02, dt);
      p.facingX = Math.sign(this.ball.x - p.x) || dir;
      p.facingY = 0;
    }

    this.moveAndClampPlayer(p, dt);
  }

  private moveAndClampPlayer(p: SimPlayer, dt: number) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = Math.max(12, Math.min(PITCH_W - 12, p.x));
    p.y = Math.max(14, Math.min(PITCH_H - 14, p.y));
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > 18) {
      p.stridePhase += dt * (speed / 21);
    }
  }

  private resolvePlayerCollisions() {
    for (let i = 0; i < this.players.length; i++) {
      const a = this.players[i];
      for (let j = i + 1; j < this.players.length; j++) {
        const b = this.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minDist = PLAYER_R * 1.9;
        if (d > 0.01 && d < minDist) {
          const push = (minDist - d) * 0.5;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  // ---- 3D Ball Physics, Posts, Net & Goal Detection ----

  private updateBallPhysics(dt: number, celebrationMode: boolean) {
    // 4 physics micro-steps per frame so blazing shots NEVER tunnel through posts, crossbar, or goal line!
    const subSteps = 4;
    const subDt = dt / subSteps;
    const b = this.ball;
    const goalTopY = HALF_H - GOAL_W / 2;
    const goalBotY = HALF_H + GOAL_W / 2;

    for (let step = 0; step < subSteps; step++) {
      const prevX = b.x;
      const prevY = b.y;
      const prevZ = b.z;

      // Magnus curve spin bends flight path perpendicular to velocity
      if (Math.abs(b.spin) > 0.04 && (b.z > 1 || Math.hypot(b.vx, b.vy) > 190)) {
        const speed = Math.hypot(b.vx, b.vy);
        if (speed > 1) {
          const perpX = -b.vy / speed;
          const perpY = b.vx / speed;
          const force = b.spin * speed * 0.54;
          b.vx += perpX * force * subDt;
          b.vy += perpY * force * subDt;
        }
        b.spin *= Math.pow(0.45, subDt);
      }

      b.x += b.vx * subDt;
      b.y += b.vy * subDt;
      b.z += b.vz * subDt;
      b.vz -= GRAVITY * subDt;

      // Ground bounce & turf friction
      if (b.z <= 0) {
        b.z = 0;
        if (b.vz < -58) {
          const intensity = Math.min(1, Math.abs(b.vz) / 360);
          b.vz = -b.vz * 0.58;
          audio.playBounce(intensity);
          if (this.settings.weather === 'RAIN') {
            this.spawnSplash(b.x, b.y);
          }
        } else {
          b.vz = 0;
        }
        const friction = this.settings.weather === 'RAIN' ? 0.54 : 0.36;
        b.vx *= Math.pow(friction, subDt);
        b.vy *= Math.pow(friction, subDt);
      } else {
        b.vx *= Math.pow(0.78, subDt);
        b.vy *= Math.pow(0.78, subDt);
      }

      b.rot += Math.hypot(b.vx, b.vy) * subDt * 0.048;

      const insideLeftGoalX = b.x < 0;
      const insideRightGoalX = b.x > PITCH_W;
      const insideGoalMouthY = b.y > goalTopY - 2 && b.y < goalBotY + 2;

      // Full 3D Goal Cage Net Containment (Back net + Side nets + Roof net!)
      if ((insideLeftGoalX || insideRightGoalX) && insideGoalMouthY) {
        // Side netting (keeps ball trapped inside the goal cage!)
        if (b.y < goalTopY + BALL_R) {
          b.y = goalTopY + BALL_R;
          b.vy = Math.abs(b.vy) * 0.28;
          if (insideLeftGoalX) this.netBillowLeft = Math.min(1.4, this.netBillowLeft + 0.35);
          else this.netBillowRight = Math.min(1.4, this.netBillowRight + 0.35);
        }
        if (b.y > goalBotY - BALL_R) {
          b.y = goalBotY - BALL_R;
          b.vy = -Math.abs(b.vy) * 0.28;
          if (insideLeftGoalX) this.netBillowLeft = Math.min(1.4, this.netBillowLeft + 0.35);
          else this.netBillowRight = Math.min(1.4, this.netBillowRight + 0.35);
        }
        // Roof netting (never flies up out of the goal!)
        if (b.z > GOAL_H - BALL_R && b.vz > 0) {
          b.z = GOAL_H - BALL_R;
          b.vz = -Math.abs(b.vz) * 0.3;
          if (insideLeftGoalX) this.netBillowLeft = Math.min(1.4, this.netBillowLeft + 0.35);
          else this.netBillowRight = Math.min(1.4, this.netBillowRight + 0.35);
        }
      }

      // Back net wall collision
      if (b.x < -GOAL_DEPTH + BALL_R && insideGoalMouthY) {
        b.x = -GOAL_DEPTH + BALL_R;
        b.vx = Math.abs(b.vx) * 0.18;
        b.vy *= 0.65;
        this.netBillowLeft = Math.min(1.45, this.netBillowLeft + 0.8);
        audio.playNetSwish();
      }
      if (b.x > PITCH_W + GOAL_DEPTH - BALL_R && insideGoalMouthY) {
        b.x = PITCH_W + GOAL_DEPTH - BALL_R;
        b.vx = -Math.abs(b.vx) * 0.18;
        b.vy *= 0.65;
        this.netBillowRight = Math.min(1.45, this.netBillowRight + 0.8);
        audio.playNetSwish();
      }

      if (celebrationMode) continue;

      // Post & Crossbar Collisions (metallic clang!)
      for (const gx of [0, PITCH_W]) {
        // Upright posts
        for (const py of [goalTopY, goalBotY]) {
          const d = Math.hypot(b.x - gx, b.y - py);
          if (d < BALL_R + GOAL_POST_R && b.z < GOAL_H + BALL_R) {
            const nx = (b.x - gx) / (d || 1);
            const ny = (b.y - py) / (d || 1);
            b.x = gx + nx * (BALL_R + GOAL_POST_R + 1.2);
            b.y = py + ny * (BALL_R + GOAL_POST_R + 1.2);
            const dot = b.vx * nx + b.vy * ny;
            if (dot < 0) {
              b.vx = (b.vx - 2 * dot * nx) * 0.72;
              b.vy = (b.vy - 2 * dot * ny) * 0.72;
              this.hitstopTimer = 0.045;
              this.shakeMag = 10;
              audio.playPostClang();
              audio.playCrowdGasp();
              this.spawnSparks(gx, py, b.z);
              this.input.rumble(0, 0.85, 220);
            }
          }
        }
        // Horizontal crossbar (exact thickness & downward/outward bounce!)
        if (Math.abs(b.x - gx) < BALL_R + 3.5 && b.y > goalTopY + 3 && b.y < goalBotY - 3) {
          const dz = b.z - GOAL_H;
          if (Math.abs(dz) < BALL_R + 3.5) {
            const signX = gx === 0 ? 1 : -1;
            const goingIn = b.vx * signX < 0;
            if (goingIn) {
              // If ball is mostly under bar, deflect DOWN/IN or OUT cleanly!
              if (dz < -2.2) {
                b.vz = -Math.abs(b.vz) * 0.55 - 80;
                b.z = GOAL_H - BALL_R - 3.6;
              } else {
                b.vx = -b.vx * 0.65;
                b.vz = Math.abs(b.vz) * 0.45 + 65;
                b.x = gx + signX * (BALL_R + 4);
              }
              this.hitstopTimer = 0.042;
              this.shakeMag = 10;
              audio.playPostClang();
              audio.playCrowdGasp();
              this.spawnSparks(gx, b.y, GOAL_H);
              this.input.rumble(0, 0.85, 220);
            }
          }
        }
      }

      // Sideline Throw-ins (only when actually outside pitch ends)
      if (b.x >= 0 && b.x <= PITCH_W && (b.y < -BALL_R || b.y > PITCH_H + BALL_R)) {
        const sideY = b.y < 0 ? 4 : PITCH_H - 4;
        const throwTeam: TeamSide = this.lastTouchTeam === 0 ? 1 : 0;
        this.triggerOutOfBounds('THROW_IN', throwTeam, Math.max(30, Math.min(PITCH_W - 30, b.x)), sideY);
        return;
      }

      // Exact Interpolated Crossing of LEFT goal line (x = 0)
      if (prevX >= 0 && b.x < 0) {
        const frac = prevX / Math.max(0.0001, prevX - b.x);
        const crossY = prevY + (b.y - prevY) * frac;
        const crossZ = prevZ + (b.z - prevZ) * frac;
        if (crossY > goalTopY + 1 && crossY < goalBotY - 1 && crossZ < GOAL_H + 1) {
          const scoringTeam: TeamSide = this.isHomeAttackingRight() ? 1 : 0;
          this.scoreGoal(scoringTeam, 'LEFT');
          return;
        }
        const isHomeGoalSide = this.isHomeAttackingRight();
        const defendingTeam: TeamSide = isHomeGoalSide ? 0 : 1;
        const attackingTeam: TeamSide = isHomeGoalSide ? 1 : 0;
        if (this.lastTouchTeam === defendingTeam) {
          this.triggerOutOfBounds('CORNER', attackingTeam, 12, crossY < HALF_H ? 12 : PITCH_H - 12);
        } else {
          this.triggerOutOfBounds('GOAL_KICK', defendingTeam, 62, crossY < HALF_H ? HALF_H - 95 : HALF_H + 95);
        }
        return;
      }

      // Exact Interpolated Crossing of RIGHT goal line (x = PITCH_W)
      if (prevX <= PITCH_W && b.x > PITCH_W) {
        const frac = (PITCH_W - prevX) / Math.max(0.0001, b.x - prevX);
        const crossY = prevY + (b.y - prevY) * frac;
        const crossZ = prevZ + (b.z - prevZ) * frac;
        if (crossY > goalTopY + 1 && crossY < goalBotY - 1 && crossZ < GOAL_H + 1) {
          const scoringTeam: TeamSide = this.isHomeAttackingRight() ? 0 : 1;
          this.scoreGoal(scoringTeam, 'RIGHT');
          return;
        }
        const isAwayGoalSide = this.isHomeAttackingRight();
        const defendingTeam: TeamSide = isAwayGoalSide ? 1 : 0;
        const attackingTeam: TeamSide = isAwayGoalSide ? 0 : 1;
        if (this.lastTouchTeam === defendingTeam) {
          this.triggerOutOfBounds('CORNER', attackingTeam, PITCH_W - 12, crossY < HALF_H ? 12 : PITCH_H - 12);
        } else {
          this.triggerOutOfBounds('GOAL_KICK', defendingTeam, PITCH_W - 62, crossY < HALF_H ? HALF_H - 95 : HALF_H + 95);
        }
        return;
      }
    }
  }

  private resolveBallOwnership() {
    const b = this.ball;
    // Never steal or catch a ball that has already crossed into a goal!
    if (b.x < 4 || b.x > PITCH_W - 4) return;

    for (const p of this.players) {
      if (p.dribbleCd > 0 || p.stunTimer > 0) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);

      if (p.isGk) {
        const reach = p.diveTimer > 0 ? 31 : 22;
        const maxZ = p.diveTimer > 0 ? 52 : 44; // top-corner screamers can genuinely beat keeper!
        if (d < reach && b.z < maxZ) {
          const speed = Math.hypot(b.vx, b.vy);
          if (this.shotCandidateTeam !== -1 && this.shotCandidateTeam !== p.team) {
            this.stats.saves[p.team]++;
            this.shotCandidateTeam = -1;
            audio.playCrowdGasp();
          }
          if (speed > 470 && Math.random() < 0.72) {
            // Parry hard shot sideways for exciting rebounds!
            const dir = this.attackDir(p.team);
            b.vx = dir * (220 + Math.random() * 90);
            b.vy = (b.y > HALF_H ? 1 : -1) * (240 + Math.random() * 90);
            b.vz = 85;
            p.dribbleCd = 0.48;
            this.ballOwnerId = -1;
            this.lastTouchTeam = p.team;
            this.shakeMag = 6;
            audio.playKick(0.7);
            this.spawnWhitePuff(b.x, b.y, 5);
          } else {
            this.gkHolderId = p.id;
            this.gkHoldTimer = 1.1;
            this.ballOwnerId = p.id;
            this.lastTouchTeam = p.team;
            this.lastTouchPlayerId = p.id;
            b.vx = 0;
            b.vy = 0;
            b.vz = 0;
            audio.playKick(0.25);
          }
          return;
        }
        continue;
      }

      if (d < 22 && b.z < 22) {
        const prevOwner = this.players.find((x) => x.id === this.ballOwnerId);
        if (prevOwner && prevOwner.id === p.id) continue;
        // Don't trivially steal from an un-stunned opponent without a tackle button
        if (prevOwner && prevOwner.team !== p.team && p.slidingTimer <= 0) {
          continue;
        }
        this.ballOwnerId = p.id;
        this.lastTouchTeam = p.team;
        this.lastTouchPlayerId = p.id;
        this.kickoffWaiting = false;
        this.setPiece = 'NONE';
        this.subPhase = 'LIVE';
        p.dribbleCd = 0.1;

        if (this.screen === 'PLAYING' && p.team === 0 && this.settings.autoSwitch) {
          this.activeIds[0] = p.id;
        } else if (this.screen === 'PLAYING' && p.team === 1 && this.settings.mode === 'FRIENDLY_2P' && this.settings.autoSwitch) {
          this.activeIds[1] = p.id;
        }
        audio.playKick(0.18);
        return;
      }
    }
  }

  private scoreGoal(scoringTeam: TeamSide, netSide: 'LEFT' | 'RIGHT') {
    if (this.subPhase === 'GOAL_CELEBRATION') return;
    if (netSide === 'LEFT') this.netBillowLeft = 1.35;
    else this.netBillowRight = 1.35;

    const scorer = this.players.find((p) => p.id === this.lastTouchPlayerId) || this.players.find((p) => p.team === scoringTeam && p.homeRole === 'FWD_R')!;
    const isOwnGoal = scorer.team !== scoringTeam;

    if (this.screen !== 'TITLE') {
      this.score[scoringTeam]++;
      this.goals.push({
        team: scoringTeam,
        scorerName: scorer.name,
        scorerNum: scorer.num,
        minute: this.getDisplayMinute(),
        isOwnGoal,
      });
    }

    this.lastScoredTeam = scoringTeam;
    this.ballOwnerId = -1;
    this.gkHolderId = -1;
    this.subPhase = 'GOAL_CELEBRATION';
    this.phaseTimer = this.screen === 'TITLE' ? 2.2 : 2.9;
    this.replayActiveFrames = [...this.replayBuffer];
    this.replayBuffer = [];
    this.shakeMag = 14;
    this.hitstopTimer = 0.055;

    audio.playNetSwish();
    audio.playWhistle('SHORT');
    audio.playGoalFanfare();
    this.input.rumble(0, 0.95, 380);
    if (this.settings.mode === 'FRIENDLY_2P') {
      this.input.rumble(1, 0.95, 380);
    }

    const tData = scoringTeam === 0 ? this.homeTeam : this.awayTeam;
    this.showBanner(
      'GOAL!!',
      `${tData.shortName} · ${scorer.name} ${this.getDisplayMinute()}'${isOwnGoal ? ' (OG)' : ''}`,
      tData.kit.primary
    );
    this.emitHud();
  }

  // ---- Interactive Penalty Shootout ----

  private setupPenaltyKick() {
    if (!this.penalty) return;
    const isHomeKicking = this.penalty.kickerTeam === 0;
    const goalX = this.isHomeAttackingRight() ? PITCH_W : 0;
    const dir = this.isHomeAttackingRight() ? 1 : -1;
    const spotX = goalX - dir * PEN_SPOT_X;

    this.ball = { x: spotX, y: HALF_H, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, rot: 0 };
    this.ballOwnerId = -1;
    this.gkHolderId = -1;

    // Hide everyone except active kicker & defending keeper near center
    for (const p of this.players) {
      p.vx = 0;
      p.vy = 0;
      p.diveTimer = 0;
      p.celebrateTimer = 0;
      p.x = HALF_W + (p.id % 5) * 16 - 32;
      p.y = HALF_H + (p.team === 0 ? -90 : 90);
    }

    const kicker = this.players.find((p) => p.team === (isHomeKicking ? 0 : 1) && p.homeRole === 'FWD_R')!;
    const keeper = this.players.find((p) => p.team === (isHomeKicking ? 1 : 0) && p.isGk)!;
    kicker.x = spotX - dir * 38;
    kicker.y = HALF_H;
    kicker.facingX = dir;
    kicker.facingY = 0;

    keeper.x = goalX - dir * 16;
    keeper.y = HALF_H;
    keeper.facingX = -dir;
    keeper.facingY = 0;

    this.activeIds[0] = isHomeKicking ? kicker.id : keeper.id;
    this.activeIds[1] = isHomeKicking ? keeper.id : kicker.id;

    this.penalty.phase = 'AIM';
    this.penalty.aimX = 0;
    this.penalty.aimY = 0.32;
    this.penalty.power = 0;
    this.penalty.charging = false;
    this.penalty.keeperDive = 0;
    this.penalty.resultText = '';
    this.penalty.timer = 0;
  }

  private stepPenaltyShootout(dt: number, inp1: PlayerInput | null, inp2: PlayerInput | null) {
    const pen = this.penalty!;
    const goalX = this.isHomeAttackingRight() ? PITCH_W : 0;
    const dir = this.isHomeAttackingRight() ? 1 : -1;
    const isHumanKick = pen.kickerTeam === 0 || (pen.kickerTeam === 1 && inp2 !== null);
    const kInp = pen.kickerTeam === 0 ? inp1 : inp2;
    const dInp = pen.kickerTeam === 0 ? inp2 : inp1;

    const kicker = this.players.find((p) => p.team === pen.kickerTeam && p.homeRole === 'FWD_R')!;
    const keeper = this.players.find((p) => p.team !== pen.kickerTeam && p.isGk)!;

    if (pen.phase === 'AIM') {
      pen.timer += dt;
      if (isHumanKick && kInp) {
        pen.aimX = Math.max(-1, Math.min(1, pen.aimX + kInp.moveY * dt * 2.1));
        pen.aimY = Math.max(0.08, Math.min(0.95, pen.aimY - kInp.moveX * dir * dt * 1.4));
        if (kInp.shootHeld || kInp.passHeld) {
          pen.charging = true;
          pen.power = Math.min(1, pen.power + dt * 1.3);
        } else if (pen.charging) {
          this.firePenaltyShot(pen, kicker, keeper, goalX, dir, dInp);
        }
      } else {
        // Player is goalkeeper defending against CPU kicker!
        if (dInp && Math.abs(dInp.moveY) > 0.25) {
          pen.keeperDive = dInp.moveY < 0 ? -1 : 1;
        }
        if (pen.timer > 1.25) {
          pen.aimX = (Math.random() - 0.5) * 1.7;
          pen.aimY = 0.2 + Math.random() * 0.55;
          pen.power = 0.52 + Math.random() * 0.34;
          this.firePenaltyShot(pen, kicker, keeper, goalX, dir, dInp);
        }
      }
    } else if (pen.phase === 'SHOT') {
      this.updateBallPhysics(dt, true);
      if (keeper.diveTimer > 0) {
        keeper.diveTimer -= dt;
        keeper.y += keeper.vy * dt;
      }
      pen.timer += dt;
      const crossed = (dir === 1 && this.ball.x >= goalX - 8) || (dir === -1 && this.ball.x <= goalX + 8);
      if (crossed || pen.timer > 0.9) {
        const inGoalY = Math.abs(this.ball.y - HALF_H) < GOAL_W * 0.49;
        const inGoalZ = this.ball.z < GOAL_H;
        const keeperReach = Math.abs(this.ball.y - keeper.y) < 34 && this.ball.z < 58;
        let outcome: 'GOAL' | 'SAVE' | 'MISS' = 'GOAL';
        if (!inGoalY || !inGoalZ) outcome = 'MISS';
        else if (keeperReach) outcome = 'SAVE';

        pen.history[pen.kickerTeam].push(outcome);
        if (outcome === 'GOAL') {
          pen.scores[pen.kickerTeam]++;
          pen.resultText = 'GOAL!!';
          if (dir === 1) this.netBillowRight = 1.3;
          else this.netBillowLeft = 1.3;
          audio.playNetSwish();
          audio.playGoalFanfare();
          kicker.celebrateTimer = 2;
        } else if (outcome === 'SAVE') {
          pen.resultText = 'SAVED!';
          this.ball.vx = -this.ball.vx * 0.4;
          audio.playKick(0.8);
          audio.playCrowdGasp();
        } else {
          pen.resultText = 'MISSED!';
          audio.playCrowdGasp();
        }
        pen.phase = 'RESULT';
        this.penaltyResultTimer = 1.6;
        this.showBanner(pen.resultText, `${pen.scores[0]} - ${pen.scores[1]}`, outcome === 'GOAL' ? '#fde047' : '#f87171');
        this.emitHud();
      }
    } else if (pen.phase === 'RESULT') {
      this.updateBallPhysics(dt, true);
      this.penaltyResultTimer -= dt;
      if (this.penaltyResultTimer <= 0) {
        const h0 = pen.history[0].length;
        const h1 = pen.history[1].length;
        const s0 = pen.scores[0];
        const s1 = pen.scores[1];
        const maxRounds = 5;

        // Check early clincher or sudden death resolution
        const rem0 = Math.max(0, maxRounds - h0);
        const rem1 = Math.max(0, maxRounds - h1);
        const decided =
          (h0 <= maxRounds && h1 <= maxRounds && (s0 > s1 + rem1 || s1 > s0 + rem0)) ||
          (h0 >= maxRounds && h1 >= maxRounds && h0 === h1 && s0 !== s1);

        if (decided) {
          pen.active = false;
          this.screen = 'PENALTY_END';
          audio.playWhistle('TRIPLE');
          this.onMatchComplete?.(this.score, [s0, s1], this.stats, this.goals);
          this.emitHud();
          return;
        }

        // Next kick
        if (pen.turnInRound === 0) {
          pen.turnInRound = 1;
          pen.kickerTeam = 1;
        } else {
          pen.turnInRound = 0;
          pen.kickerTeam = 0;
          pen.round++;
          if (pen.round > 5) pen.isSuddenDeath = true;
        }
        this.setupPenaltyKick();
        this.emitHud();
      }
    }
  }

  private firePenaltyShot(
    pen: PenaltyState,
    kicker: SimPlayer,
    keeper: SimPlayer,
    goalX: number,
    dir: 1 | -1,
    dInp: PlayerInput | null
  ) {
    const targetY = HALF_H + pen.aimX * (GOAL_W * 0.44);
    const dx = goalX - this.ball.x;
    const dy = targetY - this.ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = 560 + pen.power * 230;
    const overErr = pen.power > 0.94 ? 32 : 0;

    this.ball.vx = (dx / dist) * speed;
    this.ball.vy = (dy / dist) * speed + (Math.random() - 0.5) * 28;
    this.ball.vz = 75 + pen.aimY * 145 + overErr;

    kicker.kickAnimTimer = 0.25;
    kicker.x += dir * 24;

    // Determine keeper dive
    let dive: -1 | 0 | 1;
    if (dInp && pen.kickerTeam === 0 && this.settings.mode === 'FRIENDLY_2P') {
      dive = dInp.moveY < -0.2 ? -1 : dInp.moveY > 0.2 ? 1 : 0;
    } else if (pen.kickerTeam === 1 && dInp) {
      dive = dInp.moveY < -0.2 ? -1 : dInp.moveY > 0.2 ? 1 : pen.keeperDive;
    } else {
      const r = Math.random();
      dive = r < 0.36 ? -1 : r < 0.72 ? 1 : 0;
    }
    keeper.diveTimer = 0.45;
    keeper.diveDirY = dive;
    keeper.vy = dive * 235;
    pen.phase = 'SHOT';
    pen.timer = 0;
    audio.playKick(0.85);
    this.shakeMag = 7;
  }

  // ---- Selection Helpers ----

  private updateActivePlayerAssignment(slot: 0 | 1, inp: PlayerInput | null) {
    const current = this.players.find((p) => p.id === this.activeIds[slot]);
    if (!current || current.team !== slot) {
      const best = this.findClosestFieldPlayer(slot, this.ball.x, this.ball.y, -1);
      if (best !== -1) this.activeIds[slot] = best;
      return;
    }
    // Auto switch only if far away AND ball isn't owned by us AND no manual charge active
    if (
      this.settings.autoSwitch &&
      this.ballOwnerId !== current.id &&
      current.charge <= 0 &&
      !inp?.lobHeld
    ) {
      const dCur = Math.hypot(current.x - this.ball.x, current.y - this.ball.y);
      const bestId = this.findClosestFieldPlayer(slot, this.ball.x, this.ball.y, -1);
      const best = this.players.find((p) => p.id === bestId);
      if (best && best.id !== current.id) {
        const dBest = Math.hypot(best.x - this.ball.x, best.y - this.ball.y);
        if (dBest + 55 < dCur) {
          this.activeIds[slot] = best.id;
        }
      }
    }
  }

  private findBestSwitchCandidate(team: TeamSide, excludeId: number): SimPlayer | null {
    let best: SimPlayer | null = null;
    let bestD = Infinity;
    for (const p of this.players) {
      if (p.team !== team || p.isGk || p.id === excludeId) continue;
      const d = Math.hypot(p.x - this.ball.x, p.y - this.ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  private findClosestFieldPlayer(team: TeamSide, tx: number, ty: number, excludeId: number): number {
    let bestId = -1;
    let bestD = Infinity;
    for (const p of this.players) {
      if (p.team !== team || p.isGk || p.id === excludeId) continue;
      const d = Math.hypot(p.x - tx, p.y - ty);
      if (d < bestD) {
        bestD = d;
        bestId = p.id;
      }
    }
    return bestId;
  }

  private findNearestOpponent(p: SimPlayer): { player: SimPlayer; dist: number } | null {
    let best: SimPlayer | null = null;
    let bestD = Infinity;
    for (const opp of this.players) {
      if (opp.team === p.team) continue;
      const d = Math.hypot(opp.x - p.x, opp.y - p.y);
      if (d < bestD) {
        bestD = d;
        best = opp;
      }
    }
    return best ? { player: best, dist: bestD } : null;
  }

  // ---- Particles & Camera ----

  private spawnParticle(pt: Particle) {
    if (this.particles.length > 220) this.particles.shift();
    this.particles.push(pt);
  }

  private spawnTurfBurst(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      this.spawnParticle({
        x,
        y,
        z: 3,
        vx: (Math.random() - 0.5) * 140,
        vy: (Math.random() - 0.5) * 110,
        vz: 65 + Math.random() * 85,
        life: 0.42 + Math.random() * 0.2,
        maxLife: 0.62,
        size: 3 + Math.random() * 2.5,
        color: i % 2 === 0 ? '#1c6b30' : '#654c2e',
        gravity: 380,
        type: 'TURF',
      });
    }
  }

  private spawnWhitePuff(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      this.spawnParticle({
        x,
        y,
        z: 4,
        vx: (Math.random() - 0.5) * 90,
        vy: (Math.random() - 0.5) * 70,
        vz: 20 + Math.random() * 45,
        life: 0.28 + Math.random() * 0.14,
        maxLife: 0.42,
        size: 4 + Math.random() * 3,
        color: '#f8fafc',
        gravity: 60,
        type: 'DUST',
      });
    }
  }

  private spawnSparks(x: number, y: number, z: number) {
    for (let i = 0; i < 12; i++) {
      this.spawnParticle({
        x,
        y,
        z,
        vx: (Math.random() - 0.5) * 240,
        vy: (Math.random() - 0.5) * 240,
        vz: 80 + Math.random() * 140,
        life: 0.35 + Math.random() * 0.2,
        maxLife: 0.55,
        size: 4,
        color: i % 2 === 0 ? '#fde047' : '#ffffff',
        gravity: 320,
        type: 'SPARK',
      });
    }
  }

  private spawnSplash(x: number, y: number) {
    this.spawnParticle({
      x,
      y,
      z: 1,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0.28,
      maxLife: 0.28,
      size: 16,
      color: 'rgba(220, 240, 255, 0.7)',
      gravity: 0,
      type: 'RING',
    });
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
      p.vz -= p.gravity * dt;
    }
  }

  private updateCamera(dt: number, penaltyCam: boolean) {
    let targetX = this.ball.x + this.ball.vx * 0.16;
    let targetY = this.ball.y;
    let targetZoom = this.screen === 'TITLE' ? 1.06 : 1.08;

    if (penaltyCam) {
      targetX = this.isHomeAttackingRight() ? PITCH_W - 210 : 210;
      targetY = HALF_H;
      targetZoom = 1.24;
    } else if (this.subPhase === 'GOAL_CELEBRATION') {
      targetZoom = 1.26;
    } else if (this.subPhase === 'REPLAY') {
      targetZoom = 1.2;
    }

    // Clamp so stadium stays framed nicely
    targetX = Math.max(360, Math.min(PITCH_W - 360, targetX));
    targetY = Math.max(220, Math.min(PITCH_H - 220, targetY));

    this.camX += (targetX - this.camX) * Math.min(1, dt * 4.8);
    this.camY += (targetY - this.camY) * Math.min(1, dt * 3.8);
    this.camZoom += (targetZoom - this.camZoom) * Math.min(1, dt * 2.5);
  }

  private renderFrame() {
    const shakeX = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag : 0;
    const shakeY = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 0.8 : 0;

    const rs: RenderState = {
      camX: this.camX,
      camY: this.camY,
      camZoom: this.camZoom,
      shakeX,
      shakeY,
      time: this.simTime,
      weather: this.settings.weather,
      homeTeam: this.homeTeam,
      awayTeam: this.awayTeam,
      homeAttacksRight: this.isHomeAttackingRight(),
      players: this.players,
      ball: this.ball,
      particles: this.particles,
      netBillowLeft: this.netBillowLeft,
      netBillowRight: this.netBillowRight,
      crowdExcitement: this.crowdExcitement,
      setPiece: this.setPiece,
      setPieceTeam: this.setPieceTeam,
      setPieceAimX: this.setPieceAimX,
      setPieceAimY: this.setPieceAimY,
      ballOwnerId: this.ballOwnerId,
      isReplaying: this.isReplaying,
      isTwoPlayer: this.settings.mode === 'FRIENDLY_2P',
      isDemo: this.screen === 'TITLE',
      penalty: this.penalty,
    };

    this.renderer.render(this.ctx, this.cssW, this.cssH, rs);
  }

  private getDisplayMinute(): number {
    const halfLimit = this.half >= 3 ? Math.round(this.settings.halfSeconds * 0.45) : this.settings.halfSeconds;
    const ratio = Math.min(1, this.matchClockSec / Math.max(1, halfLimit));
    if (this.half === 1) return Math.floor(ratio * 45);
    if (this.half === 2) return 45 + Math.floor(ratio * 45);
    if (this.half === 3) return 90 + Math.floor(ratio * 15);
    return 105 + Math.floor(ratio * 15);
  }

  private emitHud() {
    const p1 = this.players.find((p) => p.id === this.activeIds[0]);
    const p2 = this.players.find((p) => p.id === this.activeIds[1]);
    const [p1Brand, p2Brand] = this.input.getBrands();
    const halfLimit = this.half >= 3 ? Math.round(this.settings.halfSeconds * 0.45) : this.settings.halfSeconds;
    const secInMin = Math.floor(((this.matchClockSec / halfLimit) * (this.half >= 3 ? 15 : 45) * 60) % 60);

    this.onHudUpdate({
      screen: this.screen,
      subPhase: this.subPhase,
      setPiece: this.setPiece,
      setPieceTeam: this.setPieceTeam,
      homeTeam: this.homeTeam,
      awayTeam: this.awayTeam,
      score: [...this.score] as [number, number],
      displayMinute: this.getDisplayMinute(),
      displaySecond: secInMin,
      half: this.half,
      stoppageLabel: this.half === 1 ? '1H' : this.half === 2 ? '2H' : this.half === 3 ? 'ET1' : 'ET2',
      activePlayerName: [p1?.name ?? '', p2?.name ?? ''],
      activePlayerNum: [p1?.num ?? 0, p2?.num ?? 0],
      activePlayerStamina: [p1?.stamina ?? 1, p2?.stamina ?? 1],
      activeCharge: [p1?.charge ?? 0, p2?.charge ?? 0],
      activeChargeType: [p1?.chargeType ?? 'NONE', p2?.chargeType ?? 'NONE'],
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      bannerColor: this.bannerColor,
      bannerKey: this.bannerKey,
      cardFlash: this.cardFlash,
      stats: { ...this.stats },
      goals: [...this.goals],
      pads: this.pads,
      p1Brand,
      p2Brand,
      isTwoPlayer: this.settings.mode === 'FRIENDLY_2P',
      isDemo: this.screen === 'TITLE',
      isReplaying: this.isReplaying,
      replayAvailable: this.replayActiveFrames.length > 24,
      penalty: this.penalty ? { ...this.penalty, history: [[...this.penalty.history[0]], [...this.penalty.history[1]]] } : null,
      homeAttacksRight: this.isHomeAttackingRight(),
      mode: this.settings.mode,
      weather: this.settings.weather,
      difficulty: this.settings.difficulty,
      halfSeconds: this.settings.halfSeconds,
      fouls: this.settings.fouls,
      crtScanlines: this.settings.crtScanlines,
      muted: this.settings.muted,
      ctrlLayout: this.settings.ctrlLayout,
      lastTouchHint: '',
      goalWaitSkip: this.subPhase === 'GOAL_CELEBRATION' || this.subPhase === 'REPLAY',
    });
  }
}
