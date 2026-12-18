import { describe, expect, it } from 'vitest';
import type { GameState, SimCommand, ZoneId } from '@contracts/types';
import {
  ALL_ZONES,
  BALANCE_CONFIG,
  getMinRestockCostIdr,
  getPeakZoneForTime,
  getPlayerBikeNetProfitPerCup,
} from '@data/config';
import {
  DEFAULT_NAV_GRID,
  DISTRICT_MAP,
  cellToWorld,
  findPath,
  getZoneAtCell,
  getZoneAtWorld,
  isWalkable,
  moveWithSlidingCollision,
  snapToWalkableCell,
  worldToCell,
} from '@sim/navGrid';
import {
  computeEffectiveRate,
  createInitialState,
  getPlayerUnit,
  stepSimulation,
} from '@sim/simulation';

function runDeterministicBot(seed: number, maxGameSec = 2_700) {
  let state = createInitialState(seed, 1_766_000_000_000);
  const dt = 0.05;
  const maxSteps = Math.ceil(maxGameSec / dt);

  let phase2Day: number | null = null;
  let phase3RentDay: number | null = null;
  let phase3CompleteDay: number | null = null;

  for (let step = 0; step < maxSteps; step += 1) {
    const cmds: SimCommand[] = [];
    const player = getPlayerUnit(state);
    const shop = state.units.find((u) => u.kind === 'SHOP_COUNTER');
    const riders = state.units.filter((u) => u.kind === 'EBIKE_RIDER');
    const playerZone = getZoneAtWorld(player.pos, DEFAULT_NAV_GRID);

    // 1. Handle active Satpol alert promptly
    if (state.activeAlert !== null) {
      if (state.cashIdr >= BALANCE_CONFIG.SATPOL_NEGOTIATE_COST_IDR + 30_000) {
        cmds.push({ type: 'RESOLVE_SATPOL', action: 'NEGOTIATE' });
      } else {
        cmds.push({ type: 'RESOLVE_SATPOL', action: 'RELOCATE_SAFE_ALLEY' });
      }
    }

    // 2. Handle active modal / incident
    if (state.activeModal === 'AFK_RESUME') {
      cmds.push({ type: 'RESUME_FROM_AFK' });
    } else if (state.activeModal === 'BREW_MINIGAME') {
      cmds.push({
        type: 'COMPLETE_BREW_MINIGAME',
        hit: true,
        viralContext: state.activeIncidentId === 'VIRAL_CUSTOMER',
      });
    } else if (state.activeModal === 'EVENT_MODAL' && state.activeIncidentId !== null) {
      if (state.activeIncidentId === 'PUNGLI_EXTORTION') {
        cmds.push({
          type: 'RESOLVE_INCIDENT',
          incidentId: 'PUNGLI_EXTORTION',
          choiceIndex: state.cashIdr >= 25_000 ? 0 : 2,
        });
      } else if (state.activeIncidentId === 'VIRAL_CUSTOMER') {
        cmds.push({
          type: 'RESOLVE_INCIDENT',
          incidentId: 'VIRAL_CUSTOMER',
          choiceIndex: 0,
        });
      } else if (state.activeIncidentId === 'COMPETITOR_PRICE_WAR') {
        cmds.push({
          type: 'RESOLVE_INCIDENT',
          incidentId: 'COMPETITOR_PRICE_WAR',
          choiceIndex: state.cashIdr >= 50_000 ? 2 : 1,
        });
      }
    } else if (state.activeModal === null) {
      // 3. Progression purchases with a healthy working-capital buffer
      if (
        state.phase === 'PHASE_1_STARLING' &&
        state.cashIdr >= BALANCE_CONFIG.EBIKE_UPGRADE_COST_IDR + 30_000
      ) {
        cmds.push({ type: 'UPGRADE_EBIKE' });
      } else if (state.phase === 'PHASE_2_FLEET') {
        const nextRiderCost = BALANCE_CONFIG.RIDER_HIRE_COSTS_IDR[riders.length];
        if (riders.length < 2 && nextRiderCost !== undefined && state.cashIdr >= nextRiderCost + 45_000) {
          const targetZone: ZoneId = riders.length === 0 ? 'PARK_CANTEEN' : 'BUS_STOP';
          cmds.push({ type: 'HIRE_RIDER', zoneId: targetZone });
        } else if (
          riders.length >= 2 &&
          state.cashIdr >= BALANCE_CONFIG.SHOPHOUSE_RENT_COST_IDR + 60_000
        ) {
          cmds.push({ type: 'RENT_SHOPHOUSE' });
        }
      } else if (state.phase === 'PHASE_3_CAFE' && shop) {
        if (
          shop.equipmentTier === 'MANUAL_BREW' &&
          state.cashIdr >= BALANCE_CONFIG.ESPRESSO_UPGRADE_COST_IDR + 60_000
        ) {
          cmds.push({ type: 'UPGRADE_ESPRESSO' });
        } else if (
          shop.equipmentTier === 'ESPRESSO' &&
          !shop.hasSnackDisplay &&
          state.cashIdr >= BALANCE_CONFIG.SNACK_DISPLAY_COST_IDR + 60_000
        ) {
          cmds.push({ type: 'BUY_SNACK_DISPLAY' });
        }
      }

      // 4. Restock logic
      if (state.phase === 'PHASE_1_STARLING') {
        if (player.stockCups < 5) {
          if (playerZone === 'WHOLESALE_SUPPLIER') {
            cmds.push({ type: 'RESTOCK_PLAYER' });
          } else if (player.path.length === 0) {
            const supplierCell = DISTRICT_MAP.zones.WHOLESALE_SUPPLIER.serviceCell;
            cmds.push({ type: 'MOVE_TO_CELL', col: supplierCell.col, row: supplierCell.row });
          }
        } else {
          const peakZone = getPeakZoneForTime(state.gameTimeSec);
          if (playerZone !== peakZone && player.path.length === 0) {
            const targetCell = DISTRICT_MAP.zones[peakZone].serviceCell;
            cmds.push({ type: 'MOVE_TO_CELL', col: targetCell.col, row: targetCell.row });
          }
        }
      } else {
        const anyLowStock = state.units.some((u) => u.active && u.stockCups < 5);
        if (anyLowStock && state.cashIdr >= 15_000) {
          cmds.push({ type: 'RESTOCK_ALL_UNITS' });
        }
        const peakZone = getPeakZoneForTime(state.gameTimeSec);
        if (playerZone !== peakZone && player.path.length === 0) {
          const targetCell = DISTRICT_MAP.zones[peakZone].serviceCell;
          cmds.push({ type: 'MOVE_TO_CELL', col: targetCell.col, row: targetCell.row });
        }
      }

      // 5. Periodic manual brew bonus (~every 15s when idle at spot)
      if (
        step % 300 === 0 &&
        player.stockCups > 0 &&
        state.gameTimeSec >= state.brewCooldownUntilSec &&
        player.path.length === 0 &&
        playerZone !== 'WHOLESALE_SUPPLIER'
      ) {
        cmds.push({ type: 'START_BREW_MINIGAME' });
      }
    }

    const result = stepSimulation(state, dt, cmds, false);
    state = result.state;

    // Invariant checks on every step
    if (!Number.isSafeInteger(state.cashIdr) || state.cashIdr < 0) {
      throw new Error(`Invalid cashIdr invariant: ${state.cashIdr}`);
    }

    const currentDay = state.gameTimeSec / BALANCE_CONFIG.DAY_DURATION_SEC + 1;
    if (phase2Day === null && state.phase === 'PHASE_2_FLEET') {
      phase2Day = currentDay;
    }
    if (phase3RentDay === null && state.phase === 'PHASE_3_CAFE') {
      phase3RentDay = currentDay;
    }
    const updatedShop = state.units.find((u) => u.kind === 'SHOP_COUNTER');
    if (
      phase3CompleteDay === null &&
      state.phase === 'PHASE_3_CAFE' &&
      updatedShop &&
      updatedShop.equipmentTier === 'ESPRESSO' &&
      updatedShop.hasSnackDisplay
    ) {
      phase3CompleteDay = currentDay;
      break;
    }
  }

  return { state, phase2Day, phase3RentDay, phase3CompleteDay };
}

