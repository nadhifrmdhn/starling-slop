import React, { Component, type ErrorInfo, type ReactNode, useState } from 'react';
import { BALANCE_CONFIG, getMinRestockCostIdr } from '@data/config';
import type { GameController } from '@runtime/gameController';
import { DEFAULT_NAV_GRID, DISTRICT_MAP, getZoneAtWorld } from '@sim/navGrid';
import { getPlayerUnit } from '@sim/simulation';
import { BrewMiniGameOverlay } from './components/BrewMiniGameOverlay';
import { DebugPanel } from './components/DebugPanel';
import { Modals } from './components/Modals';
import { SmartphoneDrawer } from './components/SmartphoneDrawer';
import { TopHud } from './components/TopHud';
import { formatIdr, useHudStore } from './store/hudStore';

export interface AppProps {
  controller: GameController;
  onToggleDebugGrid: (visible: boolean) => void;
  onSimulateContextLost: () => void;
}

interface ErrorBoundaryProps {
  controller: GameController;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  debugPayload: string;
  showFallbackTextarea: boolean;
  copied: boolean;
}

class UiErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      debugPayload: '',
      showFallbackTextarea: false,
      copied: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error.message || 'Terjadi kesalahan antarmuka.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.controller.flushNow();
    const debugObj = {
      ...this.props.controller.buildDebugSnapshot(),
      uiError: error.message,
      componentStack: info.componentStack?.slice(0, 400) ?? '',
    };
    this.setState({ debugPayload: JSON.stringify(debugObj, null, 2) });
  }

  private handleCopyDebug = async (): Promise<void> => {
    const text =
      this.state.debugPayload || JSON.stringify(this.props.controller.buildDebugSnapshot(), null, 2);
    try {
      await navigator.clipboard.writeText(text);
      this.setState({ copied: true });
    } catch {
      this.setState({ debugPayload: text, showFallbackTextarea: true });
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alertdialog"
        aria-modal="true"
        className="ui-interactive fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 text-slate-100"
      >
        <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
          <h1 className="text-lg font-bold text-amber-400">Terjadi Kendala Antarmuka</h1>
          <p className="mt-2 text-sm text-slate-300">
            {this.state.errorMessage} Progres terakhir sudah diamankan secara lokal.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="touch-target rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={() => {
                if (this.props.controller.restoreBackup()) {
                  this.setState({ hasError: false });
                } else {
                  window.location.reload();
                }
              }}
              className="touch-target rounded-xl bg-slate-700 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-600"
            >
              Pulihkan Backup
            </button>
            <button
              type="button"
              onClick={() => void this.handleCopyDebug()}
              className="touch-target rounded-xl bg-slate-700 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-600"
            >
              {this.state.copied ? 'Laporan Tersalin' : 'Salin Laporan Debug'}
            </button>
          </div>
          {this.state.showFallbackTextarea && (
            <textarea
              readOnly
              value={this.state.debugPayload}
              aria-label="Salin laporan debug secara manual"
              className="mt-3 h-28 w-full rounded-lg border border-slate-600 bg-slate-950 p-2 font-mono text-xs text-slate-200"
            />
          )}
        </div>
      </div>
    );
  }
}

function getOnboardingHint(
  phase: string,
  totalCupsSold: number,
  restockCount: number,
  stockCups: number,
  cashIdr: number,
  isInSupplier: boolean,
): string | null {
  if (totalCupsSold === 0) {
    return 'Ketuk area Lobi Kantor (lingkaran hijau) untuk ngetem & mulai jualan kopi otomatis!';
  }
  if (stockCups <= 8 && !isInSupplier) {
    return 'Stok gelas menipis! Ketuk Agen Grosir (bangunan biru di kiri bawah) untuk isi ulang.';
  }
  if (restockCount === 0 && isInSupplier) {
    return 'Tekan tombol Isi Ulang di kiri bawah untuk membeli stok kopi grosir.';
  }
  if (phase === 'PHASE_1_STARLING' && cashIdr >= BALANCE_CONFIG.EBIKE_UPGRADE_COST_IDR) {
    return 'Modal cukup! Buka ikon Smartphone di pojok kanan bawah untuk upgrade ke Sepeda Listrik.';
  }
  return null;
}

