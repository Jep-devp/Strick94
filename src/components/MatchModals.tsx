import { Home, Play, RotateCcw, Trophy } from 'lucide-react';
import { getTeamById } from '../game/teams';
import { CupMatch, CupState, HudSnapshot } from '../game/types';
import { RetroJersey } from './RetroJersey';

function StatRow({ label, a, b, pct }: { label: string; a: number; b: number; pct?: boolean }) {
  const total = Math.max(1, a + b);
  const aPct = pct ? Math.round((a / total) * 100) : null;
  const bPct = pct ? 100 - (aPct ?? 50) : null;
  const wA = (a / total) * 100;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs font-mono-score">
        <span className="font-bold text-white w-12 text-left">{pct ? `${aPct}%` : a}</span>
        <span className="text-slate-300 font-ui font-semibold tracking-wider text-[11px]">{label}</span>
        <span className="font-bold text-white w-12 text-right">{pct ? `${bPct}%` : b}</span>
      </div>
      <div className="h-1.5 w-full flex overflow-hidden rounded-[1px] bg-slate-800">
        <div className="h-full bg-amber-400" style={{ width: `${wA}%` }} />
        <div className="h-full bg-sky-400" style={{ width: `${100 - wA}%` }} />
      </div>
    </div>
  );
}

export function HalfTimeModal({
  hud,
  onContinue,
  onMenu,
}: {
  hud: HudSnapshot;
  onContinue: () => void;
  onMenu: () => void;
}) {
  const title =
    hud.half === 1
      ? 'HALF TIME'
      : hud.half === 2
      ? 'EXTRA TIME'
      : 'ET HALF TIME';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/72">
      <div className="w-full max-w-md bg-[#08170e] border-2 border-amber-300/75 rounded-lg p-5 sm:p-6 shadow-2xl">
        <h2 className="text-center font-display italic font-extrabold text-3xl text-amber-300 tracking-wide">
          {title}
        </h2>

        <div className="mt-3 flex items-center justify-center gap-6">
          <div className="flex flex-col items-center">
            <RetroJersey team={hud.homeTeam} size={46} />
            <span className="font-display font-bold text-lg text-white mt-1">{hud.homeTeam.shortName}</span>
          </div>
          <div className="font-mono-score font-extrabold text-4xl text-amber-300">
            {hud.score[0]} - {hud.score[1]}
          </div>
          <div className="flex flex-col items-center">
            <RetroJersey team={hud.awayTeam} size={46} />
            <span className="font-display font-bold text-lg text-white mt-1">{hud.awayTeam.shortName}</span>
          </div>
        </div>

        <div className="mt-5 space-y-2.5 bg-black/35 border border-white/10 rounded p-3.5">
          <StatRow label="POSSESSION" a={hud.stats.possession[0]} b={hud.stats.possession[1]} pct />
          <StatRow label="SHOTS" a={hud.stats.shots[0]} b={hud.stats.shots[1]} />
          <StatRow label="ON TARGET" a={hud.stats.shotsOnTarget[0]} b={hud.stats.shotsOnTarget[1]} />
          <StatRow label="SAVES" a={hud.stats.saves[0]} b={hud.stats.saves[1]} />
          <StatRow label="TACKLES" a={hud.stats.tackles[0]} b={hud.stats.tackles[1]} />
          <StatRow label="CORNERS" a={hud.stats.corners[0]} b={hud.stats.corners[1]} />
        </div>

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            onClick={onContinue}
            className="flex-1 flex items-center justify-center gap-2 py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-display italic font-extrabold text-2xl tracking-wider rounded cursor-pointer ring-2 ring-white/70"
          >
            <Play className="w-5 h-5 fill-slate-950" />
            {hud.half === 1 ? 'START 2ND HALF' : hud.half === 2 ? 'PLAY EXTRA TIME' : 'START ET 2ND HALF'}
          </button>
          <button
            type="button"
            onClick={onMenu}
            className="px-4 py-3 bg-white/10 hover:bg-white/20 text-white text-sm font-semibold rounded cursor-pointer flex items-center gap-1"
          >
            <Home className="w-4 h-4" />
            Menu
          </button>
        </div>
      </div>
    </div>
  );
}

