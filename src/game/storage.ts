import { CupMatch, CupState, GameRecords, MatchSettings } from './types';
import { TEAMS } from './teams';

const SETTINGS_KEY = 'striker94_settings_v1';
const CUP_KEY = 'striker94_cup_v1';
const RECORDS_KEY = 'striker94_records_v1';

export const DEFAULT_SETTINGS: MatchSettings = {
  mode: 'FRIENDLY_1P',
  homeTeamId: 'bra',
  awayTeamId: 'ita',
  homeFormation: '2-2-2',
  awayFormation: '2-2-2',
  difficulty: 'PRO',
  weather: 'SUNNY',
  halfSeconds: 120,
  fouls: 'ARCADE',
  crtScanlines: false,
  muted: false,
  autoSwitch: true,
  extraTimeEnabled: false,
  ctrlLayout: 'FC_CLASSIC',
};

export const DEFAULT_RECORDS: GameRecords = {
  matchesPlayed: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  goalsScored: 0,
  goalsConceded: 0,
  cupsWon: 0,
  bestMargin: 0,
  highScoreTitle: '0-0',
};

export function loadSettings(): MatchSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: MatchSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {}
}

export function loadRecords(): GameRecords {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return { ...DEFAULT_RECORDS };
    return { ...DEFAULT_RECORDS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_RECORDS };
  }
}

export function saveRecords(r: GameRecords) {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(r));
  } catch {}
}

export function loadCup(): CupState | null {
  try {
    const raw = localStorage.getItem(CUP_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveCup(c: CupState | null) {
  try {
    if (!c) localStorage.removeItem(CUP_KEY);
    else localStorage.setItem(CUP_KEY, JSON.stringify(c));
  } catch {}
}

export function createNewCup(userTeamId: string): CupState {
  const pool = TEAMS.filter((t) => t.id !== userTeamId).map((t) => t.id);
  // Shuffle deterministically-ish with Math.random
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const entrants = [userTeamId, ...pool.slice(0, 7)];

  const matches: CupMatch[] = [
    { id: 'qf1', round: 'QF', teamA: entrants[0], teamB: entrants[1], scoreA: null, scoreB: null, winnerId: null },
    { id: 'qf2', round: 'QF', teamA: entrants[2], teamB: entrants[3], scoreA: null, scoreB: null, winnerId: null },
    { id: 'qf3', round: 'QF', teamA: entrants[4], teamB: entrants[5], scoreA: null, scoreB: null, winnerId: null },
    { id: 'qf4', round: 'QF', teamA: entrants[6], teamB: entrants[7], scoreA: null, scoreB: null, winnerId: null },
    { id: 'sf1', round: 'SF', teamA: null, teamB: null, scoreA: null, scoreB: null, winnerId: null },
    { id: 'sf2', round: 'SF', teamA: null, teamB: null, scoreA: null, scoreB: null, winnerId: null },
    { id: 'final', round: 'FINAL', teamA: null, teamB: null, scoreA: null, scoreB: null, winnerId: null },
  ];

  const cup: CupState = {
    userTeamId,
    matches,
    championId: null,
    eliminated: false,
    stage: 'QF',
  };
  saveCup(cup);
  return cup;
}

export function findNextUserCupMatch(cup: CupState): CupMatch | null {
  if (cup.eliminated || cup.championId) return null;
  return (
    cup.matches.find(
      (m) =>
        m.winnerId === null &&
        (m.teamA === cup.userTeamId || m.teamB === cup.userTeamId)
    ) || null
  );
}

function simulateAiMatch(match: CupMatch) {
  if (!match.teamA || !match.teamB || match.winnerId) return;
  const sA = Math.floor(Math.random() * 4);
  const sB = Math.floor(Math.random() * 4);
  match.scoreA = sA;
  match.scoreB = sB;
  if (sA === sB) {
    const pA = 3 + Math.floor(Math.random() * 3);
    const pB = pA + (Math.random() < 0.5 ? 1 : -1);
    match.penA = Math.max(0, pA);
    match.penB = Math.max(0, pB);
    match.winnerId = match.penA > match.penB ? match.teamA : match.teamB;
  } else {
    match.winnerId = sA > sB ? match.teamA : match.teamB;
  }
}

export function advanceCupWithResult(
  cup: CupState,
  matchId: string,
  scoreUser: number,
  scoreOpp: number,
  penUser?: number,
  penOpp?: number
): CupState {
  const next: CupState = JSON.parse(JSON.stringify(cup));
  const m = next.matches.find((x) => x.id === matchId);
  if (!m) return next;

  const userIsA = m.teamA === next.userTeamId;
  m.scoreA = userIsA ? scoreUser : scoreOpp;
  m.scoreB = userIsA ? scoreOpp : scoreUser;
  if (penUser !== undefined && penOpp !== undefined) {
    m.penA = userIsA ? penUser : penOpp;
    m.penB = userIsA ? penOpp : penUser;
    m.winnerId = penUser > penOpp ? next.userTeamId : userIsA ? m.teamB : m.teamA;
  } else {
    m.winnerId = scoreUser >= scoreOpp ? next.userTeamId : userIsA ? m.teamB : m.teamA;
  }

  // Simulate sibling matches of same round
  for (const other of next.matches) {
    if (other.round === m.round && other.id !== m.id && !other.winnerId && other.teamA && other.teamB) {
      simulateAiMatch(other);
    }
  }

  // Wire bracket winners
  const byId = (id: string) => next.matches.find((x) => x.id === id)!;
  if (m.round === 'QF') {
    byId('sf1').teamA = byId('qf1').winnerId;
    byId('sf1').teamB = byId('qf2').winnerId;
    byId('sf2').teamA = byId('qf3').winnerId;
    byId('sf2').teamB = byId('qf4').winnerId;
    next.stage = 'SF';
  } else if (m.round === 'SF') {
    byId('final').teamA = byId('sf1').winnerId;
    byId('final').teamB = byId('sf2').winnerId;
    next.stage = 'FINAL';
  } else if (m.round === 'FINAL') {
    next.championId = byId('final').winnerId;
    next.stage = 'COMPLETE';
  }

  if (m.winnerId !== next.userTeamId) {
    next.eliminated = true;
    next.stage = 'COMPLETE';
  }

  saveCup(next);
  return next;
}