describe('navGrid reachability and collision invariants', () => {
  it('reaches all 7 district zones from playerSpawn and pairwise between zones', () => {
    expect(isWalkable(DISTRICT_MAP.playerSpawn.col, DISTRICT_MAP.playerSpawn.row)).toBe(true);

    for (const zoneId of ALL_ZONES) {
      const zone = DISTRICT_MAP.zones[zoneId];
      expect(isWalkable(zone.serviceCell.col, zone.serviceCell.row)).toBe(true);
      expect(getZoneAtCell(zone.serviceCell, DISTRICT_MAP)).toBe(zoneId);

      const fromSpawn = findPath(DISTRICT_MAP.playerSpawn, zone.serviceCell, DEFAULT_NAV_GRID);
      expect(fromSpawn.length).toBeGreaterThan(0);
      const last = fromSpawn[fromSpawn.length - 1];
      expect(last).toEqual(zone.serviceCell);
    }

    for (const fromZone of ALL_ZONES) {
      for (const toZone of ALL_ZONES) {
        if (fromZone === toZone) continue;
        const start = DISTRICT_MAP.zones[fromZone].serviceCell;
        const goal = DISTRICT_MAP.zones[toZone].serviceCell;
        const path = findPath(start, goal, DEFAULT_NAV_GRID);
        expect(path.length).toBeGreaterThan(0);
        expect(path[path.length - 1]).toEqual(goal);
      }
    }
  });

  it('snaps blocked taps within Manhattan <= 2 and ignores unreachable blocked cells', () => {
    // Wall of office building at (4, 3) is Manhattan 1 away from walkable (4, 4)
    const snapped = snapToWalkableCell({ col: 4, row: 3 }, DEFAULT_NAV_GRID, 2);
    expect(snapped).not.toBeNull();
    if (snapped) {
      expect(isWalkable(snapped.col, snapped.row)).toBe(true);
      expect(Math.abs(snapped.col - 4) + Math.abs(snapped.row - 3)).toBeLessThanOrEqual(2);
    }

    // Far out-of-bounds tap has no walkable cell within Manhattan <= 2
    const ignored = snapToWalkableCell({ col: -5, row: -5 }, DEFAULT_NAV_GRID, 2);
    expect(ignored).toBeNull();
  });

  it('prevents WASD sliding movement from entering blocked cells', () => {
    const startPos = cellToWorld({ col: 18, row: 5 }, DEFAULT_NAV_GRID); // shophouse doorway
    let pos = startPos;
    // Push diagonally into right doorway wall (19, 5) while heading north into (18, 4)
    for (let i = 0; i < 20; i += 1) {
      pos = moveWithSlidingCollision(pos, 1, -1, 4.0, 0.05, DEFAULT_NAV_GRID);
      const cell = worldToCell(pos, DEFAULT_NAV_GRID);
      expect(isWalkable(cell.col, cell.row)).toBe(true);
    }
    expect(pos.z).toBeLessThan(startPos.z);
  });
});

