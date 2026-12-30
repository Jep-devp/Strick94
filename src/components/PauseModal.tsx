import { Gamepad2, Home, Monitor, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { getControlLabels } from '../game/input';
import { HudSnapshot, MatchSettings } from '../game/types';

export interface PauseActionItem {
  id: string;
  label: string;
}

export function getPauseMenuItems(hud: HudSnapshot): PauseActionItem[] {
  const items: PauseActionItem[] = [{ id: 'resume', label: 'RESUME' }];
  if (hud.replayAvailable) items.push({ id: 'replay', label: 'LAST REPLAY' });
  items.push({ id: 'restart', label: 'RESTART' });
  items.push({ id: 'layout', label: 'CONTROLS' });
  items.push({ id: 'sound', label: 'SOUND' });
  items.push({ id: 'crt', label: 'CRT' });
  items.push({ id: 'fouls', label: 'FOULS' });
  items.push({ id: 'menu', label: 'MAIN MENU' });
  return items;
}

interface PauseModalProps {
  hud: HudSnapshot;
  settings: MatchSettings;
  focusIndex: number;
  onFocusIndex: (idx: number) => void;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
  onReplay: () => void;
  onChangeSettings: (partial: Partial<MatchSettings>) => void;
}

export function PauseModal({
  hud,
  settings,
  focusIndex,
  onFocusIndex,
  onResume,
  onRestart,
  onQuit,
  onReplay,
  onChangeSettings,
}: PauseModalProps) {
  const ctrl = getControlLabels(hud.p1Brand, settings.ctrlLayout);
  const items = getPauseMenuItems(hud);
  const activeId = items[focusIndex]?.id ?? 'resume';
  const hi = (id: string) => (activeId === id ? 'ring-2 ring-amber-300 scale-[1.02]' : '');

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/72">
      <div className="w-full max-w-xl bg-[#08170e] border-2 border-amber-300/75 rounded-lg p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/15 pb-3">
          <div>
            <h2 className="font-display italic font-extrabold text-3xl text-amber-300 tracking-wide leading-none">
              PAUSED
            </h2>
            <p className="text-xs text-emerald-100/75 mt-1 font-mono-score">
              {hud.homeTeam.shortName} {hud.score[0]} - {hud.score[1]} {hud.awayTeam.shortName} · {String(hud.displayMinute).padStart(2, '0')}'
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-200">
            <Gamepad2 className="w-4 h-4 text-amber-300" />
            <span>
              {ctrl.label} · {settings.ctrlLayout === 'FC_CLASSIC' ? 'FC Classic' : 'FC Alt'}
            </span>
          </div>
        </div>

        {/* Authentic FC 26 Attack / Defense Controller Guide */}
        <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-black/38 border border-white/12 rounded p-3">
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold tracking-widest text-amber-300 border-b border-white/10 pb-1">
              ATTACK (WITH BALL)
            </div>
            <div className="flex justify-between"><span className="text-slate-300">Short Pass</span><span className="font-mono-score font-bold text-emerald-300">{ctrl.pass}</span></div>
            <div className="flex justify-between"><span className="text-slate-300">Shoot</span><span className="font-mono-score font-bold text-amber-300">{ctrl.shoot}</span></div>
            <div className="flex justify-between"><span className="text-slate-300">Cross / Lob</span><span className="font-mono-score font-bold text-sky-300">{ctrl.lob}</span></div>
            <div className="flex justify-between"><span className="text-slate-300">Through Ball</span><span className="font-mono-score font-bold text-purple-300">{ctrl.through}</span></div>
            <div className="flex justify-between"><span className="text-slate-300">Finesse / Driven</span><span className="font-mono-score font-bold text-white">{ctrl.finesse}</span></div>
            <div className="flex justify-between"><span className="text-slate-300">Chip Shot</span><span className="font-mono-score font-bold text-white">{ctrl.switchDef} + {ctrl.shoot}</span></div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold tracking-widest text-sky-300 border-b border-white/10 pb-1">
              DEFENSE (NO BALL)
            </div>
            <div className="flex justify-between"><span className="text-slate-300">Switch Player</span><span className="font-mono-score font-bold text-amber-300">{ctrl.switchDef}</span></div>
            <div className="flex justify-between"><span className="text-slate-300">Stand Tackle</span><span className="font-mono-score font-bold text-emerald-300">{ctrl.shoot}</span></div>
            <div className="flex justify-between"><span className="text-slate-300">Slide Tackle</span><span className="font-mono-score font-bold text-red-300">{ctrl.lob}</span></div>
            <div className="flex justify-between"><span className="text-slate-300">Contain / Press</span><span className="font-mono-score font-bold text-white">{ctrl.pass}</span></div>
            <div className="flex justify-between"><span className="text-slate-300">GK Rush</span><span className="font-mono-score font-bold text-purple-300">{ctrl.through}</span></div>
            <div className="flex justify-between"><span className="text-slate-300">Sprint / Jockey</span><span className="font-mono-score font-bold text-white">{ctrl.sprint} / {ctrl.jockey}</span></div>
          </div>
        </div>

        {/* Navigable Settings Toggles */}
        <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <button
            type="button"
            onMouseEnter={() => onFocusIndex(items.findIndex((i) => i.id === 'layout'))}
            onClick={() =>
              onChangeSettings({
                ctrlLayout: settings.ctrlLayout === 'FC_CLASSIC' ? 'FC_ALTERNATE' : 'FC_CLASSIC',
              })
            }
            className={`flex items-center justify-center gap-1 py-2 px-2 rounded border border-white/20 bg-white/5 hover:bg-white/10 text-amber-300 font-bold cursor-pointer ${hi('layout')}`}
          >
            {settings.ctrlLayout === 'FC_CLASSIC' ? 'FC Classic' : 'FC Alt'}
          </button>
          <button
            type="button"
            onMouseEnter={() => onFocusIndex(items.findIndex((i) => i.id === 'sound'))}
            onClick={() => onChangeSettings({ muted: !settings.muted })}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded border border-white/20 bg-white/5 hover:bg-white/10 text-white font-semibold cursor-pointer ${hi('sound')}`}
          >
            {settings.muted ? <VolumeX className="w-3.5 h-3.5 text-red-300" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-300" />}
            {settings.muted ? 'Muted' : 'Sound On'}
          </button>
          <button
            type="button"
            onMouseEnter={() => onFocusIndex(items.findIndex((i) => i.id === 'crt'))}
            onClick={() => onChangeSettings({ crtScanlines: !settings.crtScanlines })}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded border font-semibold cursor-pointer ${
              settings.crtScanlines
                ? 'border-amber-300 bg-amber-400 text-slate-950'
                : 'border-white/20 bg-white/5 text-white hover:bg-white/10'
            } ${hi('crt')}`}
          >
            <Monitor className="w-3.5 h-3.5" />
            CRT {settings.crtScanlines ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onMouseEnter={() => onFocusIndex(items.findIndex((i) => i.id === 'fouls'))}
            onClick={() => onChangeSettings({ fouls: settings.fouls === 'ARCADE' ? 'CLASSIC' : 'ARCADE' })}
            className={`flex items-center justify-center py-2 px-2 rounded border border-white/20 bg-white/5 hover:bg-white/10 text-white font-semibold cursor-pointer ${hi('fouls')}`}
          >
            Fouls: {settings.fouls === 'ARCADE' ? 'Light' : 'Strict'}
          </button>
        </div>

        {/* Navigable Primary Actions */}
        <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onMouseEnter={() => onFocusIndex(items.findIndex((i) => i.id === 'resume'))}
            onClick={onResume}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-xl tracking-wide rounded cursor-pointer transition-transform ${hi('resume')}`}
          >
            <Play className="w-5 h-5 fill-slate-950" />
            RESUME
          </button>
          {hud.replayAvailable && (
            <button
              type="button"
              onMouseEnter={() => onFocusIndex(items.findIndex((i) => i.id === 'replay'))}
              onClick={() => {
                onResume();
                onReplay();
              }}
              className={`py-2.5 px-4 bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 border border-sky-300/40 font-semibold text-sm rounded cursor-pointer whitespace-nowrap ${hi('replay')}`}
            >
              Last Replay
            </button>
          )}
          <button
            type="button"
            onMouseEnter={() => onFocusIndex(items.findIndex((i) => i.id === 'restart'))}
            onClick={onRestart}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-4 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm rounded cursor-pointer ${hi('restart')}`}
          >
            <RotateCcw className="w-4 h-4" />
            Restart
          </button>
          <button
            type="button"
            onMouseEnter={() => onFocusIndex(items.findIndex((i) => i.id === 'menu'))}
            onClick={onQuit}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-4 bg-red-500/20 hover:bg-red-500/35 text-red-200 border border-red-400/35 font-semibold text-sm rounded cursor-pointer ${hi('menu')}`}
          >
            <Home className="w-4 h-4" />
            Menu
          </button>
        </div>

        <p className="mt-3 text-center text-[11px] text-slate-300/80">
          D-Pad/Stick Navigate · {ctrl.pass} Select · {ctrl.back} / {ctrl.pause} Resume
        </p>
      </div>
    </div>
  );
}
