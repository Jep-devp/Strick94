export type GameScreen =
  | 'TITLE'
  | 'CUP_BRACKET'
  | 'PLAYING'
  | 'PAUSED'
  | 'HALF_TIME'
  | 'FULL_TIME'
  | 'PENALTY_END';

export type PlayMode = 'FRIENDLY_1P' | 'FRIENDLY_2P' | 'CUP' | 'PENALTIES' | 'DEMO';

export type Difficulty = 'ROOKIE' | 'PRO' | 'LEGEND';

export type Weather = 'SUNNY' | 'NIGHT' | 'RAIN';

export type FormationId = '2-2-2' | '3-1-2' | '2-3-1';

export type FoulsMode = 'ARCADE' | 'CLASSIC';

export type ControllerBrand = 'KEYBOARD' | 'XBOX' | 'PLAYSTATION' | 'SWITCH' | 'GENERIC';

export type ControllerLayout = 'FC_CLASSIC' | 'FC_ALTERNATE';

export type TeamSide = 0 | 1; // 0 = Home (attacks right in 1st half), 1 = Away (attacks left in 1st half)

export type PlayerRole = 'GK' | 'DEF_L' | 'DEF_R' | 'MID_L' | 'MID_R' | 'FWD_L' | 'FWD_R';

export type SetPieceType =
  | 'NONE'
  | 'KICKOFF'
  | 'THROW_IN'
  | 'CORNER'
  | 'GOAL_KICK'
  | 'FREE_KICK'
  | 'PENALTY';

export type MatchSubPhase =
  | 'LIVE'
  | 'SET_PIECE'
  | 'GOAL_CELEBRATION'
  | 'REPLAY'
  | 'WHISTLE_PAUSE';

export interface KitStyle {
  pattern: 'SOLID' | 'STRIPES' | 'HOOPS' | 'SASH' | 'CHEST_STRIPE' | 'HALVES';
  primary: string;
  secondary: string;
  shorts: string;
  socks: string;
  collar: string;
  numberColor: string;
  gkPrimary: string;
  gkShorts: string;
}

export interface TeamRatings {
  speed: number;    // 70..99
  shoot: number;    // 70..99
  pass: number;     // 70..99
  defense: number;  // 70..99
}

export interface TeamData {
  id: string;
  name: string;
  shortName: string;
  flagColors: [string, string, string];
  kit: KitStyle;
  ratings: TeamRatings;
  players: {
    name: string;
    num: number;
    skin: string;
    hair: string;
    role: PlayerRole;
  }[];
}

export interface MatchSettings {
  mode: PlayMode;
  homeTeamId: string;
  awayTeamId: string;
  homeFormation: FormationId;
  awayFormation: FormationId;
  difficulty: Difficulty;
  weather: Weather;
  halfSeconds: number; // Real seconds per half (e.g. 90, 150, 240)
  fouls: FoulsMode;
  crtScanlines: boolean;
  muted: boolean;
  autoSwitch: boolean;
  extraTimeEnabled: boolean;
  ctrlLayout: ControllerLayout;
}

export interface MatchStats {
  possession: [number, number]; // Accumulated seconds
  shots: [number, number];
  shotsOnTarget: [number, number];
  saves: [number, number];
  tackles: [number, number];
  corners: [number, number];
  fouls: [number, number];
  yellowCards: [number, number];
}

export interface GoalEvent {
  team: TeamSide;
  scorerName: string;
  scorerNum: number;
  minute: number;
  isOwnGoal?: boolean;
  isPenalty?: boolean;
}

export interface PlayerInput {
  moveX: number; // -1..1
  moveY: number; // -1..1
  sprint: boolean;       // RT / R2
  curveMod: boolean;     // RB / R1 (Finesse / Teammate Contain)
  jockey: boolean;       // LT / L2 (Jockey / Skill Control)
  switchPressed: boolean;// LB / L1 (Switch Player / Chip Shot modifier)
  switchHeld: boolean;   // LB / L1 held
  passHeld: boolean;     // A / Cross (Short Pass / Contain)
  passPressed: boolean;
  passReleased: boolean;
  shootHeld: boolean;    // B / Circle (Classic) or X / Square (Alt): Shoot / Stand Tackle
  shootPressed: boolean;
  shootReleased: boolean;
  lobHeld: boolean;      // X / Square (Classic) or B / Circle (Alt): Cross/Lob / Slide Tackle
  lobPressed: boolean;
  lobReleased: boolean;
  throughHeld: boolean;  // Y / Triangle (Through Ball / GK Rush)
  throughPressed: boolean;
  throughReleased: boolean;
  skillPressed: boolean; // LT/L2 tap or Right-stick flick feint
  pausePressed: boolean; // Start / Options / Menu
  // Menu navigation
  confirmPressed: boolean;
  backPressed: boolean;
  navX: number;
  navY: number;
  bumperL: boolean;
  bumperR: boolean;
}

export interface ConnectedPadInfo {
  index: number;
  name: string;
  brand: ControllerBrand;
  assignedSlot: 0 | 1 | -1;
}