export function FullTimeModal({
  hud,
  isCup,
  focusIndex,
  onRematch,
  onPenalties,
  onContinueCup,
  onMenu,
}: {
  hud: HudSnapshot;
  isCup: boolean;
  focusIndex: number;
  onRematch: () => void;
  onPenalties: () => void;
  onContinueCup: () => void;
  onMenu: () => void;
}) {
  const pen = hud.screen === 'PENALTY_END' ? hud.penalty : null;
  const hFinal = pen ? pen.scores[0] : hud.score[0];
  const aFinal = pen ? pen.scores[1] : hud.score[1];
  const outcome =
    hFinal > aFinal ? 'VICTORY' : hFinal < aFinal ? 'DEFEAT' : 'DRAW';
  const showPenaltiesBtn = !isCup && hud.score[0] === hud.score[1] && !pen;

  const actions = isCup
    ? ['cup', 'menu']
    : showPenaltiesBtn
    ? ['rematch', 'penalties', 'menu']
    : ['rematch', 'menu'];
  const active = actions[focusIndex % actions.length];
  const hi = (id: string) => (active === id ? 'ring-2 ring-white scale-[1.02]' : '');

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/74">
      <div className="w-full max-w-lg bg-[#08170e] border-2 border-amber-300/80 rounded-lg p-5 sm:p-6 shadow-2xl">
        <div className="text-center">
          <p className="text-xs font-bold tracking-[0.22em] text-emerald-200/85">
            {pen ? 'PENALTY SHOOTOUT FINAL' : 'FULL TIME'}
          </p>
          <h2
            className={`font-display italic font-extrabold text-4xl sm:text-5xl tracking-wide leading-tight ${
              outcome === 'VICTORY'
                ? 'text-amber-300'
                : outcome === 'DEFEAT'
                ? 'text-red-400'
                : 'text-sky-300'
            }`}
          >
            {outcome === 'VICTORY'
              ? `${hud.homeTeam.name.toUpperCase()} WIN!`
              : outcome === 'DEFEAT'
              ? `${hud.awayTeam.name.toUpperCase()} WIN`
              : 'FULL TIME DRAW'}
          </h2>
        </div>

        <div className="mt-4 flex items-center justify-center gap-6">
          <div className="flex flex-col items-center">
            <RetroJersey team={hud.homeTeam} size={52} />
            <span className="font-display font-bold text-lg text-white mt-1">{hud.homeTeam.name}</span>
          </div>
          <div className="flex flex-col items-center">
            <div className="font-mono-score font-extrabold text-4xl sm:text-5xl text-amber-300 leading-none">
              {hud.score[0]} - {hud.score[1]}
            </div>
            {pen && (
              <div className="mt-1 text-xs font-mono-score font-bold text-emerald-300">
                PENS {pen.scores[0]} - {pen.scores[1]}
              </div>
            )}
          </div>
          <div className="flex flex-col items-center">
            <RetroJersey team={hud.awayTeam} size={52} />
            <span className="font-display font-bold text-lg text-white mt-1">{hud.awayTeam.name}</span>
          </div>
        </div>

        {hud.goals.length > 0 && (
          <div className="mt-4 px-3 py-2 bg-black/35 border border-white/10 rounded text-xs grid grid-cols-2 gap-x-4 gap-y-1 max-h-24 overflow-y-auto">
            {hud.goals.map((g, i) => (
              <div
                key={i}
                className={`flex items-center gap-1.5 ${g.team === 0 ? 'justify-start text-amber-200' : 'justify-end text-sky-200'}`}
              >
                <span className="font-mono-score opacity-75">{g.minute}'</span>
                <span className="font-semibold truncate">{g.scorerName}{g.isOwnGoal ? ' (OG)' : ''}</span>
              </div>
            ))}
          </div>
        )}

        {hud.mode !== 'PENALTIES' && (
          <div className="mt-3 space-y-2 bg-black/35 border border-white/10 rounded p-3">
            <StatRow label="POSSESSION" a={hud.stats.possession[0]} b={hud.stats.possession[1]} pct />
            <StatRow label="SHOTS" a={hud.stats.shots[0]} b={hud.stats.shots[1]} />
            <StatRow label="ON TARGET" a={hud.stats.shotsOnTarget[0]} b={hud.stats.shotsOnTarget[1]} />
            <StatRow label="SAVES" a={hud.stats.saves[0]} b={hud.stats.saves[1]} />
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2.5">
          {isCup ? (
            <button
              type="button"
              onClick={onContinueCup}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-amber-400 hover:bg-amber-300 text-slate-950 font-display italic font-extrabold text-xl rounded cursor-pointer ${hi('cup')}`}
            >
              <Trophy className="w-5 h-5" />
              VIEW BRACKET
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onRematch}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-amber-400 hover:bg-amber-300 text-slate-950 font-display italic font-extrabold text-xl rounded cursor-pointer ${hi('rematch')}`}
              >
                <RotateCcw className="w-5 h-5" />
                REMATCH
              </button>
              {showPenaltiesBtn && (
                <button
                  type="button"
                  onClick={onPenalties}
                  className={`py-2.5 px-4 bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 border border-sky-300/40 font-bold text-sm rounded cursor-pointer ${hi('penalties')}`}
                >
                  Penalties
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={onMenu}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-4 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm rounded cursor-pointer ${hi('menu')}`}
          >
            <Home className="w-4 h-4" />
            Menu
          </button>
        </div>
      </div>
    </div>
  );
}

function BracketCard({ m, userTeamId }: { m: CupMatch; userTeamId: string }) {
  const tA = m.teamA ? getTeamById(m.teamA) : null;
  const tB = m.teamB ? getTeamById(m.teamB) : null;
  const isUserMatch = m.teamA === userTeamId || m.teamB === userTeamId;

  const renderRow = (team: typeof tA, score: number | null, pen?: number | null, winner?: boolean) => (
    <div
      className={`flex items-center justify-between px-2.5 py-1.5 text-xs ${
        winner ? 'text-amber-300 font-bold' : 'text-slate-200'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {team ? (
          <span
            className="w-2.5 h-3.5 rounded-[1px] shrink-0 border border-black/40"
            style={{ backgroundColor: team.kit.primary }}
          />
        ) : (
          <span className="w-2.5 h-3.5 bg-slate-700 rounded-[1px] shrink-0" />
        )}
        <span className="truncate font-semibold">{team ? team.shortName : 'TBD'}</span>
      </div>
      <span className="font-mono-score">
        {score !== null ? score : '-'}
        {pen !== null && pen !== undefined ? `(${pen})` : ''}
      </span>
    </div>
  );

  return (
    <div
      className={`rounded border ${
        isUserMatch && !m.winnerId
          ? 'border-amber-300 bg-emerald-950/90'
          : 'border-white/15 bg-black/45'
      } divide-y divide-white/10`}
    >
      {renderRow(tA, m.scoreA, m.penA, m.winnerId === m.teamA && m.winnerId !== null)}
      {renderRow(tB, m.scoreB, m.penB, m.winnerId === m.teamB && m.winnerId !== null)}
    </div>
  );
}

export function CupBracketModal({
  cup,
  focusIndex,
  onPlayNext,
  onNewCup,
  onMenu,
}: {
  cup: CupState;
  focusIndex: number;
  onPlayNext: () => void;
  onNewCup: () => void;
  onMenu: () => void;
}) {
  const byRound = (r: 'QF' | 'SF' | 'FINAL') => cup.matches.filter((m) => m.round === r);
  const wonCup = cup.championId === cup.userTeamId;
  const champTeam = cup.championId ? getTeamById(cup.championId) : null;
  const canPlay = !cup.eliminated && !cup.championId;
  const hi = (idx: number) => (focusIndex === idx ? 'ring-2 ring-white scale-[1.03]' : '');

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/78">
      <div className="w-full max-w-3xl bg-[#08170e] border-2 border-amber-300/80 rounded-lg p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/15 pb-3">
          <div className="flex items-center gap-3">
            <Trophy className="w-7 h-7 text-amber-300" />
            <div>
              <h2 className="font-display italic font-extrabold text-3xl text-amber-300 leading-none tracking-wide">
                RETRO CUP '94
              </h2>
              <p className="text-xs text-emerald-200/80 mt-0.5">
                {wonCup
                  ? 'CHAMPIONS OF THE WORLD!'
                  : cup.eliminated
                  ? `Eliminated · Winner: ${champTeam?.name ?? 'TBD'}`
                  : `Stage: ${cup.stage === 'QF' ? 'Quarter-Finals' : cup.stage === 'SF' ? 'Semi-Finals' : 'Grand Final'}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onMenu}
            className="px-3 py-1.5 text-xs font-semibold text-slate-200 border border-white/20 rounded hover:bg-white/10 cursor-pointer"
          >
            Back
          </button>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-4 items-center">
          <div className="space-y-3">
            <div className="text-[11px] font-bold tracking-widest text-slate-300 text-center">QUARTER-FINALS</div>
            {byRound('QF').map((m) => (
              <BracketCard key={m.id} m={m} userTeamId={cup.userTeamId} />
            ))}
          </div>

          <div className="space-y-10">
            <div className="text-[11px] font-bold tracking-widest text-slate-300 text-center">SEMI-FINALS</div>
            {byRound('SF').map((m) => (
              <BracketCard key={m.id} m={m} userTeamId={cup.userTeamId} />
            ))}
          </div>

          <div className="space-y-4">
            <div className="text-[11px] font-bold tracking-widest text-amber-300 text-center">FINAL</div>
            {byRound('FINAL').map((m) => (
              <BracketCard key={m.id} m={m} userTeamId={cup.userTeamId} />
            ))}
            {wonCup && (
              <div className="text-center pt-2">
                <span className="font-display italic font-extrabold text-xl text-amber-300">
                  ★ {champTeam?.name.toUpperCase()} ★
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-3">
          {canPlay ? (
            <button
              type="button"
              onClick={onPlayNext}
              className={`px-8 py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-display italic font-extrabold text-2xl rounded cursor-pointer flex items-center gap-2 ${hi(0)}`}
            >
              <Play className="w-5 h-5 fill-slate-950" />
              PLAY NEXT MATCH
            </button>
          ) : (
            <button
              type="button"
              onClick={onNewCup}
              className={`px-8 py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-display italic font-extrabold text-2xl rounded cursor-pointer ${hi(0)}`}
            >
              NEW TOURNAMENT
            </button>
          )}
          <button
            type="button"
            onClick={onNewCup}
            className={`px-4 py-3 bg-white/10 hover:bg-white/20 text-white text-sm font-semibold rounded cursor-pointer ${hi(1)}`}
          >
            Reset Cup
          </button>
        </div>
      </div>
    </div>
  );
}
