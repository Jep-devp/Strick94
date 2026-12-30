import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { CupBracketModal, FullTimeModal, HalfTimeModal } from './components/MatchModals';
import { getPauseMenuItems, PauseModal } from './components/PauseModal';
import { TITLE_ROW_COUNT, TitleScreen } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import { audio } from './game/audio';
import { SoccerEngine } from './game/engine';
import {
  advanceCupWithResult,
  createNewCup,
  findNextUserCupMatch,
  loadCup,
  loadRecords,
  loadSettings,
  saveRecords,
  saveSettings,
} from './game/storage';
import { TEAMS } from './game/teams';
import {
  CupState,
  Difficulty,
  GameRecords,
  GameScreen,
  HudSnapshot,
  MatchSettings,
  PlayerInput,
  PlayMode,
  Weather,
} from './game/types';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SoccerEngine | null>(null);
  const settingsRef = useRef<MatchSettings>(loadSettings());
  const cupRef = useRef<CupState | null>(loadCup());
  const recordsRef = useRef<GameRecords>(loadRecords());
  const hudRef = useRef<HudSnapshot | null>(null);

  const [settings, setSettings] = useState<MatchSettings>(settingsRef.current);
  const [cup, setCup] = useState<CupState | null>(cupRef.current);
  const [records, setRecords] = useState<GameRecords>(recordsRef.current);
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  // Controller + Keyboard focus cursors for every menu screen
  const [titleFocusRow, setTitleFocusRow] = useState(7); // default highlighted on KICK OFF!
  const [pauseFocusIdx, setPauseFocusIdx] = useState(0);
  const [endFocusIdx, setEndFocusIdx] = useState(0);
  const [cupFocusIdx, setCupFocusIdx] = useState(0);

  const titleFocusRef = useRef(7);
  const pauseFocusRef = useRef(0);
  const endFocusRef = useRef(0);
  const cupFocusRef = useRef(0);

  const syncTitleFocus = (r: number) => {
    const clamped = ((r % TITLE_ROW_COUNT) + TITLE_ROW_COUNT) % TITLE_ROW_COUNT;
    titleFocusRef.current = clamped;
    setTitleFocusRow(clamped);
  };
  const syncPauseFocus = (idx: number, len: number) => {
    const clamped = ((idx % len) + len) % len;
    pauseFocusRef.current = clamped;
    setPauseFocusIdx(clamped);
  };
  const syncEndFocus = (idx: number, len: number) => {
    const clamped = ((idx % len) + len) % len;
    endFocusRef.current = clamped;
    setEndFocusIdx(clamped);
  };
  const syncCupFocus = (idx: number) => {
    const clamped = ((idx % 2) + 2) % 2;
    cupFocusRef.current = clamped;
    setCupFocusIdx(clamped);
  };

  const updateSettings = useCallback((partial: Partial<MatchSettings>) => {
    audio.unlock();
    const next = { ...settingsRef.current, ...partial };
    settingsRef.current = next;
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(partial);
  }, []);

  const openCupBracket = useCallback(() => {
    audio.unlock();
    let cur = cupRef.current;
    if (!cur || cur.userTeamId !== settingsRef.current.homeTeamId) {
      cur = createNewCup(settingsRef.current.homeTeamId);
    }
    cupRef.current = cur;
    setCup(cur);
    syncCupFocus(0);
    engineRef.current?.setScreen('CUP_BRACKET');
  }, []);

  const playNextCupMatch = useCallback(() => {
    const cur = cupRef.current;
    if (!cur) return;
    const next = findNextUserCupMatch(cur);
    if (!next) return;
    const oppId = next.teamA === cur.userTeamId ? next.teamB! : next.teamA!;
    const overrides: Partial<MatchSettings> = {
      mode: 'CUP',
      homeTeamId: cur.userTeamId,
      awayTeamId: oppId,
      extraTimeEnabled: true,
    };
    updateSettings(overrides);
    engineRef.current?.startMatch(overrides);
  }, [updateSettings]);

  const resetCup = useCallback(() => {
    const fresh = createNewCup(settingsRef.current.homeTeamId);
    cupRef.current = fresh;
    setCup(fresh);
  }, []);

  const handleKickOff = useCallback(() => {
    audio.unlock();
    audio.playUiBlip('CONFIRM');
    engineRef.current?.startMatch();
  }, []);

  const handleQuitToMenu = useCallback(() => {
    audio.playUiBlip('BACK');
    syncTitleFocus(7);
    engineRef.current?.setScreen('TITLE');
  }, []);

  const handleMatchComplete = useCallback(
    (score: [number, number], penaltyScore: [number, number] | null) => {
      const s = settingsRef.current;
      const curRec = { ...recordsRef.current };
      const finalH = penaltyScore ? penaltyScore[0] : score[0];
      const finalA = penaltyScore ? penaltyScore[1] : score[1];

      curRec.matchesPlayed++;
      curRec.goalsScored += score[0];
      curRec.goalsConceded += score[1];
      if (finalH > finalA) curRec.wins++;
      else if (finalH < finalA) curRec.losses++;
      else curRec.draws++;
      if (score[0] - score[1] > curRec.bestMargin) {
        curRec.bestMargin = score[0] - score[1];
        curRec.highScoreTitle = `${score[0]}-${score[1]}`;
      }

      if (s.mode === 'CUP' && cupRef.current) {
        const nextMatch = findNextUserCupMatch(cupRef.current);
        if (nextMatch) {
          const updatedCup = advanceCupWithResult(
            cupRef.current,
            nextMatch.id,
            score[0],
            score[1],
            penaltyScore?.[0],
            penaltyScore?.[1]
          );
          if (updatedCup.championId === updatedCup.userTeamId) {
            curRec.cupsWon++;
          }
          cupRef.current = updatedCup;
          setCup(updatedCup);
        }
      }

      recordsRef.current = curRec;
      setRecords(curRec);
      saveRecords(curRec);
      syncEndFocus(0, 3);
    },
    []
  );

  // Unified Controller + Keyboard Menu Navigation Router
  const handleMenuInput = useCallback(
    (inp: PlayerInput, screen: GameScreen) => {
      audio.unlock();
      const s = settingsRef.current;

      const cycleTeam = (side: 'home' | 'away', dir: 1 | -1) => {
        const homeIdx = Math.max(0, TEAMS.findIndex((t) => t.id === s.homeTeamId));
        const awayIdx = Math.max(0, TEAMS.findIndex((t) => t.id === s.awayTeamId));
        const cur = side === 'home' ? homeIdx : awayIdx;
        const other = side === 'home' ? awayIdx : homeIdx;
        let next = (cur + dir + TEAMS.length) % TEAMS.length;
        if (next === other) next = (next + dir + TEAMS.length) % TEAMS.length;
        updateSettings(side === 'home' ? { homeTeamId: TEAMS[next].id } : { awayTeamId: TEAMS[next].id });
        audio.playUiBlip('MOVE');
      };

      if (screen === 'TITLE') {
        if (inp.navY !== 0) {
          syncTitleFocus(titleFocusRef.current + inp.navY);
          audio.playUiBlip('MOVE');
        }
        if (inp.bumperL || inp.bumperR) {
          const modes: PlayMode[] = ['FRIENDLY_1P', 'FRIENDLY_2P', 'CUP', 'PENALTIES'];
          const d = inp.bumperR ? 1 : -1;
          const next = modes[(modes.indexOf(s.mode) + d + modes.length) % modes.length];
          updateSettings({ mode: next });
          audio.playUiBlip('MOVE');
        }
        const row = titleFocusRef.current;
        if (inp.navX !== 0) {
          if (row === 0) {
            const modes: PlayMode[] = ['FRIENDLY_1P', 'FRIENDLY_2P', 'CUP', 'PENALTIES'];
            updateSettings({ mode: modes[(modes.indexOf(s.mode) + inp.navX + modes.length) % modes.length] });
            audio.playUiBlip('MOVE');
          } else if (row === 1) {
            cycleTeam('home', inp.navX > 0 ? 1 : -1);
          } else if (row === 2 && s.mode !== 'CUP') {
            cycleTeam('away', inp.navX > 0 ? 1 : -1);
          } else if (row === 3) {
            updateSettings({ ctrlLayout: s.ctrlLayout === 'FC_CLASSIC' ? 'FC_ALTERNATE' : 'FC_CLASSIC' });
            audio.playUiBlip('MOVE');
          } else if (row === 4) {
            const diffs: Difficulty[] = ['ROOKIE', 'PRO', 'LEGEND'];
            updateSettings({ difficulty: diffs[(diffs.indexOf(s.difficulty) + inp.navX + diffs.length) % diffs.length] });
            audio.playUiBlip('MOVE');
          } else if (row === 5) {
            const ws: Weather[] = ['SUNNY', 'NIGHT', 'RAIN'];
            updateSettings({ weather: ws[(ws.indexOf(s.weather) + inp.navX + ws.length) % ws.length] });
            audio.playUiBlip('MOVE');
          } else if (row === 6) {
            const hs = [90, 120, 180];
            updateSettings({ halfSeconds: hs[(hs.indexOf(s.halfSeconds) + inp.navX + hs.length) % hs.length] });
            audio.playUiBlip('MOVE');
          }
        }
        if (inp.pausePressed) {
          if (s.mode === 'CUP') openCupBracket();
          else handleKickOff();
          return;
        }
        if (inp.confirmPressed) {
          if (row === 7) {
            if (s.mode === 'CUP') openCupBracket();
            else handleKickOff();
          } else if (row === 3) {
            updateSettings({ ctrlLayout: s.ctrlLayout === 'FC_CLASSIC' ? 'FC_ALTERNATE' : 'FC_CLASSIC' });
            audio.playUiBlip('CONFIRM');
          } else if (row === 4) {
            const diffs: Difficulty[] = ['ROOKIE', 'PRO', 'LEGEND'];
            updateSettings({ difficulty: diffs[(diffs.indexOf(s.difficulty) + 1) % diffs.length] });
            audio.playUiBlip('CONFIRM');
          } else if (row === 5) {
            const ws: Weather[] = ['SUNNY', 'NIGHT', 'RAIN'];
            updateSettings({ weather: ws[(ws.indexOf(s.weather) + 1) % ws.length] });
            audio.playUiBlip('CONFIRM');
          } else if (row === 6) {
            const hs = [90, 120, 180];
            updateSettings({ halfSeconds: hs[(hs.indexOf(s.halfSeconds) + 1) % hs.length] });
            audio.playUiBlip('CONFIRM');
          } else {
            // Confirm on Mode / Teams moves straight to Kick Off!
            syncTitleFocus(7);
            audio.playUiBlip('CONFIRM');
          }
        }
        return;
      }

      if (screen === 'PAUSED') {
        const curHud = hudRef.current;
        if (!curHud) return;
        const items = getPauseMenuItems(curHud);
        if (inp.navY !== 0 || inp.navX !== 0) {
          const d = inp.navY !== 0 ? inp.navY : inp.navX;
          syncPauseFocus(pauseFocusRef.current + d, items.length);
          audio.playUiBlip('MOVE');
        }
        if (inp.backPressed || inp.pausePressed) {
          engineRef.current?.togglePause();
          return;
        }
        if (inp.confirmPressed) {
          const chosen = items[pauseFocusRef.current]?.id ?? 'resume';
          audio.playUiBlip('CONFIRM');
          if (chosen === 'resume') engineRef.current?.togglePause();
          else if (chosen === 'replay') {
            engineRef.current?.togglePause();
            engineRef.current?.triggerInstantReplay();
          } else if (chosen === 'restart') engineRef.current?.startMatch();
          else if (chosen === 'layout')
            updateSettings({ ctrlLayout: s.ctrlLayout === 'FC_CLASSIC' ? 'FC_ALTERNATE' : 'FC_CLASSIC' });
          else if (chosen === 'sound') updateSettings({ muted: !s.muted });
          else if (chosen === 'crt') updateSettings({ crtScanlines: !s.crtScanlines });
          else if (chosen === 'fouls')
            updateSettings({ fouls: s.fouls === 'ARCADE' ? 'CLASSIC' : 'ARCADE' });
          else if (chosen === 'menu') handleQuitToMenu();
        }
        return;
      }

      if (screen === 'HALF_TIME') {
        if (inp.confirmPressed || inp.pausePressed) {
          audio.playUiBlip('CONFIRM');
          engineRef.current?.startSecondHalf();
        } else if (inp.backPressed) {
          handleQuitToMenu();
        }
        return;
      }

      if (screen === 'FULL_TIME' || screen === 'PENALTY_END') {
        const curHud = hudRef.current;
        const isCup = s.mode === 'CUP';
        const pen = screen === 'PENALTY_END';
        const showPen = !isCup && curHud && curHud.score[0] === curHud.score[1] && !pen;
        const actions = isCup ? ['cup', 'menu'] : showPen ? ['rematch', 'penalties', 'menu'] : ['rematch', 'menu'];

        if (inp.navX !== 0 || inp.navY !== 0) {
          const d = inp.navX !== 0 ? inp.navX : inp.navY;
          syncEndFocus(endFocusRef.current + d, actions.length);
          audio.playUiBlip('MOVE');
        }
        if (inp.backPressed) {
          handleQuitToMenu();
          return;
        }
        if (inp.confirmPressed || inp.pausePressed) {
          const act = actions[endFocusRef.current % actions.length];
          audio.playUiBlip('CONFIRM');
          if (act === 'cup') engineRef.current?.setScreen('CUP_BRACKET');
          else if (act === 'rematch') engineRef.current?.startMatch();
          else if (act === 'penalties') engineRef.current?.startPenaltyShootout(true);
          else handleQuitToMenu();
        }
        return;
      }

      if (screen === 'CUP_BRACKET') {
        if (inp.navX !== 0 || inp.navY !== 0) {
          syncCupFocus(cupFocusRef.current + (inp.navX || inp.navY));
          audio.playUiBlip('MOVE');
        }
        if (inp.backPressed) {
          handleQuitToMenu();
          return;
        }
        if (inp.confirmPressed || inp.pausePressed) {
          audio.playUiBlip('CONFIRM');
          const curCup = cupRef.current;
          const canPlay = curCup && !curCup.eliminated && !curCup.championId;
          if (cupFocusRef.current === 0 && canPlay) playNextCupMatch();
          else resetCup();
        }
      }
    },
    [handleKickOff, handleQuitToMenu, openCupBracket, playNextCupMatch, resetCup, updateSettings]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new SoccerEngine(
      canvas,
      settingsRef.current,
      (snap) => {
        hudRef.current = snap;
        setHud(snap);
      },
      handleMatchComplete,
      handleMenuInput
    );
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [handleMatchComplete, handleMenuInput]);

  const activeScreen = hud?.screen ?? 'TITLE';

  return (
    <main
      className="relative w-screen h-screen overflow-hidden bg-[#0b130e]"
      onPointerDown={() => engineRef.current?.unlockAudio()}
    >
      {/* Isolated full-viewport 60fps Game Canvas */}
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Optional authentic CRT scanline & phosphor vignette overlay */}
      {settings.crtScanlines && (
        <div className="fixed inset-0 z-15 pointer-events-none crt-scanlines crt-vignette" />
      )}

      {/* Title Screen over live autonomous match */}
      {activeScreen === 'TITLE' && (
        <TitleScreen
          settings={settings}
          pads={hud?.pads ?? []}
          records={records}
          savedCup={cup}
          focusRow={titleFocusRow}
          onFocusRow={syncTitleFocus}
          onChangeSettings={updateSettings}
          onKickOff={handleKickOff}
          onOpenCup={openCupBracket}
        />
      )}

      {/* Active Broadcast HUD */}
      {hud && activeScreen === 'PLAYING' && (
        <>
          <GameHud
            hud={hud}
            onPause={() => {
              syncPauseFocus(0, getPauseMenuItems(hud).length);
              engineRef.current?.togglePause();
            }}
            onToggleMute={() => updateSettings({ muted: !settings.muted })}
            onToggleCrt={() => updateSettings({ crtScanlines: !settings.crtScanlines })}
            onSkipReplay={() => engineRef.current?.skipReplayOrCelebration()}
          />
          <TouchControls
            onMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
            onButton={(b, h) => engineRef.current?.setTouchButton(b, h)}
          />
        </>
      )}

      {/* Pause Modal */}
      {hud && activeScreen === 'PAUSED' && (
        <PauseModal
          hud={hud}
          settings={settings}
          focusIndex={pauseFocusIdx}
          onFocusIndex={(i) => syncPauseFocus(i, getPauseMenuItems(hud).length)}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={() => engineRef.current?.startMatch()}
          onQuit={handleQuitToMenu}
          onReplay={() => engineRef.current?.triggerInstantReplay()}
          onChangeSettings={updateSettings}
        />
      )}

      {/* Half-Time / Extra Time Modal */}
      {hud && activeScreen === 'HALF_TIME' && (
        <HalfTimeModal
          hud={hud}
          onContinue={() => engineRef.current?.startSecondHalf()}
          onMenu={handleQuitToMenu}
        />
      )}

      {/* Full-Time / Penalty End Modal */}
      {hud && (activeScreen === 'FULL_TIME' || activeScreen === 'PENALTY_END') && (
        <FullTimeModal
          hud={hud}
          isCup={settings.mode === 'CUP'}
          focusIndex={endFocusIdx}
          onRematch={() => engineRef.current?.startMatch()}
          onPenalties={() => engineRef.current?.startPenaltyShootout(true)}
          onContinueCup={() => engineRef.current?.setScreen('CUP_BRACKET')}
          onMenu={handleQuitToMenu}
        />
      )}

      {/* Retro Cup '94 Tournament Bracket */}
      {cup && activeScreen === 'CUP_BRACKET' && (
        <CupBracketModal
          cup={cup}
          focusIndex={cupFocusIdx}
          onPlayNext={playNextCupMatch}
          onNewCup={resetCup}
          onMenu={handleQuitToMenu}
        />
      )}
    </main>
  );
}
