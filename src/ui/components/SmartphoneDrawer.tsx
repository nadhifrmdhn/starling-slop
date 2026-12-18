import React, { useState } from 'react';
import type { ZoneId } from '@contracts/types';
import {
  BALANCE_CONFIG,
  INCIDENTS_CONFIG,
  LOAN_CATALOG,
  RUSH_ZONES,
  UNIT_SPECS,
  getPhaseRank,
} from '@data/config';
import type { GameController } from '@runtime/gameController';
import { DISTRICT_MAP } from '@sim/navGrid';
import { getPlayerUnit } from '@sim/simulation';
import { formatIdr, useHudStore } from '../store/hudStore';

export interface SmartphoneDrawerProps {
  controller: GameController;
}

type PhoneTab = 'STOK' | 'ARMADA' | 'PINJAMAN' | 'RUKO' | 'DUKUNGAN';

const TABS: Array<{ id: PhoneTab; label: string }> = [
  { id: 'STOK', label: 'Stok' },
  { id: 'ARMADA', label: 'Armada' },
  { id: 'PINJAMAN', label: 'Pinjaman' },
  { id: 'RUKO', label: 'Ruko' },
  { id: 'DUKUNGAN', label: 'Dukungan' },
];

export function SmartphoneDrawer({ controller }: SmartphoneDrawerProps): React.JSX.Element | null {
  const snapshot = useHudStore((s) => s.snapshot);
  const showToast = useHudStore((s) => s.showToast);
  const [activeTab, setActiveTab] = useState<PhoneTab>('STOK');
  const [debugFallbackText, setDebugFallbackText] = useState<string | null>(null);

  if (!snapshot || snapshot.state.activeModal !== 'PHONE_UI') {
    return null;
  }

  const { state } = snapshot;
  const player = getPlayerUnit(state);
  const riders = state.units.filter((u) => u.kind === 'EBIKE_RIDER');
  const shop = state.units.find((u) => u.kind === 'SHOP_COUNTER');
  const phaseRank = getPhaseRank(state.phase);
  const nextRiderCost = BALANCE_CONFIG.RIDER_HIRE_COSTS_IDR[riders.length];

  const saweriaUrl =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SAWERIA_URL) ||
    'https://saweria.co/example-starling-dev';
  const trakteerUrl =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_TRAKTEER_URL) ||
    'https://trakteer.id/example-starling-dev';
  const playtestUrl = controller.buildPlaytestFormUrl();

  const handleExternalClick = (): void => {
    controller.flushNow();
  };

  const handleCopyDebug = async (): Promise<void> => {
    const json = JSON.stringify(controller.buildDebugSnapshot(), null, 2);
    try {
      await navigator.clipboard.writeText(json);
      showToast('Laporan debug berhasil disalin!', 'success');
      setDebugFallbackText(null);
    } catch {
      setDebugFallbackText(json);
      showToast('Clipboard diblokir — salin manual dari kotak teks di bawah.', 'warn');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Smartphone Manajemen Bisnis Kopi"
      className="ui-interactive fixed inset-0 z-30 flex items-end justify-center bg-slate-950/60 p-2 sm:items-center sm:p-4"
    >
      <div className="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div>
            <h2 className="text-sm font-bold text-amber-300">KopiOS · Smartphone Bisnis</h2>
            <p className="text-xs text-slate-400 tabular-nums">
              Kas: <span className="font-semibold text-white">{formatIdr(state.cashIdr)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => controller.dispatch({ type: 'CLOSE_MODAL' })}
            aria-label="Tutup Smartphone"
            className="touch-target rounded-xl bg-slate-800 px-3 text-sm font-bold text-slate-200 hover:bg-slate-700"
          >
            ✕
          </button>
        </div>

        {/* Horizontal Tab Strip (safe on 360px Portrait) */}
        <div
          role="tablist"
          aria-label="Menu Smartphone"
          className="flex gap-1 overflow-x-auto border-b border-slate-800 bg-slate-950/60 px-2 py-1.5"
        >
          {TABS.map((tab) => {
            const isSelected = activeTab === tab.id;
            const badge =
              (tab.id === 'STOK' && state.pendingIncidentId !== null) ||
              (tab.id === 'PINJAMAN' && state.isSealed);
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.id)}
                className={`touch-target relative shrink-0 rounded-xl px-3 py-2 text-xs font-bold transition ${
                  isSelected
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {tab.label}
                {badge && (
                  <span className="ml-1 inline-block h-2 w-2 rounded-full bg-rose-500 align-middle" />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
          {activeTab === 'STOK' && (
            <>
              {state.pendingIncidentId !== null && (
                <div className="rounded-2xl border border-amber-400/60 bg-amber-500/15 p-3">
                  <div className="font-bold text-amber-300">
                    Notifikasi Antre: {INCIDENTS_CONFIG[state.pendingIncidentId].title}
                  </div>
                  <p className="mt-1 text-slate-200">
                    {INCIDENTS_CONFIG[state.pendingIncidentId].description}
                  </p>
                  <button
                    type="button"
                    onClick={() => controller.dispatch({ type: 'OPEN_MODAL', modal: 'EVENT_MODAL' })}
                    className="touch-target mt-2 w-full rounded-xl bg-amber-500 px-3 py-2 font-bold text-slate-950"
                  >
                    Tangani Sekarang
                  </button>
                </div>
              )}

              <div className="space-y-2">
                {state.units.map((unit) => (
                  <div
                    key={unit.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-800/50 px-3 py-2.5"
                  >
                    <div>
                      <div className="font-semibold text-white">{UNIT_SPECS[unit.kind].label}</div>
                      <div className="text-[11px] text-slate-400">
                        Lokasi: {DISTRICT_MAP.zones[unit.zoneId].label}
                      </div>
                    </div>
                    <div className="text-right font-bold tabular-nums">
                      <span className={unit.stockCups <= 5 ? 'text-rose-400' : 'text-emerald-300'}>
                        {unit.stockCups}/{unit.maxStockCups}
                      </span>{' '}
                      gelas
                    </div>
                  </div>
                ))}
              </div>

              {phaseRank >= 2 ? (
                <button
                  type="button"
                  onClick={() => {
                    controller.dispatch({ type: 'RESTOCK_ALL_UNITS' });
                    showToast('Restok Semua dijalankan sesuai kas tersedia.', 'success');
                  }}
                  className="touch-target w-full rounded-xl bg-sky-500 py-3 font-bold text-slate-950 hover:bg-sky-400"
                >
                  Restok Semua Unit (1 Ketuk)
                </button>
              ) : (
                <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-slate-300">
                  Di Fase 1, isi ulang stok dilakukan di <strong>Agen Grosir</strong>. Fitur{' '}
                  <strong>Restok Semua</strong> terbuka otomatis setelah upgrade ke Sepeda Listrik (Fase 2).
                </p>
              )}
            </>
          )}

          {activeTab === 'ARMADA' && (
            <>
              <div className="rounded-2xl border border-slate-800 bg-slate-800/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">Sepeda Listrik Kopi (Fase 2)</span>
                  <span className="font-bold text-amber-300 tabular-nums">
                    {formatIdr(BALANCE_CONFIG.EBIKE_UPGRADE_COST_IDR)}
                  </span>
                </div>
                <p className="mt-1 text-slate-300">
                  Kapasitas 50 gelas, jual Rp 8.000/gelas, gerak lebih cepat, dan membuka armada rider + Restok Semua.
                </p>
                {player.kind === 'STARLING_BIKE' ? (
                  <button
                    type="button"
                    disabled={state.cashIdr < BALANCE_CONFIG.EBIKE_UPGRADE_COST_IDR}
                    onClick={() => {
                      controller.dispatch({ type: 'UPGRADE_EBIKE' });
                      showToast('Selamat! Masuk Fase 2: Armada Sepeda Listrik!', 'success');
                    }}
                    className="touch-target mt-2.5 w-full rounded-xl bg-amber-500 py-2.5 font-bold text-slate-950 disabled:bg-slate-700 disabled:text-slate-400"
                  >
                    Upgrade ke Sepeda Listrik
                  </button>
                ) : (
                  <div className="mt-2 inline-block rounded-lg bg-emerald-500/20 px-2.5 py-1 font-semibold text-emerald-300">
                    ✓ Sudah Terpasang
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-800/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">
                    Armada Rider ({riders.length}/{BALANCE_CONFIG.MAX_RIDERS})
                  </span>
                  {nextRiderCost !== undefined && (
                    <span className="font-bold text-amber-300 tabular-nums">
                      {formatIdr(nextRiderCost)}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-slate-300">
                  Biaya harian Rp 15.000/rider. Jualan otomatis di titik ramai pilihan Anda.
                </p>

                {phaseRank >= 2 && nextRiderCost !== undefined && (
                  <button
                    type="button"
                    disabled={state.cashIdr < nextRiderCost}
                    onClick={() => {
                      const defaultZone: ZoneId = RUSH_ZONES[riders.length % RUSH_ZONES.length] ?? 'OFFICE_LOBBY';
                      controller.dispatch({ type: 'HIRE_RIDER', zoneId: defaultZone });
                      showToast('Rider baru direkrut! Jangan lupa Restok Semua.', 'success');
                    }}
                    className="touch-target mt-2.5 w-full rounded-xl bg-emerald-500 py-2.5 font-bold text-slate-950 disabled:bg-slate-700 disabled:text-slate-400"
                  >
                    Rekrut Rider #{riders.length + 1} ({formatIdr(nextRiderCost)})
                  </button>
                )}

                {riders.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {riders.map((rider, idx) => (
                      <div
                        key={rider.id}
                        className="rounded-xl border border-slate-700/70 bg-slate-900/70 p-2.5"
                      >
                        <div className="mb-2 flex items-center justify-between font-semibold">
                          <span>Rider #{idx + 1}</span>
                          <span className="text-slate-400 tabular-nums">
                            Stok {rider.stockCups}/{rider.maxStockCups}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {RUSH_ZONES.map((z) => (
                            <button
                              key={z}
                              type="button"
                              onClick={() =>
                                controller.dispatch({
                                  type: 'ASSIGN_RIDER_ZONE',
                                  unitId: rider.id,
                                  zoneId: z,
                                })
                              }
                              className={`touch-target rounded-lg px-2 py-1.5 text-[11px] font-semibold ${
                                rider.zoneId === z
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                              }`}
                            >
                              {DISTRICT_MAP.zones[z].label.split(' ')[0]}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'PINJAMAN' && (
            <>
              {state.isSealed && (
                <div className="rounded-2xl border border-rose-500 bg-rose-950/70 p-3">
                  <div className="font-bold text-rose-200">
                    Segel Operasional Sementara ({state.sealedTier === 'SHOP' ? 'Ruko' : 'Armada Rider'})
                  </div>
                  <p className="mt-1 text-rose-100/90">
                    Semua upgrade tetap aman &amp; bunga dibekukan. Bayar biaya tebusan untuk membuka kembali operasional penuh.
                  </p>
                  <button
                    type="button"
                    disabled={state.cashIdr < state.reclaimFeeIdr}
                    onClick={() => {
                      controller.dispatch({ type: 'PAY_RECLAIM_FEE' });
                      showToast('Segel terbuka! Operasional pulih 100%!', 'success');
                    }}
                    className="touch-target mt-2.5 w-full rounded-xl bg-amber-500 py-2.5 font-bold text-slate-950 disabled:bg-slate-700 disabled:text-slate-400"
                  >
                    Tebus Segel ({formatIdr(state.reclaimFeeIdr)})
                  </button>
                </div>
              )}

              {state.loans.length > 0 && (
                <div className="space-y-2">
                  <div className="font-bold text-slate-200">Cicilan Aktif</div>
                  {state.loans.map((loan) => (
                    <div
                      key={loan.id}
                      className="rounded-xl border border-slate-700 bg-slate-800/60 p-3"
                    >
                      <div className="flex justify-between font-bold">
                        <span>{LOAN_CATALOG[loan.kind].label}</span>
                        <span className="text-amber-300 tabular-nums">
                          Sisa {formatIdr(loan.remainingIdr)}
                        </span>
                      </div>
                      <div className="mt-1 text-slate-400 tabular-nums">
                        Cicilan harian: {formatIdr(loan.dailyInstallmentIdr)} · Telat: {loan.overdueDays} hari
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {(['KASBON_PINJOL', 'KREDIT_UMKM'] as const).map((kind) => {
                const spec = LOAN_CATALOG[kind];
                const unlocked = phaseRank >= getPhaseRank(spec.minPhase);
                const alreadyActive = state.loans.some((l) => l.kind === kind);
                return (
                  <div
                    key={kind}
                    className="rounded-2xl border border-slate-800 bg-slate-800/50 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{spec.label}</span>
                      <span className="font-bold text-emerald-300 tabular-nums">
                        +{formatIdr(spec.principalIdr)}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-300 tabular-nums">
                      Total kembali {formatIdr(spec.totalRepayIdr)} ({formatIdr(spec.dailyInstallmentIdr)}/hari × {spec.termDays} hari).
                    </p>
                    <button
                      type="button"
                      disabled={!unlocked || alreadyActive}
                      onClick={() => {
                        controller.dispatch({ type: 'TAKE_LOAN', kind });
                        showToast(`Dana ${spec.label} cair!`, 'info');
                      }}
                      className="touch-target mt-2 w-full rounded-xl bg-sky-500 py-2.5 font-bold text-slate-950 disabled:bg-slate-700 disabled:text-slate-400"
                    >
                      {!unlocked
                        ? 'Terbuka di Fase 2'
                        : alreadyActive
                          ? 'Sedang Aktif'
                          : 'Ajukan Pinjaman'}
                    </button>
                  </div>
                );
              })}
            </>
          )}

          {activeTab === 'RUKO' && (
            <>
              <div className="rounded-2xl border border-slate-800 bg-slate-800/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">Sewa Ruko Coffeeshop (Fase 3)</span>
                  <span className="font-bold text-amber-300 tabular-nums">
                    {formatIdr(BALANCE_CONFIG.SHOPHOUSE_RENT_COST_IDR)}
                  </span>
                </div>
                <p className="mt-1 text-slate-300">
                  Kedai 1 lantai tahan hujan, kapasitas 120 gelas, jual Rp 14.000/gelas (biaya harian Rp 45.000).
                </p>
                {!shop ? (
                  <button
                    type="button"
                    disabled={phaseRank < 2 || state.cashIdr < BALANCE_CONFIG.SHOPHOUSE_RENT_COST_IDR}
                    onClick={() => {
                      controller.dispatch({ type: 'RENT_SHOPHOUSE' });
                      showToast('Selamat! Ruko Coffeeshop resmi dibuka!', 'success');
                    }}
                    className="touch-target mt-2.5 w-full rounded-xl bg-amber-500 py-2.5 font-bold text-slate-950 disabled:bg-slate-700 disabled:text-slate-400"
                  >
                    {phaseRank < 2 ? 'Upgrade ke Fase 2 dulu' : 'Sewa Ruko Sekarang'}
                  </button>
                ) : (
                  <div className="mt-2 inline-block rounded-lg bg-emerald-500/20 px-2.5 py-1 font-semibold text-emerald-300">
                    ✓ Ruko Aktif (Stok {shop.stockCups}/{shop.maxStockCups})
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-800/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">Upgrade Mesin Espresso</span>
                  <span className="font-bold text-amber-300 tabular-nums">
                    {formatIdr(BALANCE_CONFIG.ESPRESSO_UPGRADE_COST_IDR)}
                  </span>
                </div>
                <p className="mt-1 text-slate-300">
                  Harga naik ke Rp 22.000/gelas &amp; layanan naik ke 11 gelas/menit!
                </p>
                {shop?.equipmentTier === 'ESPRESSO' ? (
                  <div className="mt-2 inline-block rounded-lg bg-emerald-500/20 px-2.5 py-1 font-semibold text-emerald-300">
                    ✓ Mesin Espresso Terpasang
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!shop || state.cashIdr < BALANCE_CONFIG.ESPRESSO_UPGRADE_COST_IDR}
                    onClick={() => {
                      controller.dispatch({ type: 'UPGRADE_ESPRESSO' });
                      showToast('Mesin Espresso terpasang!', 'success');
                    }}
                    className="touch-target mt-2.5 w-full rounded-xl bg-amber-500 py-2.5 font-bold text-slate-950 disabled:bg-slate-700 disabled:text-slate-400"
                  >
                    Pasang Mesin Espresso
                  </button>
                )}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-800/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">Etalase Camilan</span>
                  <span className="font-bold text-amber-300 tabular-nums">
                    {formatIdr(BALANCE_CONFIG.SNACK_DISPLAY_COST_IDR)}
                  </span>
                </div>
                <p className="mt-1 text-slate-300">
                  Menambah +Rp 4.000 di setiap gelas yang terjual di ruko!
                </p>
                {shop?.hasSnackDisplay ? (
                  <div className="mt-2 inline-block rounded-lg bg-emerald-500/20 px-2.5 py-1 font-semibold text-emerald-300">
                    ✓ Etalase Camilan Terpasang
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!shop || state.cashIdr < BALANCE_CONFIG.SNACK_DISPLAY_COST_IDR}
                    onClick={() => {
                      controller.dispatch({ type: 'BUY_SNACK_DISPLAY' });
                      showToast('Etalase Camilan terpasang! +Rp 4.000/gelas!', 'success');
                    }}
                    className="touch-target mt-2.5 w-full rounded-xl bg-emerald-500 py-2.5 font-bold text-slate-950 disabled:bg-slate-700 disabled:text-slate-400"
                  >
                    Pasang Etalase Camilan
                  </button>
                )}
              </div>
            </>
          )}

          {activeTab === 'DUKUNGAN' && (
            <div className="space-y-2.5">
              <p className="text-slate-300">
                Game ini 100% gratis tanpa akun &amp; tanpa pay-to-win. Progres otomatis tersimpan sebelum membuka tautan eksternal.
              </p>

              <a
                href={saweriaUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleExternalClick}
                className="touch-target flex w-full items-center justify-center rounded-xl bg-amber-500 py-3 font-bold text-slate-950 hover:bg-amber-400"
              >
                Traktir Kopi via Saweria ↗
              </a>

              <a
                href={trakteerUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleExternalClick}
                className="touch-target flex w-full items-center justify-center rounded-xl bg-rose-500 py-3 font-bold text-white hover:bg-rose-400"
              >
                Dukung via Trakteer ↗
              </a>

              <a
                href={playtestUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleExternalClick}
                className="touch-target flex w-full items-center justify-center rounded-xl bg-sky-500 py-3 font-bold text-slate-950 hover:bg-sky-400"
              >
                Kirim Laporan Playtest ↗
              </a>

              <button
                type="button"
                onClick={() => void handleCopyDebug()}
                className="touch-target w-full rounded-xl bg-slate-800 py-2.5 font-semibold text-slate-200 hover:bg-slate-700"
              >
                Salin Laporan Debug
              </button>

              {debugFallbackText && (
                <textarea
                  readOnly
                  value={debugFallbackText}
                  aria-label="Laporan debug manual"
                  className="h-24 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 font-mono text-[11px] text-slate-200"
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