describe('headless simulation pacing and determinism', () => {
  it('completes full Zero-to-Hero cycle within 20-45 min (Day 1.5-3.5 Phase 2, Day 4-9 Phase 3) deterministically', () => {
    const runA = runDeterministicBot(1337);
    const runB = runDeterministicBot(1337);

    expect(runA.phase2Day).not.toBeNull();
    expect(runA.phase2Day!).toBeGreaterThanOrEqual(1.5);
    expect(runA.phase2Day!).toBeLessThanOrEqual(3.5);

    expect(runA.phase3CompleteDay).not.toBeNull();
    expect(runA.phase3CompleteDay!).toBeGreaterThanOrEqual(4.0);
    expect(runA.phase3CompleteDay!).toBeLessThanOrEqual(9.0);

    // Bit-identical deterministic replay
    expect(runA.state.cashIdr).toBe(runB.state.cashIdr);
    expect(runA.state.gameTimeSec).toBe(runB.state.gameTimeSec);
    expect(runA.state.stats.totalCupsSold).toBe(runB.state.stats.totalCupsSold);
    expect(runA.state.rngState).toBe(runB.state.rngState);
    expect(Number.isSafeInteger(runA.state.cashIdr)).toBe(true);
  });
});

describe('anti-soft-lock seal recovery (Phase 2 & Phase 3)', () => {
  function prepareAndTriggerSeal(phase: 'PHASE_2_FLEET' | 'PHASE_3_CAFE'): GameState {
    let state = createInitialState(9001, 1_766_000_000_000);
    state.cashIdr = 2_000_000;
    state = stepSimulation(state, 0.05, [{ type: 'UPGRADE_EBIKE' }]).state;
    state = stepSimulation(state, 0.05, [{ type: 'HIRE_RIDER', zoneId: 'PARK_CANTEEN' }]).state;
    if (phase === 'PHASE_3_CAFE') {
      state = stepSimulation(state, 0.05, [{ type: 'RENT_SHOPHOUSE' }]).state;
      state = stepSimulation(state, 0.05, [{ type: 'UPGRADE_ESPRESSO' }]).state;
      state = stepSimulation(state, 0.05, [{ type: 'BUY_SNACK_DISPLAY' }]).state;
    }

    // Take Kredit UMKM, then drain cash & stock to 0 and cross 2 day boundaries
    state = stepSimulation(state, 0.05, [{ type: 'TAKE_LOAN', kind: 'KREDIT_UMKM' }]).state;
    state.cashIdr = 0;
    for (const unit of state.units) {
      unit.stockCups = 0;
    }

    // Cross day 1 -> overdueDays = 1; cross day 2 -> overdueDays = 2 -> sealed!
    state.gameTimeSec = BALANCE_CONFIG.DAY_DURATION_SEC - 0.02;
    state = stepSimulation(state, 0.05, [], false).state;
    expect(state.isSealed).toBe(false);
    expect(state.debtCollectorActive).toBe(true);

    state.gameTimeSec = BALANCE_CONFIG.DAY_DURATION_SEC * 2 - 0.02;
    state = stepSimulation(state, 0.05, [], false).state;
    return state;
  }

  function recoverFromSeal(initialSealed: GameState): GameState {
    let state = initialSealed;
    const player = getPlayerUnit(state);
    const maxCap =
      BALANCE_CONFIG.RECLAIM_FEE_PROFIT_CUP_CAP * getPlayerBikeNetProfitPerCup(player.kind);

    expect(state.isSealed).toBe(true);
    expect(state.reclaimFeeIdr).toBeGreaterThan(0);
    expect(state.reclaimFeeIdr).toBeLessThanOrEqual(maxCap);

    // Orthogonal state: Phone UI & movement still work while sealed
    const phoneState = stepSimulation(state, 0.05, [{ type: 'OPEN_MODAL', modal: 'PHONE_UI' }]).state;
    expect(phoneState.activeModal).toBe('PHONE_UI');
    expect(phoneState.isSealed).toBe(true);

    // Debt collector pauses when cash < minRestockCostIdr
    const testAtLobby = {
      ...state,
      units: state.units.map((u) =>
        u.id === state.playerUnitId
          ? { ...u, pos: cellToWorld(DISTRICT_MAP.zones.OFFICE_LOBBY.serviceCell), stockCups: 5 }
          : u,
      ),
    };
    const rateWhenBroke = computeEffectiveRate(getPlayerUnit(testAtLobby), testAtLobby);
    const testWithCash = { ...testAtLobby, cashIdr: getMinRestockCostIdr(player.kind) + 5_000 };
    const rateWithCash = computeEffectiveRate(getPlayerUnit(testWithCash), testWithCash);
    expect(rateWhenBroke).toBeGreaterThan(rateWithCash);

    // Walk to Wholesale Supplier, take emergency consignment, sell, restock, pay reclaim fee
    const supplierCell = DISTRICT_MAP.zones.WHOLESALE_SUPPLIER.serviceCell;
    state = stepSimulation(state, 0.05, [
      { type: 'MOVE_TO_CELL', col: supplierCell.col, row: supplierCell.row },
    ]).state;

    for (let step = 0; step < 12_000 && state.isSealed; step += 1) {
      const cmds: SimCommand[] = [];
      const p = getPlayerUnit(state);
      const pZone = getZoneAtWorld(p.pos, DEFAULT_NAV_GRID);
      const minRestock = getMinRestockCostIdr(p.kind);

      if (state.activeAlert !== null) {
        cmds.push({ type: 'RESOLVE_SATPOL', action: 'RELOCATE_SAFE_ALLEY' });
      }
      if (state.activeModal === 'EVENT_MODAL' && state.activeIncidentId !== null) {
        cmds.push({
          type: 'RESOLVE_INCIDENT',
          incidentId: state.activeIncidentId,
          choiceIndex: state.activeIncidentId === 'PUNGLI_EXTORTION' ? 2 : 1,
        });
      } else if (state.activeModal === 'BREW_MINIGAME') {
        cmds.push({ type: 'COMPLETE_BREW_MINIGAME', hit: true });
      } else if (state.cashIdr >= state.reclaimFeeIdr) {
        cmds.push({ type: 'PAY_RECLAIM_FEE' });
      } else if (p.stockCups === 0) {
        if (pZone === 'WHOLESALE_SUPPLIER') {
          if (state.cashIdr < minRestock) {
            cmds.push({ type: 'RESTOCK_PLAYER', emergencyConsignment: true });
          } else {
            cmds.push({ type: 'RESTOCK_PLAYER' });
          }
        } else if (p.path.length === 0) {
          cmds.push({ type: 'MOVE_TO_CELL', col: supplierCell.col, row: supplierCell.row });
        }
      } else {
        const peakZone = getPeakZoneForTime(state.gameTimeSec);
        if (pZone !== peakZone && p.path.length === 0) {
          const target = DISTRICT_MAP.zones[peakZone].serviceCell;
          cmds.push({ type: 'MOVE_TO_CELL', col: target.col, row: target.row });
        }
      }

      state = stepSimulation(state, 0.05, cmds, false).state;
      expect(Number.isSafeInteger(state.cashIdr)).toBe(true);
      expect(state.cashIdr).toBeGreaterThanOrEqual(0);
    }

    return state;
  }

  it('recovers cleanly from Phase 2 FLEET seal with cash=0, stock=0 and preserves riders & E-Bike', () => {
    const sealed = prepareAndTriggerSeal('PHASE_2_FLEET');
    expect(sealed.sealedTier).toBe('FLEET');

    const recovered = recoverFromSeal(sealed);
    expect(recovered.isSealed).toBe(false);
    expect(recovered.sealedTier).toBe('NONE');
    expect(recovered.reclaimFeeIdr).toBe(0);
    expect(getPlayerUnit(recovered).kind).toBe('EBIKE_PLAYER');
    expect(recovered.units.filter((u) => u.kind === 'EBIKE_RIDER')).toHaveLength(1);
  });

  it('recovers cleanly from Phase 3 SHOP seal with cash=0, stock=0 and preserves shophouse upgrades', () => {
    const sealed = prepareAndTriggerSeal('PHASE_3_CAFE');
    expect(sealed.sealedTier).toBe('SHOP');

    const recovered = recoverFromSeal(sealed);
    expect(recovered.isSealed).toBe(false);
    expect(recovered.sealedTier).toBe('NONE');
    expect(recovered.reclaimFeeIdr).toBe(0);
    const shop = recovered.units.find((u) => u.kind === 'SHOP_COUNTER');
    expect(shop).toBeDefined();
    expect(shop?.equipmentTier).toBe('ESPRESSO');
    expect(shop?.hasSnackDisplay).toBe(true);
  });
});

