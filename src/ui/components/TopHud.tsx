import React from 'react';
import { BALANCE_CONFIG, WEATHER_WEIGHTS, getPeakZoneForTime } from '@data/config';
import type { GameController } from '@runtime/gameController';
import { DISTRICT_MAP } from '@sim/navGrid';
import { getPlayerUnit } from '@sim/simulation';
import { formatIdr, useHudStore } from '../store/hudStore';

export interface TopHudProps {
  controller: GameController;
}

function getTimeSlotLabel(gameTimeSec: number): string {
  const tod =
    ((gameTimeSec % BALANCE_CONFIG.DAY_DURATION_SEC) + BALANCE_CONFIG.DAY_DURATION_SEC) %
    BALANCE_CONFIG.DAY_DURATION_SEC;
  if (tod < BALANCE_CONFIG.MORNING_END_SEC) return 'Pagi';
  if (tod < BALANCE_CONFIG.NOON_END_SEC) return 'Siang';
  return 'Sore';
}

function getWeatherIcon(weather: 'SUNNY' | 'RAIN' | 'HOT'): string {
  if (weather === 'RAIN') return '🌧️';
  if (weather === 'HOT') return '☀️';
  return '⛅';
}

export function TopHud({ controller }: TopHudProps): React.JSX.Element | null {
  const snapshot = useHudStore((s) => s.snapshot);
  if (!snapshot) {
    return null;
  }

  const { state, isMuted, hazardsPaused } = snapshot;
  const player = getPlayerUnit(state);
  const day = Math.floor(state.gameTimeSec / BALANCE_CONFIG.DAY_DURATION_SEC) + 1;
  const timeSlot = getTimeSlotLabel(state.gameTimeSec);
  const peakZone = getPeakZoneForTime(state.gameTimeSec);
  const peakLabel = DISTRICT_MAP.zones[peakZone].label;
  const weatherSpec = WEATHER_WEIGHTS[state.weather];

  const handleOpenFeedback = (): void => {
    controller.flushNow();
  };

  const feedbackUrl = controller.buildPlaytestFormUrl();

  return (
    <header className="hud-safe-top flex w-full flex-wrap items-start justify-between gap-2">
      {/* Left: Cash, Stock, Day/Rush & Weather */}
      <div className="ui-interactive flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-700/80 bg-slate-900/90 px-3 py-2 text-xs text-slate-100 shadow-xl backdrop-blur">
        <div className="flex items-center gap-1.5 pr-2 font-bold text-amber-300 tabular-nums">
          <span aria-hidden="true">💰</span>
          <span className="text-sm">{formatIdr(state.cashIdr)}</span>
        </div>

        <div className="h-4 w-px bg-slate-700" aria-hidden="true" />

        <div
          className="flex items-center gap-1 px-1.5 font-semibold tabular-nums"
          title="Sisa gelas unit utama"
        >
          <span aria-hidden="true">🥤</span>
          <span className={player.stockCups <= 5 ? 'text-rose-400' : 'text-emerald-300'}>
            {player.stockCups}/{player.maxStockCups}
          </span>
        </div>

        <div className="h-4 w-px bg-slate-700" aria-hidden="true" />

        <div className="flex items-center gap-1 px-1 text-slate-200">
          <span className="font-semibold">Hari {day}</span>
          <span className="text-slate-400">·</span>
          <span>{timeSlot}</span>
          <span className="hidden rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-200 sm:inline">
            Ramai: {peakLabel}
          </span>
        </div>

        <div
          className="flex items-center gap-1 rounded-lg bg-slate-800/90 px-2 py-0.5 text-[11px] text-slate-200"
          title={weatherSpec.effectSummary}
        >
          <span aria-hidden="true">{getWeatherIcon(state.weather)}</span>
          <span>{weatherSpec.label}</span>
        </div>

        {hazardsPaused && (
          <span
            className="rounded-lg bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300"
            title="Penjualan pasif tetap berjalan; bahaya & razia dijeda sementara"
          >
            AFK Aman
          </span>
        )}
      </div>

      {/* Right: Mute, Save/Transfer, Permanent ? / Feedback (available from second 0) */}
      <div className="ui-interactive flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => controller.setMuted(!isMuted)}
          aria-label={isMuted ? 'Nyalakan suara' : 'Bisukan suara'}
          title={isMuted ? 'Nyalakan suara' : 'Bisukan suara'}
          className="touch-target flex items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/90 px-2.5 text-base text-slate-100 shadow-lg backdrop-blur hover:bg-slate-800 active:scale-95"
        >
          <span aria-hidden="true">{isMuted ? '🔇' : '🔊'}</span>
        </button>

        <button
          type="button"
          onClick={() => controller.dispatch({ type: 'OPEN_MODAL', modal: 'SAVE_TRANSFER' })}
          aria-label="Simpan dan transfer kode save ST1"
          title="Save & Transfer PC ↔ HP"
          className="touch-target flex items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 text-xs font-bold text-slate-100 shadow-lg backdrop-blur hover:bg-slate-800 active:scale-95"
        >
          Save
        </button>

        <a
          href={feedbackUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleOpenFeedback}
          aria-label="Bantuan dan Kirim Feedback Uji Coba"
          className="touch-target flex items-center justify-center rounded-xl border border-amber-400/70 bg-amber-500 px-3 text-xs font-bold text-slate-950 shadow-lg hover:bg-amber-400 active:scale-95"
        >
          ? / Feedback
        </a>
      </div>
    </header>
  );
}
