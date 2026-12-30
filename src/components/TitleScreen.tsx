import { ChevronLeft, ChevronRight, Gamepad2, Monitor, Trophy, Volume2, VolumeX } from 'lucide-react';
import { getControlLabels } from '../game/input';
import { TEAMS } from '../game/teams';
import {
  ConnectedPadInfo,
  CupState,
  Difficulty,
  GameRecords,
  MatchSettings,
  PlayMode,
  Weather,
} from '../game/types';
import { RetroJersey } from './RetroJersey';

export const TITLE_ROW_COUNT = 8;

interface TitleScreenProps {
  settings: MatchSettings;
  pads: ConnectedPadInfo[];
  records: GameRecords;
  savedCup: CupState | null;
  focusRow: number;
  onFocusRow: (row: number) => void;
  onChangeSettings: (partial: Partial<MatchSettings>) => void;
  onKickOff: () => void;
  onOpenCup: () => void;
}

export function TitleScreen({
  settings,
  pads,
  records,
  savedCup,
  focusRow,
  onFocusRow,
  onChangeSettings,
  onKickOff,
  onOpenCup,
}: TitleScreenProps) {
  const homeIdx = Math.max(0, TEAMS.findIndex((t) => t.id === settings.homeTeamId));
  const awayIdx = Math.max(0, TEAMS.findIndex((t) => t.id === settings.awayTeamId));
  const homeTeam = TEAMS[homeIdx];
  const awayTeam = TEAMS[awayIdx];

  const cycleTeam = (side: 'home' | 'away', dir: 1 | -1) => {
    const cur = side === 'home' ? homeIdx : awayIdx;
    const other = side === 'home' ? awayIdx : homeIdx;
    let next = (cur + dir + TEAMS.length) % TEAMS.length;
    if (next === other) next = (next + dir + TEAMS.length) % TEAMS.length;
    onChangeSettings(side === 'home' ? { homeTeamId: TEAMS[next].id } : { awayTeamId: TEAMS[next].id });
  };

  const p1Brand = pads[0]?.brand ?? 'KEYBOARD';
  const ctrl = getControlLabels(p1Brand, settings.ctrlLayout);
  const modes: { id: PlayMode; label: string }[] = [
    { id: 'FRIENDLY_1P', label: '1P Match' },
    { id: 'FRIENDLY_2P', label: '2P Local' },
    { id: 'CUP', label: "Cup '94" },
    { id: 'PENALTIES', label: 'Penalties' },
  ];

  const handlePrimaryClick = () => {
    if (settings.mode === 'CUP') onOpenCup();
    else onKickOff();
  };

  const ringClass = (row: number) =>
    focusRow === row
      ? 'ring-2 ring-amber-300 shadow-[0_0_14px_rgba(250,204,21,0.35)]'
      : 'ring-0';

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 pointer-events-auto">
      <div className="absolute inset-0 bg-gradient-to-b from-[#07150d]/84 via-[#07150d]/42 to-[#07150d]/90 pointer-events-none" />

      {/* Top quiet utility strip */}
      <div className="relative z-10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-emerald-100/90 tracking-wide">
          <Gamepad2 className="w-4 h-4 text-amber-300 shrink-0" />
          <span className="whitespace-nowrap">
            {pads.length > 0
              ? `${ctrl.label} Connected · ${settings.ctrlLayout === 'FC_CLASSIC' ? 'FC Classic' : 'FC Alternate'}`
              : 'Keyboard Ready · Plug in Any Controller'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {records.matchesPlayed > 0 && (
            <span className="hidden md:inline text-xs text-slate-200/80 font-mono-score whitespace-nowrap">
              W {records.wins} · D {records.draws} · L {records.losses} · {records.cupsWon} {records.cupsWon === 1 ? 'Cup' : 'Cups'}
            </span>
          )}
          <button
            type="button"
            onClick={() => onChangeSettings({ crtScanlines: !settings.crtScanlines })}
            title="Toggle CRT Scanlines"
            className={`px-2.5 py-1.5 text-xs font-semibold rounded border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              settings.crtScanlines
                ? 'bg-amber-400 text-slate-950 border-amber-300'
                : 'bg-slate-950/65 text-slate-200 border-white/20 hover:border-white/45'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            CRT
          </button>
          <button
            type="button"
            onClick={() => onChangeSettings({ muted: !settings.muted })}
            title={settings.muted ? 'Unmute Sound' : 'Mute Sound'}
            className="p-1.5 rounded border border-white/20 bg-slate-950/65 text-slate-100 hover:border-white/45 transition-colors cursor-pointer"
          >
            {settings.muted ? <VolumeX className="w-4 h-4 text-red-300" /> : <Volume2 className="w-4 h-4 text-emerald-300" />}
          </button>
        </div>
      </div>

      {/* Center Hero Crest Lockup + Match Setup */}
      <div className="relative z-10 flex flex-col items-center gap-3.5 max-w-4xl w-full mx-auto">
        {/* Bespoke inline SVG Title Lockup */}
        <div className="flex flex-col items-center">
          <svg
            viewBox="0 0 540 122"
            className="w-[290px] sm:w-[400px] md:w-[450px] h-auto drop-shadow-[0_10px_22px_rgba(0,0,0,0.65)]"
            aria-label="STRIKER '94"
          >
            <defs>
              <linearGradient id="s94Gold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fff3b0" />
                <stop offset="48%" stopColor="#facc15" />
                <stop offset="100%" stopColor="#d97706" />
              </linearGradient>
              <linearGradient id="s94White" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="100%" stopColor="#cbd5e1" />
              </linearGradient>
            </defs>
            <polygon points="34,16 518,16 498,106 14,106" fill="#0b1f14" stroke="#facc15" strokeWidth="4" />
            <polygon points="44,24 505,24 499,34 42,34" fill="#16a34a" opacity="0.85" />
            <polygon points="28,92 494,92 491,100 26,100" fill="#dc2626" opacity="0.9" />
            <g transform="translate(88, 62)">
              <circle r="24" fill="#f8fafc" stroke="#0f172a" strokeWidth="3.5" />
              <polygon points="0,-10 9,-3 6,8 -6,8 -9,-3" fill="#0f172a" />
              <line x1="0" y1="-10" x2="0" y2="-23" stroke="#0f172a" strokeWidth="2.5" />
              <line x1="9" y1="-3" x2="21" y2="-7" stroke="#0f172a" strokeWidth="2.5" />
              <line x1="6" y1="8" x2="15" y2="19" stroke="#0f172a" strokeWidth="2.5" />
              <line x1="-6" y1="8" x2="-15" y2="19" stroke="#0f172a" strokeWidth="2.5" />
              <line x1="-9" y1="-3" x2="-21" y2="-7" stroke="#0f172a" strokeWidth="2.5" />
            </g>
            <text
              x="130"
              y="79"
              fill="url(#s94White)"
              stroke="#0f172a"
              strokeWidth="8"
              paintOrder="stroke fill"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontStyle="italic"
              fontSize="66"
              letterSpacing="2"
            >
              STRIKER
            </text>
            <text
              x="388"
              y="79"
              fill="url(#s94Gold)"
              stroke="#0f172a"
              strokeWidth="8"
              paintOrder="stroke fill"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontStyle="italic"
              fontSize="66"
              letterSpacing="1"
            >
              '94
            </text>
          </svg>
        </div>

        {/* Row 0: Mode Segmented Tabs */}
        <div
          onMouseEnter={() => onFocusRow(0)}
          className={`flex items-center gap-1 p-1 bg-[#08160e]/92 border border-white/20 rounded-lg transition-shadow ${ringClass(0)}`}
        >
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeSettings({ mode: m.id })}
              className={`px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm font-bold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                settings.mode === m.id
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-200 hover:text-white hover:bg-white/10'
              }`}
            >
              {m.id === 'CUP' && <Trophy className="w-3.5 h-3.5" />}
              {m.label}
            </button>
          ))}
        </div>

        {/* Matchup & Options Box */}
        <div className="w-full max-w-2xl bg-[#07150d]/90 border border-white/22 rounded-lg p-3 sm:p-4 space-y-2.5">
          {/* Team Pickers: Row 1 (Home) & Row 2 (Away) */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
            <div
              onMouseEnter={() => onFocusRow(1)}
              className={`flex items-center justify-between gap-1 rounded-md px-1 py-1.5 transition-shadow ${ringClass(1)}`}
            >
              <button
                type="button"
                onClick={() => cycleTeam('home', -1)}
                aria-label="Previous home team"
                className="p-1.5 rounded hover:bg-white/12 text-slate-200 hover:text-amber-300 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="flex flex-col items-center min-w-0">
                <RetroJersey team={homeTeam} size={46} />
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="inline-flex h-2.5 w-4 overflow-hidden rounded-[1px] border border-white/20">
                    <span className="flex-1" style={{ backgroundColor: homeTeam.flagColors[0] }} />
                    <span className="flex-1" style={{ backgroundColor: homeTeam.flagColors[1] }} />
                    <span className="flex-1" style={{ backgroundColor: homeTeam.flagColors[2] }} />
                  </span>
                  <span className="font-display font-bold text-lg text-white tracking-wide truncate">
                    {homeTeam.name}
                  </span>
                </div>
                <div className="text-[11px] font-mono-score text-emerald-200/80 whitespace-nowrap">
                  SPD {homeTeam.ratings.speed} · SHO {homeTeam.ratings.shoot}
                </div>
              </div>
              <button
                type="button"
                onClick={() => cycleTeam('home', 1)}
                aria-label="Next home team"
                className="p-1.5 rounded hover:bg-white/12 text-slate-200 hover:text-amber-300 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col items-center px-1">
              <span className="font-display italic font-extrabold text-2xl text-amber-300">
                {settings.mode === 'CUP' ? '8T' : 'VS'}
              </span>
              <span className="text-[10px] font-semibold tracking-wider text-slate-300">
                {settings.mode === 'CUP' ? 'CUP' : '7 v 7'}
              </span>
            </div>

            <div
              onMouseEnter={() => onFocusRow(2)}
              className={`flex items-center justify-between gap-1 rounded-md px-1 py-1.5 transition-shadow ${ringClass(2)}`}
            >
              {settings.mode === 'CUP' ? (
                <div className="flex flex-col items-center justify-center w-full py-2 text-center">
                  <Trophy className="w-8 h-8 text-amber-300 mb-1" />
                  <span className="font-display font-bold text-base text-white">
                    {savedCup && !savedCup.eliminated && !savedCup.championId
                      ? `Stage: ${savedCup.stage}`
                      : '8-Team Knockout'}
                  </span>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => cycleTeam('away', -1)}
                    aria-label="Previous away team"
                    className="p-1.5 rounded hover:bg-white/12 text-slate-200 hover:text-amber-300 cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <div className="flex flex-col items-center min-w-0">
                    <RetroJersey team={awayTeam} size={46} />
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="inline-flex h-2.5 w-4 overflow-hidden rounded-[1px] border border-white/20">
                        <span className="flex-1" style={{ backgroundColor: awayTeam.flagColors[0] }} />
                        <span className="flex-1" style={{ backgroundColor: awayTeam.flagColors[1] }} />
                        <span className="flex-1" style={{ backgroundColor: awayTeam.flagColors[2] }} />
                      </span>
                      <span className="font-display font-bold text-lg text-white tracking-wide truncate">
                        {awayTeam.name}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono-score text-sky-200/80 whitespace-nowrap">
                      SPD {awayTeam.ratings.speed} · SHO {awayTeam.ratings.shoot}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => cycleTeam('away', 1)}
                    aria-label="Next away team"
                    className="p-1.5 rounded hover:bg-white/12 text-slate-200 hover:text-amber-300 cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Row 3..6: Navigable Controls Strip */}
          <div className="pt-2 border-t border-white/15 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {/* Row 3: Controller Layout */}
            <div
              onMouseEnter={() => onFocusRow(3)}
              className={`flex items-center justify-between bg-black/40 border border-white/12 rounded px-2 py-1.5 ${ringClass(3)}`}
            >
              <span className="text-slate-300">Pad:</span>
              <button
                type="button"
                onClick={() =>
                  onChangeSettings({
                    ctrlLayout: settings.ctrlLayout === 'FC_CLASSIC' ? 'FC_ALTERNATE' : 'FC_CLASSIC',
                  })
                }
                className="font-bold text-amber-300 cursor-pointer whitespace-nowrap"
              >
                {settings.ctrlLayout === 'FC_CLASSIC' ? 'FC Classic' : 'FC Alt'}
              </button>
            </div>

            {/* Row 4: Difficulty */}
            <div
              onMouseEnter={() => onFocusRow(4)}
              className={`flex items-center justify-between bg-black/40 border border-white/12 rounded px-2 py-1.5 ${ringClass(4)}`}
            >
              <span className="text-slate-300">CPU:</span>
              <button
                type="button"
                onClick={() => {
                  const order: Difficulty[] = ['ROOKIE', 'PRO', 'LEGEND'];
                  const next = order[(order.indexOf(settings.difficulty) + 1) % order.length];
                  onChangeSettings({ difficulty: next });
                }}
                className="font-bold text-emerald-300 cursor-pointer whitespace-nowrap"
              >
                {settings.difficulty === 'ROOKIE' ? 'Rookie' : settings.difficulty === 'PRO' ? 'Pro' : 'Legend'}
              </button>
            </div>

            {/* Row 5: Weather */}
            <div
              onMouseEnter={() => onFocusRow(5)}
              className={`flex items-center justify-between bg-black/40 border border-white/12 rounded px-2 py-1.5 ${ringClass(5)}`}
            >
              <span className="text-slate-300">Pitch:</span>
              <button
                type="button"
                onClick={() => {
                  const order: Weather[] = ['SUNNY', 'NIGHT', 'RAIN'];
                  const next = order[(order.indexOf(settings.weather) + 1) % order.length];
                  onChangeSettings({ weather: next });
                }}
                className="font-bold text-sky-300 cursor-pointer whitespace-nowrap"
              >
                {settings.weather === 'SUNNY' ? 'Day' : settings.weather === 'NIGHT' ? 'Night' : 'Rain'}
              </button>
            </div>

            {/* Row 6: Half Length */}
            <div
              onMouseEnter={() => onFocusRow(6)}
              className={`flex items-center justify-between bg-black/40 border border-white/12 rounded px-2 py-1.5 ${ringClass(6)}`}
            >
              <span className="text-slate-300">Half:</span>
              <button
                type="button"
                onClick={() => {
                  const order = [90, 120, 180];
                  const next = order[(order.indexOf(settings.halfSeconds) + 1) % order.length];
                  onChangeSettings({ halfSeconds: next });
                }}
                className="font-mono-score font-bold text-white cursor-pointer whitespace-nowrap"
              >
                {settings.halfSeconds === 90 ? '1:30' : settings.halfSeconds === 120 ? '2:00' : '3:00'}
              </button>
            </div>
          </div>
        </div>

        {/* Row 7: Primary CTA */}
        <button
          type="button"
          onMouseEnter={() => onFocusRow(7)}
          onClick={handlePrimaryClick}
          className={`px-10 py-3 bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-display font-extrabold italic text-2xl sm:text-3xl tracking-wider rounded border-2 border-amber-100 shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-all cursor-pointer whitespace-nowrap ${
            focusRow === 7 ? 'ring-4 ring-white/80 scale-[1.03]' : ''
          }`}
        >
          {settings.mode === 'CUP'
            ? savedCup && !savedCup.eliminated && !savedCup.championId
              ? 'CONTINUE CUP'
              : "ENTER CUP '94"
            : settings.mode === 'PENALTIES'
            ? 'START SHOOTOUT'
            : 'KICK OFF'}
        </button>
      </div>

      {/* Bottom single flat FC 26 control-hint line */}
      <div className="relative z-10 text-center text-xs font-medium text-emerald-100/90 tracking-wide">
        <span>
          D-Pad/Stick Menu · {ctrl.pass} Pass/Confirm · {ctrl.shoot} Shoot/Stand · {ctrl.lob} Cross/Slide · {ctrl.through} Through/GK · {ctrl.switchDef} Switch/Chip · {ctrl.sprint} Sprint · {ctrl.finesse} Finesse
        </span>
      </div>
    </div>
  );
}
