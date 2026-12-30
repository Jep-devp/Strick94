import { FastForward, Monitor, Pause, Volume2, VolumeX } from 'lucide-react';
import { getControlLabels } from '../game/input';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onPause: () => void;
  onToggleMute: () => void;
  onToggleCrt: () => void;
  onSkipReplay: () => void;
}

export function GameHud({ hud, onPause, onToggleMute, onToggleCrt, onSkipReplay }: GameHudProps) {
  const minStr = String(hud.displayMinute).padStart(2, '0');
  const secStr = String(hud.displaySecond).padStart(2, '0');
  const p1Ctrl = getControlLabels(hud.p1Brand, hud.ctrlLayout);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top Broadcast Perimeter Row */}
      <div className="flex items-start justify-between gap-3">
        {/* Authentic 90s TV Broadcast Scoreboard Bug */}
        <div className="flex items-stretch bg-[#07150d]/92 border border-white/30 shadow-[0_4px_14px_rgba(0,0,0,0.45)] overflow-hidden rounded-[3px]">
          {/* Home Team */}
          <div className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5">
            <span
              className="w-2.5 h-5 rounded-[1px] border border-black/40 shrink-0"
              style={{ backgroundColor: hud.homeTeam.kit.primary }}
            />
            <span className="font-display font-extrabold text-lg sm:text-xl tracking-wide text-white leading-none">
              {hud.homeTeam.shortName}
            </span>
          </div>

          {/* Score Center */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-950 font-mono-score font-bold text-lg sm:text-xl text-amber-300 leading-none">
            <span>{hud.score[0]}</span>
            <span className="text-slate-500 text-sm">-</span>
            <span>{hud.score[1]}</span>
          </div>

          {/* Away Team */}
          <div className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5">
            <span className="font-display font-extrabold text-lg sm:text-xl tracking-wide text-white leading-none">
              {hud.awayTeam.shortName}
            </span>
            <span
              className="w-2.5 h-5 rounded-[1px] border border-black/40 shrink-0"
              style={{ backgroundColor: hud.awayTeam.kit.primary }}
            />
          </div>

          {/* Match Clock */}
          {!hud.penalty?.active && (
            <div className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-emerald-950 border-l border-white/20 text-emerald-100 leading-none">
              <span className="font-mono-score font-semibold text-sm sm:text-base">
                {minStr}:{secStr}
              </span>
              <span className="text-[11px] font-bold text-amber-300">{hud.stoppageLabel}</span>
            </div>
          )}
        </div>

        {/* Replay Badge / Right Utility Controls */}
        <div className="flex items-center gap-2 pointer-events-auto">
          {hud.isReplaying && (
            <button
              type="button"
              onClick={onSkipReplay}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 text-slate-950 text-xs font-extrabold tracking-wider rounded-[3px] border border-amber-100 cursor-pointer"
            >
              <span className="animate-replay-blink">●</span>
              REPLAY
              <FastForward className="w-3.5 h-3.5" />
            </button>
          )}
          {hud.goalWaitSkip && !hud.isReplaying && (
            <button
              type="button"
              onClick={onSkipReplay}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-[#07150d]/88 text-amber-300 text-xs font-bold border border-amber-300/40 rounded-[3px] hover:bg-amber-400 hover:text-slate-950 transition-colors cursor-pointer"
            >
              Skip
              <FastForward className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleCrt}
            title="CRT Scanlines"
            className={`p-1.5 rounded-[3px] border transition-colors cursor-pointer ${
              hud.crtScanlines
                ? 'bg-amber-400 text-slate-950 border-amber-200'
                : 'bg-[#07150d]/82 text-slate-200 border-white/25 hover:border-white/50'
            }`}
          >
            <Monitor className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            title={hud.muted ? 'Unmute' : 'Mute'}
            className="p-1.5 rounded-[3px] border border-white/25 bg-[#07150d]/82 text-slate-100 hover:border-white/50 transition-colors cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-4 h-4 text-red-300" /> : <Volume2 className="w-4 h-4 text-emerald-300" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            title="Pause"
            className="p-1.5 rounded-[3px] border border-white/25 bg-[#07150d]/82 text-slate-100 hover:border-amber-300 hover:text-amber-300 transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Penalty Shootout Overlay Tracker */}
      {hud.penalty?.active && (
        <div className="self-center -mt-auto mb-auto pt-2 flex flex-col items-center gap-2">
          <div className="bg-[#07150d]/92 border border-amber-300/60 px-4 py-2 rounded-[3px] flex flex-col items-center gap-1.5 shadow-lg">
            <div className="text-xs font-bold tracking-widest text-amber-300">
              {hud.penalty.isSuddenDeath ? 'SUDDEN DEATH' : `PENALTIES · ROUND ${hud.penalty.round}/5`}
            </div>
            <div className="flex items-center gap-5">
              {([0, 1] as const).map((side) => {
                const t = side === 0 ? hud.homeTeam : hud.awayTeam;
                const hist = hud.penalty!.history[side];
                return (
                  <div key={side} className="flex items-center gap-2">
                    <span className="font-display font-bold text-base text-white">{t.shortName}</span>
                    <div className="flex items-center gap-1">
                      {[0, 1, 2, 3, 4].map((idx) => {
                        const res = hist[idx];
                        return (
                          <span
                            key={idx}
                            className={`w-3.5 h-3.5 rounded-full border ${
                              res === 'GOAL'
                                ? 'bg-emerald-400 border-emerald-200'
                                : res === 'SAVE' || res === 'MISS'
                                ? 'bg-red-500 border-red-200'
                                : 'bg-slate-800 border-white/30'
                            }`}
                          />
                        );
                      })}
                    </div>
                    <span className="font-mono-score font-bold text-lg text-amber-300">
                      {hud.penalty!.scores[side]}
                    </span>
                  </div>
                );
              })}
            </div>
            {hud.penalty.phase === 'AIM' && (
              <div className="text-[11px] font-semibold text-emerald-100/90">
                {hud.penalty.kickerTeam === 0 || hud.isTwoPlayer
                  ? `Aim with Stick/Arrows · Hold & Release ${p1Ctrl.shoot} to Shoot`
                  : 'Press Left/Right to Dive Keeper!'}
              </div>
            )}
            {hud.penalty.phase === 'AIM' && hud.penalty.charging && (
              <div className="w-40 h-2 bg-slate-900 border border-white/25 overflow-hidden rounded-[1px]">
                <div
                  className="h-full transition-none"
                  style={{
                    width: `${Math.min(100, hud.penalty.power * 100)}%`,
                    backgroundColor: hud.penalty.power > 0.88 ? '#ef4444' : hud.penalty.power > 0.55 ? '#f59e0b' : '#fde047',
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Center Slam Event Banner (GOAL!! / KICK OFF / CORNER / FOUL) */}
      {hud.bannerText && (hud.subPhase === 'GOAL_CELEBRATION' || hud.subPhase === 'SET_PIECE' || hud.cardFlash) && (
        <div
          key={hud.bannerKey}
          className="fixed left-1/2 top-[34%] animate-goal-slam pointer-events-none flex flex-col items-center text-center"
        >
          <div
            className="font-display italic font-extrabold text-6xl sm:text-8xl tracking-wide leading-none drop-shadow-[0_8px_14px_rgba(0,0,0,0.85)]"
            style={{
              color: hud.bannerColor,
              WebkitTextStroke: '3px #0b130e',
            }}
          >
            {hud.bannerText}
          </div>
          {hud.bannerSubtext && (
            <div className="mt-1 px-3 py-0.5 bg-[#07150d]/92 border border-white/30 text-xs sm:text-sm font-bold tracking-[0.18em] text-white">
              {hud.bannerSubtext}
            </div>
          )}
        </div>
      )}

      {/* Yellow Card Flash Notification */}
      {hud.cardFlash && (
        <div className="fixed left-4 top-16 animate-banner-pop flex items-center gap-2 bg-[#07150d]/95 border border-amber-300/60 px-3 py-1.5 rounded-[3px]">
          <span className="w-3.5 h-5 bg-amber-400 border border-black/40 inline-block" />
          <span className="text-xs font-bold text-white">{hud.cardFlash.playerName}</span>
        </div>
      )}

      {/* Bottom Active Player Name & Stamina Plates */}
      {!hud.penalty?.active && (
        <div className="flex items-end justify-between gap-2">
          {/* P1 Active Player */}
          <div className="bg-[#07150d]/85 border border-white/25 px-2.5 py-1.5 rounded-[3px] min-w-[138px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-amber-300 font-mono-score">
                {hud.activePlayerNum[0]}.
              </span>
              <span className="font-display font-bold text-base text-white tracking-wide leading-none truncate max-w-[100px]">
                {hud.activePlayerName[0]}
              </span>
              {hud.isTwoPlayer && (
                <span className="text-[10px] font-bold text-amber-300 ml-1">P1</span>
              )}
            </div>
            <div className="mt-1 h-1.5 w-full bg-slate-900 overflow-hidden rounded-[1px]">
              <div
                className="h-full transition-[width] duration-75"
                style={{
                  width: `${Math.round(hud.activePlayerStamina[0] * 100)}%`,
                  backgroundColor: hud.activePlayerStamina[0] > 0.35 ? '#22c55e' : '#ef4444',
                }}
              />
            </div>
          </div>

          {/* P2 Active Player (only in 2P Local mode) */}
          {hud.isTwoPlayer && (
            <div className="bg-[#07150d]/85 border border-sky-300/35 px-2.5 py-1.5 rounded-[3px] min-w-[138px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-sky-300 mr-1">P2</span>
                <span className="font-display font-bold text-base text-white tracking-wide leading-none truncate max-w-[100px]">
                  {hud.activePlayerName[1]}
                </span>
                <span className="text-xs font-bold text-sky-300 font-mono-score">
                  .{hud.activePlayerNum[1]}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full bg-slate-900 overflow-hidden rounded-[1px]">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${Math.round(hud.activePlayerStamina[1] * 100)}%`,
                    backgroundColor: hud.activePlayerStamina[1] > 0.35 ? '#38bdf8' : '#ef4444',
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
