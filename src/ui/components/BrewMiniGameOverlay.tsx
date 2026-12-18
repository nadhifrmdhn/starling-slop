import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BALANCE_CONFIG } from '@data/config';
import type { GameController } from '@runtime/gameController';
import { useHudStore } from '../store/hudStore';

export interface BrewMiniGameOverlayProps {
  controller: GameController;
}

export function BrewMiniGameOverlay({
  controller,
}: BrewMiniGameOverlayProps): React.JSX.Element | null {
  const snapshot = useHudStore((s) => s.snapshot);
  const showToast = useHudStore((s) => s.showToast);

  const isOpen = snapshot?.state.activeModal === 'BREW_MINIGAME';
  const isViral = snapshot?.state.activeIncidentId === 'VIRAL_CUSTOMER';

  const [cursorPos, setCursorPos] = useState(0.5);
  const cursorRef = useRef(0.5);
  const rafRef = useRef<number | null>(null);

  const handleStopBrew = useCallback(() => {
    const pos = cursorRef.current;
    const hit = pos >= BALANCE_CONFIG.BREW_HIT_MIN && pos <= BALANCE_CONFIG.BREW_HIT_MAX;
    controller.dispatch({
      type: 'COMPLETE_BREW_MINIGAME',
      hit,
      viralContext: isViral,
    });
    if (hit) {
      showToast(
        isViral
          ? 'Racikan viral sempurna! +Rp 25.000 & ramai +50%!'
          : 'Racikan pas! +40% tips & terjual instan!',
        'success',
      );
    } else {
      showToast(
        isViral
          ? 'Racikan kurang pas — vlogger kurang puas (-15% ramai 45 dtk).'
          : 'Sedikit meleset — kopi tetap terjual harga normal.',
        'warn',
      );
    }
  }, [controller, isViral, showToast]);

  // Independent local requestAnimationFrame loop (decoupled from 4-10 Hz HUD snapshot)
  useEffect(() => {
    if (!isOpen) {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const startMs = performance.now();
    const cycleSec = BALANCE_CONFIG.BREW_CYCLE_SEC; // 2.0s ping-pong (1.0 unit/sec)

    const tick = (nowMs: number): void => {
      const elapsedSec = (nowMs - startMs) / 1000;
      const phase = (elapsedSec % cycleSec) / (cycleSec / 2); // 0..2
      const pos = phase <= 1 ? phase : 2 - phase; // 0..1..0
      cursorRef.current = pos;
      setCursorPos(pos);
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);

    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.code === 'Space' || ev.code === 'Enter') {
        ev.preventDefault();
        handleStopBrew();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, handleStopBrew]);

  if (!isOpen) {
    return null;
  }

  const hitLeftPct = BALANCE_CONFIG.BREW_HIT_MIN * 100;
  const hitWidthPct = (BALANCE_CONFIG.BREW_HIT_MAX - BALANCE_CONFIG.BREW_HIT_MIN) * 100;
  const inSweetSpot =
    cursorPos >= BALANCE_CONFIG.BREW_HIT_MIN && cursorPos <= BALANCE_CONFIG.BREW_HIT_MAX;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="brew-title"
      className="ui-interactive fixed inset-x-0 bottom-20 z-30 flex justify-center px-3"
    >
      <div className="w-full max-w-sm rounded-2xl border border-amber-400/70 bg-slate-900/95 p-4 text-slate-100 shadow-2xl backdrop-blur">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 id="brew-title" className="text-sm font-bold text-amber-300">
              {isViral ? 'Tantangan Racik Food Vlogger!' : 'Racik Kopi Manual'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              +40% Tips &amp; Instan · Ketuk tepat di zona emas!
            </p>
          </div>
          {!isViral && (
            <button
              type="button"
              onClick={() => controller.dispatch({ type: 'CLOSE_MODAL' })}
              aria-label="Tutup mini-game racik"
              className="touch-target rounded-lg px-2 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              ✕
            </button>
          )}
        </div>

        {/* Timing Meter */}
        <div className="relative mt-4 h-9 w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
          {/* Sweet spot [0.38, 0.62] */}
          <div
            style={{ left: `${hitLeftPct}%`, width: `${hitWidthPct}%` }}
            className="absolute inset-y-0 border-x-2 border-amber-300 bg-amber-500/35"
          />
          {/* Moving cursor */}
          <div
            style={{ left: `calc(${cursorPos * 100}% - 5px)` }}
            className={`absolute inset-y-1 w-2.5 rounded-full shadow-md ${
              inSweetSpot ? 'bg-emerald-400' : 'bg-white'
            }`}
          />
        </div>

        <button
          type="button"
          onClick={handleStopBrew}
          className="touch-target mt-4 w-full rounded-xl bg-amber-500 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-400 active:scale-95"
        >
          TUANG SEKARANG!
        </button>
      </div>
    </div>
  );
}