export function App({
  controller,
  onToggleDebugGrid,
  onSimulateContextLost,
}: AppProps): React.JSX.Element | null {
  const snapshot = useHudStore((s) => s.snapshot);
  const toast = useHudStore((s) => s.toast);
  const isWebView = useHudStore((s) => s.isWebView);
  const dismissedWebViewBanner = useHudStore((s) => s.dismissedWebViewBanner);
  const dismissedMultiTabBanner = useHudStore((s) => s.dismissedMultiTabBanner);
  const dismissWebViewBanner = useHudStore((s) => s.dismissWebViewBanner);
  const dismissMultiTabBanner = useHudStore((s) => s.dismissMultiTabBanner);
  const showToast = useHudStore((s) => s.showToast);

  const [showRawFutureSave, setShowRawFutureSave] = useState(false);

  if (!snapshot) {
    return null;
  }

  const { state } = snapshot;
  const player = getPlayerUnit(state);
  const exactZone = getZoneAtWorld(player.pos, DEFAULT_NAV_GRID);
  const isInSupplier = exactZone === 'WHOLESALE_SUPPLIER';
  const minRestockCost = getMinRestockCostIdr(player.kind);
  const canEmergencyConsignment = isInSupplier && state.cashIdr < minRestockCost && player.stockCups === 0;
  const canNormalRestock = isInSupplier && player.stockCups < player.maxStockCups && state.cashIdr >= 2_000;

  const shop = state.units.find((u) => u.kind === 'SHOP_COUNTER');
  const brewUnit =
    exactZone === 'SHOPHOUSE_INTERIOR' && shop && !(state.isSealed && state.sealedTier === 'SHOP') && shop.stockCups > 0
      ? shop
      : player;
  const brewCooldownLeft = Math.max(0, Math.ceil(state.brewCooldownUntilSec - state.gameTimeSec));
  const canManualBrew =
    state.activeModal === null && brewCooldownLeft === 0 && brewUnit.stockCups > 0;

  const onboardingHint = getOnboardingHint(
    state.phase,
    state.stats.totalCupsSold,
    state.stats.restockCount,
    player.stockCups,
    state.cashIdr,
    isInSupplier,
  );

  const hasPhoneBadge = state.pendingIncidentId !== null || state.isSealed;

  return (
    <UiErrorBoundary controller={controller}>
      <div className="relative flex h-full w-full flex-col justify-between">
        {/* Top HUD & Non-Destructive Status Banners */}
        <div className="flex flex-col gap-1.5">
          <TopHud controller={controller} />

          <div className="mx-auto flex w-full max-w-2xl flex-col gap-1.5 px-2">
            {isWebView && !dismissedWebViewBanner && (
              <div className="ui-interactive flex items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-slate-900/90 px-3 py-2 text-xs text-amber-100 shadow-lg backdrop-blur">
                <span>Buka di Chrome/Safari agar save lokal tersimpan permanen.</span>
                <button
                  type="button"
                  onClick={dismissWebViewBanner}
                  aria-label="Tutup pemberitahuan WebView"
                  className="touch-target rounded-lg px-2 text-amber-300 hover:bg-slate-800"
                >
                  ✕
                </button>
              </div>
            )}

            {snapshot.hasMultiTabConflict && !dismissedMultiTabBanner && (
              <div className="ui-interactive flex items-center justify-between gap-2 rounded-xl border border-sky-400/50 bg-slate-900/90 px-3 py-2 text-xs text-sky-100 shadow-lg backdrop-blur">
                <span>Tab lain baru menyimpan progres. Muat ulang agar data sinkron.</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="touch-target rounded-lg bg-sky-500 px-2.5 py-1 font-semibold text-slate-950"
                  >
                    Muat Ulang
                  </button>
                  <button
                    type="button"
                    onClick={dismissMultiTabBanner}
                    aria-label="Tutup pemberitahuan multi-tab"
                    className="touch-target rounded-lg px-2 text-sky-300"
                  >
                    ✕
                  </button>
                </div>
              </div>
            )}

            {snapshot.isMemoryFallback && (
              <div className="ui-interactive rounded-xl border border-orange-400/50 bg-slate-900/90 px-3 py-1.5 text-xs text-orange-100 shadow">
                Mode privat / penyimpanan terbatas aktif — gunakan tombol Save untuk menyalin kode backup <code className="font-mono text-amber-300">ST1:</code>.
              </div>
            )}

            {snapshot.isFutureVersionLocked && (
              <div className="ui-interactive flex flex-col gap-2 rounded-xl border border-rose-400/60 bg-slate-900/95 px-3 py-2 text-xs text-rose-100 shadow">
                <div className="flex items-center justify-between gap-2">
                  <span>Save dari versi lebih baru terdeteksi. Auto-save dikunci agar data tidak tertimpa.</span>
                  <button
                    type="button"
                    onClick={() => setShowRawFutureSave((v) => !v)}
                    className="touch-target rounded-lg bg-rose-500 px-2.5 py-1 font-semibold text-white"
                  >
                    {showRawFutureSave ? 'Sembunyikan' : 'Lihat Save Mentah'}
                  </button>
                </div>
                {showRawFutureSave && snapshot.rawFutureSaveJson && (
                  <textarea
                    readOnly
                    value={snapshot.rawFutureSaveJson}
                    aria-label="Save JSON mentah versi baru"
                    className="h-20 w-full rounded bg-slate-950 p-1.5 font-mono text-[11px] text-slate-200"
                  />
                )}
              </div>
            )}

            {onboardingHint && state.activeModal === null && !state.activeAlert && (
              <div className="ui-interactive self-center rounded-full border border-emerald-400/50 bg-slate-900/85 px-3.5 py-1.5 text-center text-xs font-medium text-emerald-100 shadow-lg backdrop-blur">
                {onboardingHint}
              </div>
            )}
          </div>
        </div>

        {/* Toast Notification */}
        {toast && (
          <div className="pointer-events-none fixed inset-x-0 bottom-24 z-30 flex justify-center px-4">
            <div
              className={`rounded-full px-4 py-2 text-xs font-semibold shadow-xl backdrop-blur ${
                toast.tone === 'warn'
                  ? 'bg-rose-600/95 text-white'
                  : toast.tone === 'success'
                    ? 'bg-emerald-600/95 text-white'
                    : 'bg-slate-900/90 text-amber-100 border border-slate-700'
              }`}
            >
              {toast.message}
            </div>
          </div>
        )}

        {/* Bottom Interactive Controls (Left contextual action pills + Right floating Smartphone) */}
        <div className="hud-safe-bottom flex items-end justify-between gap-2">
          <div className="flex flex-wrap items-end gap-2">
            {/* Manual Brew 1-Thumb Trigger */}
            <button
              type="button"
              disabled={!canManualBrew}
              onClick={() => controller.dispatch({ type: 'START_BREW_MINIGAME' })}
              className={`ui-interactive touch-target flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-xs font-bold shadow-lg transition active:scale-95 ${
                canManualBrew
                  ? 'border-amber-300/70 bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'border-slate-700 bg-slate-900/80 text-slate-400'
              }`}
            >
              <span aria-hidden="true" className="text-base">
                ☕
              </span>
              <span>
                {brewCooldownLeft > 0
                  ? `Racik (${brewCooldownLeft}d)`
                  : brewUnit.stockCups <= 0
                    ? 'Stok Habis'
                    : 'Racik +40%'}
              </span>
            </button>

            {/* Restock or Emergency Consignment when at Wholesale Supplier */}
            {canEmergencyConsignment && (
              <button
                type="button"
                onClick={() => {
                  controller.dispatch({ type: 'RESTOCK_PLAYER', emergencyConsignment: true });
                  showToast('Konsinyasi Darurat +10 gelas (potongan 40% saat terjual)', 'success');
                }}
                className="ui-interactive touch-target rounded-2xl border border-emerald-300 bg-emerald-500 px-3.5 py-2.5 text-xs font-bold text-slate-950 shadow-lg hover:bg-emerald-400 active:scale-95"
              >
                Konsinyasi Darurat (+10 Gelas Gratis)
              </button>
            )}

            {canNormalRestock && !canEmergencyConsignment && (
              <button
                type="button"
                onClick={() => {
                  controller.dispatch({ type: 'RESTOCK_PLAYER' });
                  showToast('Stok gelas berhasil diisi ulang!', 'success');
                }}
                className="ui-interactive touch-target rounded-2xl border border-sky-300 bg-sky-500 px-3.5 py-2.5 text-xs font-bold text-slate-950 shadow-lg hover:bg-sky-400 active:scale-95"
              >
                Isi Ulang Grosir
              </button>
            )}

            {/* Quick Move to Wholesale Supplier shortcut when stock is 0 in Phase 1 */}
            {player.stockCups === 0 && !isInSupplier && state.activeModal === null && (
              <button
                type="button"
                onClick={() => {
                  const cell = DISTRICT_MAP.zones.WHOLESALE_SUPPLIER.serviceCell;
                  controller.dispatch({ type: 'MOVE_TO_CELL', col: cell.col, row: cell.row });
                  showToast('Menuju Agen Grosir...', 'info');
                }}
                className="ui-interactive touch-target rounded-2xl border border-sky-400/70 bg-slate-900/90 px-3.5 py-2.5 text-xs font-bold text-sky-200 shadow-lg hover:bg-slate-800 active:scale-95"
              >
                Ke Agen Grosir →
              </button>
            )}

            {/* Sealed Business Quick Reminder */}
            {state.isSealed && (
              <button
                type="button"
                onClick={() => controller.dispatch({ type: 'OPEN_MODAL', modal: 'PHONE_UI' })}
                className="ui-interactive touch-target rounded-2xl border border-rose-400 bg-rose-600/95 px-3.5 py-2.5 text-xs font-bold text-white shadow-lg hover:bg-rose-500 active:scale-95"
              >
                Disegel · Tebus {formatIdr(state.reclaimFeeIdr)}
              </button>
            )}
          </div>

          {/* Floating Smartphone Trigger */}
          <button
            type="button"
            onClick={() =>
              controller.dispatch({
                type: state.activeModal === 'PHONE_UI' ? 'CLOSE_MODAL' : 'OPEN_MODAL',
                modal: 'PHONE_UI',
              })
            }
            aria-label="Buka Smartphone Bisnis"
            className="ui-interactive touch-target relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-amber-300/80 bg-slate-900/95 text-2xl shadow-2xl transition hover:bg-slate-800 active:scale-95"
          >
            <span aria-hidden="true">📱</span>
            {hasPhoneBadge && (
              <span
                aria-label="Ada notifikasi penting"
                className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow"
              >
                !
              </span>
            )}
          </button>
        </div>

        {/* Active Overlays, Drawers & Modals */}
        <Modals controller={controller} />
        <BrewMiniGameOverlay controller={controller} />
        <SmartphoneDrawer controller={controller} />
        {snapshot.debugEnabled && (
          <DebugPanel
            controller={controller}
            onToggleDebugGrid={onToggleDebugGrid}
            onSimulateContextLost={onSimulateContextLost}
          />
        )}
      </div>
    </UiErrorBoundary>
  );
}
