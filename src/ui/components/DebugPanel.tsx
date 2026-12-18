import React, { useState } from 'react';
import type { GameController } from '@runtime/gameController';
import { useHudStore } from '../store/hudStore';

export interface DebugPanelProps {
  controller: GameController;
  onToggleDebugGrid: (visible: boolean) => void;
  onSimulateContextLost: () => void;
}

export function DebugPanel({
  controller,
  onToggleDebugGrid,
  onSimulateContextLost,
}: DebugPanelProps): React.JSX.Element | null {
  const snapshot = useHudStore((s) => s.snapshot);
  const debugGridVisible = useHudStore((s) => s.debugGridVisible);
  const setDebugGridVisible = useHudStore((s) => s.setDebugGridVisible);
  const renderStats = useHudStore((s) => s.renderStats);

  const [collapsed, setCollapsed] = useState(false);

  if (!snapshot || !snapshot.debugEnabled) {
    return null;
  }

  const toggleGrid = (): void => {
    const next = !debugGridVisible;
    setDebugGridVisible(next);
    onToggleDebugGrid(next);
  };

  return (
    <aside
      aria-label="Panel QA Debug"
      className="ui-interactive fixed top-36 right-2 z-20 w-56 rounded-2xl border border-cyan-400/60 bg-slate-950/92 p-2.5 text-[11px] text-slate-100 shadow-2xl backdrop-blur sm:top-20 sm:w-60"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono font-bold text-cyan-300">QA ?debug=1</span>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="rounded-lg bg-slate-800 px-2 py-1 text-[11px] font-bold text-slate-200"
        >
          {collapsed ? 'Buka' : 'Tutup'}
        </button>
      </div>

      {/* Live Telemetry */}
      <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1.5 font-mono text-[10px] tabular-nums">
        <div>
          FPS: <strong className="text-emerald-300">{renderStats.fps}</strong>
        </div>
        <div>
          Calls: <strong className={renderStats.drawCalls <= 60 ? 'text-cyan-300' : 'text-rose-400'}>{renderStats.drawCalls}</strong>
        </div>
        <div>
          Tris: <strong className="text-amber-300">{renderStats.triangles}</strong>
        </div>
      </div>

      {!collapsed && (
        <div className="mt-2 space-y-2">
          {/* Time Scale */}
          <div>
            <div className="mb-1 text-[10px] font-semibold text-slate-400">Time Scale</div>
            <div className="grid grid-cols-3 gap-1">
              {([1, 5, 20] as const).map((scale) => (
                <button
                  key={scale}
                  type="button"
                  onClick={() => controller.setDebugTimeScale(scale)}
                  className={`rounded-lg py-1 font-bold ${
                    snapshot.timeScale === scale
                      ? 'bg-cyan-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {scale}x
                </button>
              ))}
            </div>
          </div>

          {/* Jump Phase */}
          <div>
            <div className="mb-1 text-[10px] font-semibold text-slate-400">Lompat Fase</div>
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => controller.debugJumpToPhase('PHASE_1_STARLING')}
                className="rounded-lg bg-slate-800 py-1 font-semibold hover:bg-slate-700"
              >
                Fase 1
              </button>
              <button
                type="button"
                onClick={() => controller.debugJumpToPhase('PHASE_2_FLEET')}
                className="rounded-lg bg-slate-800 py-1 font-semibold hover:bg-slate-700"
              >
                Fase 2
              </button>
              <button
                type="button"
                onClick={() => controller.debugJumpToPhase('PHASE_3_CAFE')}
                className="rounded-lg bg-slate-800 py-1 font-semibold hover:bg-slate-700"
              >
                Fase 3
              </button>
            </div>
          </div>

          {/* Cash / Stock */}
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() =>
                controller.debugSetCashAndStock(snapshot.state.cashIdr + 250_000, 120)
              }
              className="rounded-lg bg-emerald-600/80 py-1 font-semibold text-white hover:bg-emerald-500"
            >
              +250k &amp; Stok
            </button>
            <button
              type="button"
              onClick={() => controller.debugSetCashAndStock(0, 0)}
              className="rounded-lg bg-rose-700/80 py-1 font-semibold text-white hover:bg-rose-600"
            >
              Kas 0 Stok 0
            </button>
          </div>

          {/* Weather */}
          <div className="grid grid-cols-3 gap-1">
            {(['SUNNY', 'RAIN', 'HOT'] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => controller.debugSetWeather(w)}
                className={`rounded-lg py-1 font-semibold ${
                  snapshot.state.weather === w
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {w}
              </button>
            ))}
          </div>

          {/* Incidents & Loan Default */}
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => controller.debugTriggerIncident('SATPOL_ZONE_ALERT')}
              className="rounded-lg bg-rose-600/80 py-1 font-semibold text-white"
            >
              Satpol-X
            </button>
            <button
              type="button"
              onClick={() => controller.debugTriggerIncident('PUNGLI_EXTORTION')}
              className="rounded-lg bg-amber-600/80 py-1 font-semibold text-white"
            >
              Pungli
            </button>
            <button
              type="button"
              onClick={() => controller.debugTriggerIncident('VIRAL_CUSTOMER')}
              className="rounded-lg bg-purple-600/80 py-1 font-semibold text-white"
            >
              Viral
            </button>
            <button
              type="button"
              onClick={() => controller.debugTriggerLoanDefault()}
              className="rounded-lg bg-orange-700/80 py-1 font-semibold text-white"
            >
              Gagal Bayar
            </button>
          </div>

          {/* Grid & WebGL Context Lost */}
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={toggleGrid}
              className={`rounded-lg py-1 font-semibold ${
                debugGridVisible ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-200'
              }`}
            >
              Grid 2D
            </button>
            <button
              type="button"
              onClick={onSimulateContextLost}
              className="rounded-lg bg-slate-800 py-1 font-semibold text-rose-300 hover:bg-slate-700"
            >
              Ctx Lost
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