export interface PenaltyState {
  active: boolean;
  kickerTeam: TeamSide;
  round: number; // 1..5+
  turnInRound: number; // 0 or 1
  scores: [number, number];
  history: [Array<'GOAL' | 'MISS' | 'SAVE'>, Array<'GOAL' | 'MISS' | 'SAVE'>];
  phase: 'AIM' | 'SHOT' | 'RESULT';
  timer: number;
  aimX: number; // -1..1 across goal mouth
  aimY: number; // 0..1 height
  power: number; // 0..1
  charging: boolean;
  keeperDive: -1 | 0 | 1;
  resultText: string;
  isSuddenDeath: boolean;
}

export interface CupMatch {
  id: string;
  round: 'QF' | 'SF' | 'FINAL';
  teamA: string | null;
  teamB: string | null;
  scoreA: number | null;
  scoreB: number | null;
  penA?: number | null;
  penB?: number | null;
  winnerId: string | null;
}

export interface CupState {
  userTeamId: string;
  matches: CupMatch[];
  championId: string | null;
  eliminated: boolean;
  stage: 'QF' | 'SF' | 'FINAL' | 'COMPLETE';
}

export interface GameRecords {
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  goalsScored: number;
  goalsConceded: number;
  cupsWon: number;
  bestMargin: number;
  highScoreTitle: string;
}

export interface HudSnapshot {
  screen: GameScreen;
  subPhase: MatchSubPhase;
  setPiece: SetPieceType;
  setPieceTeam: TeamSide;
  homeTeam: TeamData;
  awayTeam: TeamData;
  score: [number, number];
  displayMinute: number;
  displaySecond: number;
  half: 1 | 2 | 3 | 4; // 3/4 = Extra Time halves
  stoppageLabel: string;
  activePlayerName: [string, string];
  activePlayerNum: [number, number];
  activePlayerStamina: [number, number];
  activeCharge: [number, number];
  activeChargeType: ['PASS' | 'SHOOT' | 'LOB' | 'NONE', 'PASS' | 'SHOOT' | 'LOB' | 'NONE'];
  bannerText: string;
  bannerSubtext: string;
  bannerColor: string;
  bannerKey: number;
  cardFlash: { team: TeamSide; playerName: string; color: 'YELLOW' | 'RED' } | null;
  stats: MatchStats;
  goals: GoalEvent[];
  pads: ConnectedPadInfo[];
  p1Brand: ControllerBrand;
  p2Brand: ControllerBrand;
  isTwoPlayer: boolean;
  isDemo: boolean;
  isReplaying: boolean;
  replayAvailable: boolean;
  penalty: PenaltyState | null;
  homeAttacksRight: boolean;
  mode: PlayMode;
  weather: Weather;
  difficulty: Difficulty;
  halfSeconds: number;
  fouls: FoulsMode;
  crtScanlines: boolean;
  muted: boolean;
  ctrlLayout: ControllerLayout;
  lastTouchHint: string;
  goalWaitSkip: boolean;
}

// World Pitch Constants (logical centimeters-ish arcade scale)
export const PITCH_W = 1480;
export const PITCH_H = 880;
export const HALF_W = PITCH_W / 2;
export const HALF_H = PITCH_H / 2;

export const GOAL_W = 204; // along Y axis
export const GOAL_DEPTH = 64; // net depth behind goal line
export const GOAL_H = 74; // crossbar height (Z axis)
export const GOAL_POST_R = 4.5;

export const PEN_BOX_W = 225;
export const PEN_BOX_H = 440;
export const SIX_BOX_W = 84;
export const SIX_BOX_H = 236;
export const PEN_SPOT_X = 160;
export const CENTER_CIRCLE_R = 112;

export const BALL_R = 7.5;
export const PLAYER_R = 15.5;
export const GRAVITY = 560;

export const FORMATIONS: Record<FormationId, Record<PlayerRole, { x: number; y: number }>> = {
  '2-2-2': {
    GK: { x: 0.05, y: 0.5 },
    DEF_L: { x: 0.24, y: 0.28 },
    DEF_R: { x: 0.24, y: 0.72 },
    MID_L: { x: 0.52, y: 0.24 },
    MID_R: { x: 0.52, y: 0.76 },
    FWD_L: { x: 0.77, y: 0.36 },
    FWD_R: { x: 0.77, y: 0.64 },
  },
  '3-1-2': {
    GK: { x: 0.05, y: 0.5 },
    DEF_L: { x: 0.23, y: 0.22 },
    DEF_R: { x: 0.23, y: 0.78 },
    MID_L: { x: 0.29, y: 0.5 },
    MID_R: { x: 0.54, y: 0.5 },
    FWD_L: { x: 0.77, y: 0.34 },
    FWD_R: { x: 0.77, y: 0.66 },
  },
  '2-3-1': {
    GK: { x: 0.05, y: 0.5 },
    DEF_L: { x: 0.24, y: 0.3 },
    DEF_R: { x: 0.24, y: 0.7 },
    MID_L: { x: 0.5, y: 0.2 },
    MID_R: { x: 0.5, y: 0.8 },
    FWD_L: { x: 0.54, y: 0.5 },
    FWD_R: { x: 0.81, y: 0.5 },
  },
};
