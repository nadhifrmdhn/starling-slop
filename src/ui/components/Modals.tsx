import React, { useState } from 'react';
import { BALANCE_CONFIG, INCIDENTS_CONFIG, UNIT_SPECS } from '@data/config';
import type { GameController } from '@runtime/gameController';
import { DISTRICT_MAP } from '@sim/navGrid';
import { formatIdr, useHudStore } from '../store/hudStore';

export interface ModalsProps {
  controller: GameController;
}

export function Modals({ controller }: ModalsProps): React.JSX.Element | null {
  const snapshot = useHudStore((s) => s.snapshot);
  const showToast = useHudStore((s) => s.showToast);

  const [exportCode, setExportCode] = useState<string>('');
  const [importInput, setImportInput] = useState<string>('');
  const [importError, setImportError] = useState<string | null>(null);
  const [showManualCopyBox, setShowManualCopyBox] = useState<boolean>(false);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);

  if (!snapshot) {
    return null;
  }

  const { state, lastOfflineSummary } = snapshot;

  const handleGenerateAndCopy = async (): Promise<void> => {
    const code = controller.exportSaveCode();
    setExportCode(code);
    try {
      await navigator.clipboard.writeText(code);
      setShowManualCopyBox(false);
      showToast('Kode save ST1: berhasil disalin!', 'success');
    } catch {
      setShowManualCopyBox(true);
      showToast('Clipboard diblokir — salin manual dari kotak teks.', 'warn');
    }
  };

  const handleImportCode = (): void => {
    setImportError(null);
    const res = controller.importSaveCode(importInput);
    if (!res.ok) {
      setImportError(res.message);
      return;
    }
    setImportInput('');
    controller.dispatch({ type: 'CLOSE_MODAL' });
    showToast('Progres berhasil dipulihkan dari kode ST1:!', 'success');
  };

  return (
    <>
      {/* 1. Non-Blocking Satpol-X Street Alert Banner */}
      {state.activeAlert !== null && (
        <div
          role="alert"
          className="ui-interactive fixed inset-x-0 top-16 z-20 flex justify-center px-3 sm:top-20"
        >
          <div className="w-full max-w-md rounded-2xl border-2 border-rose-400 bg-rose-950/95 p-3 text-xs text-white shadow-2xl backdrop-blur">
            <div className="flex items-center justify-between gap-2">
              <div className="font-extrabold text-rose-200">
                🚨 RAZIA SATPOL-X · {DISTRICT_MAP.zones[state.activeAlert.zoneId].label}
              </div>
              <span className="rounded-lg bg-rose-600 px-2 py-0.5 font-mono text-sm font-bold tabular-nums">
                {Math.ceil(state.activeAlert.remainingSec)}d
              </span>
            </div>

            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-rose-900">
              <div
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, (state.activeAlert.remainingSec / BALANCE_CONFIG.SATPOL_DURATION_SEC) * 100),
                  )}%`,
                }}
                className="h-full bg-amber-400 transition-all duration-150"
              />
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  controller.dispatch({ type: 'RESOLVE_SATPOL', action: 'RELOCATE_SAFE_ALLEY' });
                  showToast('Berhasil minggir ke Gang Aman (Rp 0)!', 'success');
                }}
                className="touch-target rounded-xl bg-emerald-500 px-3 py-2 font-bold text-slate-950 hover:bg-emerald-400"
              >
                Pindah Gang (Rp 0)
              </button>
              <button
                type="button"
                disabled={state.cashIdr < BALANCE_CONFIG.SATPOL_NEGOTIATE_COST_IDR}
                onClick={() => {
                  controller.dispatch({ type: 'RESOLVE_SATPOL', action: 'NEGOTIATE' });
                  showToast('Negosiasi sukses (-Rp 15.000).', 'info');
                }}
                className="touch-target rounded-xl bg-amber-500 px-3 py-2 font-bold text-slate-950 hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-400"
              >
                Nego (-Rp 15.000)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Drama Event Modal (PUNGLI, VIRAL_CUSTOMER, COMPETITOR_PRICE_WAR) */}
      {state.activeModal === 'EVENT_MODAL' && state.activeIncidentId !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="incident-title"
          className="ui-interactive fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-amber-400/60 bg-slate-900 p-5 text-slate-100 shadow-2xl">
            <h2 id="incident-title" className="text-base font-extrabold text-amber-300">
              {INCIDENTS_CONFIG[state.activeIncidentId].title}
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              {INCIDENTS_CONFIG[state.activeIncidentId].description}
            </p>

            <div className="mt-4 space-y-2">
              {INCIDENTS_CONFIG[state.activeIncidentId].choices.map((choice) => {
                const disabledPromo =
                  state.activeIncidentId === 'COMPETITOR_PRICE_WAR' &&
                  choice.index === 2 &&
                  state.cashIdr < BALANCE_CONFIG.PRICE_WAR_PROMO_COST_IDR;
                return (
                  <button
                    key={choice.index}
                    type="button"
                    disabled={disabledPromo}
                    onClick={() =>
                      controller.dispatch({
                        type: 'RESOLVE_INCIDENT',
                        incidentId: state.activeIncidentId!,
                        choiceIndex: choice.index,
                      })
                    }
                    className="touch-target flex w-full flex-col items-start rounded-2xl border border-slate-700 bg-slate-800/90 px-3.5 py-2.5 text-left transition hover:border-amber-400 hover:bg-slate-800 disabled:opacity-50"
                  >
                    <span className="text-sm font-bold text-white">{choice.label}</span>
                    <span className="mt-0.5 text-xs text-slate-300">{choice.comedyLine}</span>
                    <span className="mt-1 rounded-md bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                      {choice.effectTag}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. AFK Resume Overlay (when Satpol Alert was frozen during tab leave) */}
      {state.activeModal === 'AFK_RESUME' && (
        <div
          role="dialog"
          aria-modal="true"
          className="ui-interactive fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl border border-rose-400/70 bg-slate-900 p-5 text-center text-slate-100 shadow-2xl">
            <h2 className="text-lg font-extrabold text-amber-300">
              Ketuk untuk Lanjut — Razia Berlangsung
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Timer razia Satpol-X dibekukan aman selama Anda meninggalkan tab. Siap lanjut?
            </p>
            <button
              type="button"
              onClick={() => controller.dispatch({ type: 'RESUME_FROM_AFK' })}
              className="touch-target mt-4 w-full rounded-xl bg-amber-500 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
            >
              Lanjutkan Permainan
            </button>
          </div>
        </div>
      )}

      {/* 4. Offline Summary Modal ("Laporan Cuan") */}
      {state.activeModal === 'OFFLINE_SUMMARY' && lastOfflineSummary && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="offline-title"
          className="ui-interactive fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl border border-emerald-400/60 bg-slate-900 p-5 text-slate-100 shadow-2xl">
            <h2 id="offline-title" className="text-lg font-extrabold text-emerald-300">
              Laporan Cuan Saat Ditinggal
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Waktu dihitung: {Math.round(lastOfflineSummary.clampedElapsedSec / 60)} menit
              {lastOfflineSummary.wasCapped ? ' (dibatasi maks 4 jam)' : ''}. Tanpa drama &amp; tanpa denda.
            </p>

            <div className="mt-3 space-y-1.5 rounded-2xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
              {lastOfflineSummary.perUnit.map((row) => (
                <div key={row.unitId} className="flex justify-between tabular-nums">
                  <span className="text-slate-300">
                    {UNIT_SPECS[row.kind].label} ({row.cupsSold} gls)
                  </span>
                  <span className="font-bold text-amber-300">{formatIdr(row.revenueIdr)}</span>
                </div>
              ))}
              <div className="mt-2 flex justify-between border-t border-slate-800 pt-2 text-sm font-extrabold tabular-nums">
                <span>Total ({lastOfflineSummary.totalCupsSold} gelas)</span>
                <span className="text-emerald-300">
                  +{formatIdr(lastOfflineSummary.totalRevenueIdr)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => controller.dismissOfflineSummary()}
              className="touch-target mt-4 w-full rounded-xl bg-emerald-500 py-3 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              Ambil Cuan!
            </button>
          </div>
        </div>
      )}

      {/* 5. Save & Transfer Modal (ST1: PC <-> HP + manual textarea fallback + confirmed Reset) */}
      {state.activeModal === 'SAVE_TRANSFER' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-modal-title"
          className="ui-interactive fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-3"
        >
          <div className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 id="save-modal-title" className="text-base font-bold text-amber-300">
                Simpan &amp; Transfer Progres (PC ↔ HP)
              </h2>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  setImportError(null);
                  controller.dispatch({ type: 'CLOSE_MODAL' });
                }}
                aria-label="Tutup modal save"
                className="touch-target rounded-xl bg-slate-800 px-3 text-sm font-bold text-slate-200"
              >
                ✕
              </button>
            </div>

            <p className="mt-1.5 text-xs text-slate-300">
              Progres tersimpan lokal di browser ini. Pada Safari iOS, salin kode{' '}
              <code className="font-mono text-amber-300">ST1:</code> untuk cadangan jangka panjang.
            </p>

            {/* Export section */}
            <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-3">
              <button
                type="button"
                onClick={() => void handleGenerateAndCopy()}
                className="touch-target w-full rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
              >
                Buat &amp; Salin Kode Save (ST1:)
              </button>

              {(showManualCopyBox || exportCode) && (
                <textarea
                  readOnly
                  value={exportCode}
                  aria-label="Kode save ST1 untuk disalin manual"
                  onFocus={(e) => e.currentTarget.select()}
                  className="mt-2 h-20 w-full rounded-xl border border-slate-700 bg-slate-900 p-2 font-mono text-[11px] text-amber-200"
                />
              )}
            </div>

            {/* Import section */}
            <div className="mt-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-3">
              <label htmlFor="st1-import-input" className="block text-xs font-bold text-slate-200">
                Tempel Kode Save (ST1:)
              </label>
              <textarea
                id="st1-import-input"
                value={importInput}
                onChange={(e) => setImportInput(e.target.value)}
                placeholder="Tempel kode ST1:... dari perangkat lain"
                className="mt-1.5 h-20 w-full rounded-xl border border-slate-700 bg-slate-900 p-2 font-mono text-xs text-slate-100"
              />
              {importError && <p className="mt-1 text-xs font-semibold text-rose-400">{importError}</p>}
              <button
                type="button"
                onClick={handleImportCode}
                className="touch-target mt-2 w-full rounded-xl bg-sky-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-sky-400"
              >
                Muat Kode Save
              </button>
            </div>

            {/* Confirmed Reset Game */}
            <div className="mt-4 border-t border-slate-800 pt-3">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="touch-target w-full rounded-xl border border-rose-500/50 bg-rose-950/40 py-2 text-xs font-bold text-rose-300 hover:bg-rose-950"
                >
                  Reset Permainan dari Awal
                </button>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      controller.resetGame();
                      setConfirmReset(false);
                      showToast('Game direset ke Hari 1.', 'warn');
                    }}
                    className="touch-target flex-1 rounded-xl bg-rose-600 py-2 text-xs font-extrabold text-white"
                  >
                    Ya, Hapus &amp; Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="touch-target flex-1 rounded-xl bg-slate-800 py-2 text-xs font-bold text-slate-200"
                  >
                    Batal
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