describe('DramaDirector invariants', () => {
  it('never triggers before first restock, respects 90s cooldown, max 1 active + 1 pending, and freezes under hazardsPaused', () => {
    let state = createInitialState(555, 1_766_000_000_000);
    const lobbyPos = cellToWorld(DISTRICT_MAP.zones.OFFICE_LOBBY.serviceCell, DEFAULT_NAV_GRID);
    state.units[0]!.pos = lobbyPos;
    state.units[0]!.zoneId = 'OFFICE_LOBBY';

    // Before first restock (restockCount === 0): zero dramas for 200 seconds
    for (let i = 0; i < 4000; i += 1) {
      const res = stepSimulation(state, 0.05, [], false);
      state = res.state;
      expect(state.activeAlert).toBeNull();
      expect(state.activeIncidentId).toBeNull();
      expect(state.pendingIncidentId).toBeNull();
    }

    // Enable drama eligibility, then verify hazardsPaused completely blocks triggers and freezes Satpol countdown
    state.stats.restockCount = 1;
    state.activeAlert = { zoneId: 'OFFICE_LOBBY', remainingSec: 12.5 };
    for (let i = 0; i < 2000; i += 1) {
      state = stepSimulation(state, 0.05, [], true).state;
    }
    expect(state.activeAlert?.remainingSec).toBe(12.5);
    expect(state.pendingIncidentId).toBeNull();

    // Unpause hazards with activeAlert present -> can queue at most 1 pendingIncidentId and respects 90s cooldown
    state.lastDramaAtSec = state.gameTimeSec - BALANCE_CONFIG.DRAMA_COOLDOWN_SEC;
    state.activeAlert = { zoneId: 'OFFICE_LOBBY', remainingSec: 15 };
    let triggerCount = 0;
    let lastTriggerAt = -999;

    for (let i = 0; i < 4000; i += 1) {
      // Keep Satpol alert topped up so we can test max 1 active + 1 pending
      if (state.activeAlert) {
        state.activeAlert.remainingSec = 10;
      }
      const res = stepSimulation(state, 0.05, [], false);
      state = res.state;
      for (const ev of res.events) {
        if (ev.type === 'INCIDENT_TRIGGERED') {
          if (triggerCount > 0) {
            expect(state.gameTimeSec - lastTriggerAt).toBeGreaterThanOrEqual(
              BALANCE_CONFIG.DRAMA_COOLDOWN_SEC - 0.1,
            );
          }
          triggerCount += 1;
          lastTriggerAt = state.gameTimeSec;
        }
      }
      // Never more than 1 active + 1 pending
      expect(state.activeAlert !== null || state.activeIncidentId !== null).toBe(true);
      if (state.pendingIncidentId !== null) {
        expect(triggerCount).toBeLessThanOrEqual(1);
      }
    }
    expect(state.pendingIncidentId).not.toBeNull();
  });
});
