import { describe, expect, it } from 'vitest';
import { BALANCE_CONFIG, UNIT_SPECS } from '@data/config';
import { DEFAULT_NAV_GRID, DISTRICT_MAP, cellToWorld } from '@sim/navGrid';
import { simulateOffline } from '@sim/offlineResolver';
import { createInitialState, getPlayerUnit, stepSimulation } from '@sim/simulation';

describe('offlineResolver invariants', () => {
  it('handles 0m, 15m, 4h, 24h (clamped to 4h), and negative clock skew (-3600s -> 0)', () => {
    const base = createInitialState(2026, 1_766_000_000_000);
    base.units[0]!.stockCups = 30;
    base.cashIdr = 15_000;

    // 0 minutes
    const r0 = simulateOffline(base, 0);
    expect(r0.summary.clampedElapsedSec).toBe(0);
    expect(r0.summary.wasCapped).toBe(false);
    expect(r0.summary.totalCupsSold).toBe(0);
    expect(r0.summary.totalRevenueIdr).toBe(0);
    expect(r0.summary.shouldShowModal).toBe(false);
    expect(r0.state.cashIdr).toBe(15_000);

    // Negative clock skew (-3600s -> 0)
    const rNeg = simulateOffline(base, -3_600);
    expect(rNeg.summary.clampedElapsedSec).toBe(0);
    expect(rNeg.summary.wasCapped).toBe(false);
    expect(rNeg.summary.totalCupsSold).toBe(0);
    expect(rNeg.summary.totalRevenueIdr).toBe(0);
    expect(rNeg.summary.shouldShowModal).toBe(false);
    expect(rNeg.state.cashIdr).toBe(15_000);

    // 15 minutes (900s): 4.0 * 0.5 * 0.9 * 15 = 27 cups
    const r15 = simulateOffline(base, 900);
    expect(r15.summary.clampedElapsedSec).toBe(900);
    expect(r15.summary.wasCapped).toBe(false);
    expect(r15.summary.totalCupsSold).toBe(27);
    expect(r15.summary.totalRevenueIdr).toBe(27 * UNIT_SPECS.STARLING_BIKE.sellPriceIdr);
    expect(r15.summary.shouldShowModal).toBe(true);
    expect(r15.state.activeModal).toBe('OFFLINE_SUMMARY');
    expect(getPlayerUnit(r15.state).stockCups).toBe(3);

    // 4 hours (14400s): capped by stockCups = 30 (no auto-restock, no phase skip!)
    const r4h = simulateOffline(base, BALANCE_CONFIG.MAX_OFFLINE_SEC);
    expect(r4h.summary.clampedElapsedSec).toBe(14_400);
    expect(r4h.summary.wasCapped).toBe(false);
    expect(r4h.summary.totalCupsSold).toBe(30);
    expect(r4h.summary.totalRevenueIdr).toBe(30 * UNIT_SPECS.STARLING_BIKE.sellPriceIdr);
    expect(getPlayerUnit(r4h.state).stockCups).toBe(0);
    expect(r4h.state.phase).toBe('PHASE_1_STARLING');

    // 24 hours (86400s): clamped to 4 hours, identical stock cap & revenue
    const r24h = simulateOffline(base, 86_400);
    expect(r24h.summary.clampedElapsedSec).toBe(14_400);
    expect(r24h.summary.wasCapped).toBe(true);
    expect(r24h.summary.totalCupsSold).toBe(r4h.summary.totalCupsSold);
    expect(r24h.summary.totalRevenueIdr).toBe(r4h.summary.totalRevenueIdr);
    expect(r24h.state.cashIdr).toBe(r4h.state.cashIdr);
  });

  it('never triggers new dramas, loan defaults, or unfreezes SatpolAlert during offline or hazardsPaused', () => {
    const state = createInitialState(777, 1_766_000_000_000);
    state.stats.restockCount = 2;
    state.units[0]!.pos = cellToWorld(DISTRICT_MAP.zones.OFFICE_LOBBY.serviceCell, DEFAULT_NAV_GRID);
    state.units[0]!.zoneId = 'OFFICE_LOBBY';
    state.units[0]!.stockCups = 25;
    state.loans.push({
      id: 'loan-test',
      kind: 'KASBON_PINJOL',
      remainingIdr: 100_000,
      dailyInstallmentIdr: 50_000,
      overdueDays: 0,
    });
    state.activeAlert = { zoneId: 'OFFICE_LOBBY', remainingSec: 9.25 };

    // Offline catch-up must keep Satpol countdown frozen, show AFK_RESUME, zero loan defaults, zero new incidents
    const offline = simulateOffline(state, 3_600);
    expect(offline.state.activeAlert).toEqual({ zoneId: 'OFFICE_LOBBY', remainingSec: 9.25 });
    expect(offline.state.activeModal).toBe('AFK_RESUME');
    expect(offline.state.loans[0]?.overdueDays).toBe(0);
    expect(offline.state.stats.loanDefaults).toBe(0);
    expect(offline.state.activeIncidentId).toBeNull();
    expect(offline.state.pendingIncidentId).toBeNull();

    // Second-monitor AFK (hazardsPaused = true): passive sales continue, Satpol timer remains frozen
    let afkState = state;
    const initialSold = afkState.stats.totalCupsSold;
    for (let i = 0; i < 600; i += 1) {
      afkState = stepSimulation(afkState, 0.05, [], true).state;
    }
    expect(afkState.activeAlert?.remainingSec).toBe(9.25);
    expect(afkState.stats.totalCupsSold).toBeGreaterThan(initialSold);
    expect(afkState.stats.loanDefaults).toBe(0);
  });
});
