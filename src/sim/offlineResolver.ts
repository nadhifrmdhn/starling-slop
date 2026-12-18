import type { GameState, OfflineSummary, OfflineUnitSummary, SalesUnit } from '@contracts/types';
import {
  BALANCE_CONFIG,
  getUnitBaseCupsPerMin,
  getUnitSellPriceIdr,
} from '@data/config';
import { isUnitSealed } from './simulation';

export interface OfflineResolutionResult {
  state: GameState;
  summary: OfflineSummary;
}

function cloneForOffline(state: GameState): GameState {
  return {
    ...state,
    units: state.units.map((u) => ({
      ...u,
      pos: { x: u.pos.x, z: u.pos.z },
      path: u.path.map((c) => ({ col: c.col, row: c.row })),
    })),
    loans: state.loans.map((l) => ({ ...l })),
    activeAlert: state.activeAlert ? { ...state.activeAlert } : null,
    activeEffects: state.activeEffects.map((e) => ({ ...e })),
    stats: { ...state.stats },
  };
}

function computeUnitOfflineRevenue(unit: SalesUnit, cupsToSell: number): number {
  if (cupsToSell <= 0) {
    return 0;
  }

  const basePrice = getUnitSellPriceIdr(unit.kind, unit.equipmentTier, unit.hasSnackDisplay);
  const consignmentAvailable = Math.max(0, Math.floor(unit.consignmentCups ?? 0));
  const consignmentSold = Math.min(cupsToSell, consignmentAvailable);
  const regularSold = cupsToSell - consignmentSold;

  const consignmentUnitPrice = Math.floor(basePrice * (1 - BALANCE_CONFIG.CONSIGNMENT_AGENT_CUT));
  const revenue = regularSold * basePrice + consignmentSold * consignmentUnitPrice;

  unit.stockCups = Math.max(0, unit.stockCups - cupsToSell);
  if (consignmentSold > 0) {
    unit.consignmentCups = consignmentAvailable - consignmentSold;
  }

  return Math.max(0, Math.floor(revenue));
}

export function simulateOffline(
  inputState: GameState,
  rawElapsedSec: number,
): OfflineResolutionResult {
  const state = cloneForOffline(inputState);
  const safeRaw = Number.isFinite(rawElapsedSec) ? rawElapsedSec : 0;
  const clampedElapsedSec = Math.max(0, Math.min(safeRaw, BALANCE_CONFIG.MAX_OFFLINE_SEC));
  const wasCapped = safeRaw > BALANCE_CONFIG.MAX_OFFLINE_SEC;

  const elapsedMinutes = clampedElapsedSec / 60;
  const perUnit: OfflineUnitSummary[] = [];
  let totalCupsSold = 0;
  let totalRevenueIdr = 0;

  if (clampedElapsedSec > 0) {
    for (const unit of state.units) {
      if (!unit.active || unit.stockCups <= 0 || isUnitSealed(unit, state)) {
        continue;
      }

      const baseCupsPerMin = getUnitBaseCupsPerMin(unit.kind, unit.equipmentTier);
      const effectiveOfflineRate =
        baseCupsPerMin * BALANCE_CONFIG.OFFLINE_EFFICIENCY * BALANCE_CONFIG.OFFLINE_AVG_WEATHER_MUL;
      const theoreticalCups = Math.floor(effectiveOfflineRate * elapsedMinutes);
      const cupsSold = Math.min(unit.stockCups, Math.max(0, theoreticalCups));

      if (cupsSold <= 0) {
        continue;
      }

      const revenueIdr = computeUnitOfflineRevenue(unit, cupsSold);
      totalCupsSold += cupsSold;
      totalRevenueIdr += revenueIdr;
      perUnit.push({
        unitId: unit.id,
        kind: unit.kind,
        cupsSold,
        revenueIdr,
      });
    }
  }

  state.cashIdr = Math.max(0, Math.floor(state.cashIdr + totalRevenueIdr));
  state.stats.totalCupsSold += totalCupsSold;

  const shouldShowModal =
    clampedElapsedSec >= BALANCE_CONFIG.OFFLINE_MODAL_MIN_ELAPSED_SEC && totalCupsSold > 0;

  if (state.activeAlert !== null && clampedElapsedSec > 0) {
    state.activeModal = 'AFK_RESUME';
  } else if (shouldShowModal && state.activeModal === null) {
    state.activeModal = 'OFFLINE_SUMMARY';
  }

  const summary: OfflineSummary = {
    rawElapsedSec: safeRaw,
    clampedElapsedSec,
    wasCapped,
    totalCupsSold,
    totalRevenueIdr,
    perUnit,
    shouldShowModal,
  };

  return { state, summary };
}
