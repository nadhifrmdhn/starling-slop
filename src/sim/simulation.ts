import type {
  GameState,
  IncidentId,
  LoanRecord,
  SalesUnit,
  SimCommand,
  SimEvent,
  WeatherKind,
  ZoneId,
} from '@contracts/types';
import {
  BALANCE_CONFIG,
  INCIDENTS_CONFIG,
  LOAN_CATALOG,
  UNIT_SPECS,
  WEATHER_WEIGHTS,
  getMinRestockCostIdr,
  getPeakZoneForTime,
  getPhaseRank,
  getPlayerBikeNetProfitPerCup,
  getUnitBaseCupsPerMin,
  getUnitSellPriceIdr,
} from '@data/config';
import {
  DEFAULT_NAV_GRID,
  DISTRICT_MAP,
  cellToWorld,
  findPath,
  getZoneAtWorld,
  isStreetZone,
  moveWithSlidingCollision,
  worldToCell,
} from './navGrid';

export interface SimulationStepResult {
  state: GameState;
  events: SimEvent[];
}

export function formatUtcDayKey(timestampMs: number): string {
  const safeMs = Number.isFinite(timestampMs) ? timestampMs : 0;
  const d = new Date(safeMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function mulberry32Next(seed: number): { value: number; nextState: number } {
  const nextState = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(nextState ^ (nextState >>> 15), 1 | nextState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  return { value, nextState };
}

function drawRandom(state: GameState): number {
  const { value, nextState } = mulberry32Next(state.rngState);
  state.rngState = nextState;
  return value;
}

function cloneState(state: GameState): GameState {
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

export function getPlayerUnit(state: GameState): SalesUnit {
  const found = state.units.find((u) => u.id === state.playerUnitId);
  if (found) {
    return found;
  }
  const fallback = state.units[0];
  if (!fallback) {
    throw new Error('GameState has no units.');
  }
  return fallback;
}

export function isUnitSealed(unit: SalesUnit, state: GameState): boolean {
  if (!state.isSealed) {
    return false;
  }
  if (state.sealedTier === 'FLEET' && unit.kind === 'EBIKE_RIDER') {
    return true;
  }
  if (state.sealedTier === 'SHOP' && unit.kind === 'SHOP_COUNTER') {
    return true;
  }
  return false;
}

export function createInitialState(seed = 20261218, nowMs = Date.now()): GameState {
  const safeNowMs = Number.isFinite(nowMs) ? Math.floor(nowMs) : 0;
  const spawnWorld = cellToWorld(DISTRICT_MAP.playerSpawn, DEFAULT_NAV_GRID);
  const dayKey = formatUtcDayKey(safeNowMs);

  const playerUnit: SalesUnit = {
    id: 'player-1',
    kind: 'STARLING_BIKE',
    zoneId: 'OFFICE_LOBBY',
    pos: spawnWorld,
    path: [],
    stockCups: BALANCE_CONFIG.INITIAL_STOCK_CUPS,
    maxStockCups: UNIT_SPECS.STARLING_BIKE.maxStockCups,
    equipmentTier: 'MANUAL_BREW',
    hasSnackDisplay: false,
    active: true,
    consignmentCups: 0,
  };

  return {
    phase: 'PHASE_1_STARLING',
    cashIdr: BALANCE_CONFIG.INITIAL_CASH_IDR,
    gameTimeSec: 0,
    economyAccumSec: 0,
    rngState: seed >>> 0,
    weather: 'SUNNY',
    weatherChangesAtSec: BALANCE_CONFIG.WEATHER_CHANGE_INTERVAL_SEC,
    playerUnitId: playerUnit.id,
    units: [playerUnit],
    loans: [],
    isSealed: false,
    sealedTier: 'NONE',
    reclaimFeeIdr: 0,
    debtCollectorActive: false,
    activeModal: null,
    activeAlert: null,
    activeIncidentId: null,
    pendingIncidentId: null,
    lastDramaAtSec: -BALANCE_CONFIG.DRAMA_COOLDOWN_SEC,
    brewCooldownUntilSec: 0,
    activeEffects: [],
    stats: {
      totalCupsSold: 0,
      restockCount: 0,
      dramasHandled: 0,
      loanDefaults: 0,
      firstBootMs: safeNowMs,
      lastPlayDayKey: dayKey,
      day2Return: false,
    },
  };
}

export function getEffectivePriceIdr(unit: SalesUnit, state: GameState): number {
  const basePrice = getUnitSellPriceIdr(unit.kind, unit.equipmentTier, unit.hasSnackDisplay);
  const spec = UNIT_SPECS[unit.kind];

  let priceMul = 1.0;
  for (const effect of state.activeEffects) {
    if (effect.expiresAtGameSec > state.gameTimeSec) {
      priceMul *= effect.priceMul;
    }
  }

  let adjusted = Math.floor(basePrice * priceMul);
  if (spec.isOutdoor) {
    adjusted += WEATHER_WEIGHTS[state.weather].outdoorMarginDeltaIdr;
  }

  return Math.max(1_000, Math.floor(adjusted));
}

export function computeEffectiveRate(unit: SalesUnit, state: GameState): number {
  if (!unit.active || unit.stockCups <= 0 || isUnitSealed(unit, state)) {
    return 0;
  }

  const spec = UNIT_SPECS[unit.kind];
  let rate = getUnitBaseCupsPerMin(unit.kind, unit.equipmentTier);

  if (unit.kind !== 'SHOP_COUNTER') {
    if (unit.path.length > 0) {
      return 0;
    }
    const exactZone = getZoneAtWorld(unit.pos, DEFAULT_NAV_GRID);
    if (
      exactZone === null ||
      exactZone === 'WHOLESALE_SUPPLIER' ||
      exactZone === 'SHOPHOUSE_INTERIOR'
    ) {
      return 0;
    }

    if (exactZone === 'SAFE_ALLEY') {
      rate *= BALANCE_CONFIG.SAFE_ALLEY_DEMAND_MUL;
    } else if (exactZone === getPeakZoneForTime(state.gameTimeSec)) {
      rate *= BALANCE_CONFIG.PEAK_ZONE_DEMAND_MUL;
    } else {
      rate *= BALANCE_CONFIG.NON_PEAK_DEMAND_MUL;
    }
  }

  const weatherSpec = WEATHER_WEIGHTS[state.weather];
  rate *= spec.isOutdoor ? weatherSpec.outdoorDemandMul : weatherSpec.indoorDemandMul;

  for (const effect of state.activeEffects) {
    if (effect.expiresAtGameSec > state.gameTimeSec) {
      rate *= effect.demandMul;
    }
  }

  const playerUnit = getPlayerUnit(state);
  const minRestockCost = getMinRestockCostIdr(playerUnit.kind);
  if (state.debtCollectorActive && state.cashIdr >= minRestockCost) {
    rate *= BALANCE_CONFIG.DEBT_COLLECTOR_DEMAND_MUL;
  }

  return Number.isFinite(rate) && rate > 0 ? rate : 0;
}

function sellOneCup(
  unit: SalesUnit,
  state: GameState,
  events: SimEvent[],
  isManualBrew: boolean,
  extraTipMultiplier = 0,
): number {
  if (unit.stockCups <= 0) {
    return 0;
  }

  unit.stockCups = Math.max(0, unit.stockCups - 1);
  let revenue = getEffectivePriceIdr(unit, state);

  const consignmentLeft = unit.consignmentCups ?? 0;
  if (consignmentLeft > 0) {
    unit.consignmentCups = consignmentLeft - 1;
    revenue = Math.floor(revenue * (1 - BALANCE_CONFIG.CONSIGNMENT_AGENT_CUT));
  }

  if (extraTipMultiplier > 0) {
    revenue += Math.floor(revenue * extraTipMultiplier);
  }

  const safeRevenue = Math.max(0, Math.floor(revenue));
  state.cashIdr = Math.max(0, Math.floor(state.cashIdr + safeRevenue));
  state.stats.totalCupsSold += 1;

  events.push({
    type: 'SALE_COMPLETED',
    unitId: unit.id,
    amountIdr: safeRevenue,
    isManualBrew,
  });

  if (isManualBrew) {
    events.push({ type: 'AUDIO_CUE', cue: extraTipMultiplier > 0 ? 'BREW_OK' : 'COIN' });
  } else {
    events.push({ type: 'AUDIO_CUE', cue: 'COIN' });
  }

  return safeRevenue;
}

function relocateUnitToZone(unit: SalesUnit, zoneId: ZoneId): void {
  const serviceCell = DISTRICT_MAP.zones[zoneId].serviceCell;
  unit.pos = cellToWorld(serviceCell, DEFAULT_NAV_GRID);
  unit.zoneId = zoneId;
  unit.path = [];
}

function rollNextWeather(state: GameState): WeatherKind {
  const r = drawRandom(state);
  const sunnyThreshold = WEATHER_WEIGHTS.SUNNY.weight;
  const rainThreshold = sunnyThreshold + WEATHER_WEIGHTS.RAIN.weight;
  if (r < sunnyThreshold) {
    return 'SUNNY';
  }
  if (r < rainThreshold) {
    return 'RAIN';
  }
  return 'HOT';
}

function advanceUnitMovement(unit: SalesUnit, dtSec: number): void {
  if (unit.kind === 'SHOP_COUNTER' || unit.path.length === 0) {
    return;
  }

  const speed = UNIT_SPECS[unit.kind].speedMps;
  let remainingDist = speed * dtSec;

  while (remainingDist > 1e-6 && unit.path.length > 0) {
    const nextCell = unit.path[0];
    if (!nextCell) {
      break;
    }
    const targetPos = cellToWorld(nextCell, DEFAULT_NAV_GRID);
    const dx = targetPos.x - unit.pos.x;
    const dz = targetPos.z - unit.pos.z;
    const dist = Math.hypot(dx, dz);

    if (dist <= remainingDist) {
      unit.pos.x = targetPos.x;
      unit.pos.z = targetPos.z;
      unit.path.shift();
      remainingDist -= dist;
    } else {
      unit.pos.x += (dx / dist) * remainingDist;
      unit.pos.z += (dz / dist) * remainingDist;
      remainingDist = 0;
    }
  }

  const exactZone = getZoneAtWorld(unit.pos, DEFAULT_NAV_GRID);
  if (exactZone !== null) {
    unit.zoneId = exactZone;
  }
}

function processNewDay(state: GameState, events: SimEvent[], hazardsPaused: boolean): void {
  if (hazardsPaused || state.isSealed) {
    return;
  }

  // 1. Daily upkeep for active unsealed units
  let totalUpkeep = 0;
  for (const unit of state.units) {
    if (!unit.active || isUnitSealed(unit, state)) {
      continue;
    }
    totalUpkeep += UNIT_SPECS[unit.kind].dailyUpkeepIdr;
  }
  if (totalUpkeep > 0) {
    state.cashIdr = Math.max(0, Math.floor(state.cashIdr - totalUpkeep));
  }

  // 2. Daily loan installments & default escalation
  const remainingLoans: LoanRecord[] = [];
  let anyOverdue = false;
  let shouldSeal = false;
  let totalOverdueIdr = 0;

  for (const loan of state.loans) {
    const due = Math.min(loan.remainingIdr, loan.dailyInstallmentIdr);
    if (state.cashIdr >= due) {
      state.cashIdr = Math.max(0, Math.floor(state.cashIdr - due));
      loan.remainingIdr = Math.max(0, Math.floor(loan.remainingIdr - due));
      loan.overdueDays = 0;
      if (loan.remainingIdr > 0) {
        remainingLoans.push(loan);
      }
    } else {
      loan.overdueDays += 1;
      state.stats.loanDefaults += 1;
      anyOverdue = true;
      totalOverdueIdr += Math.min(loan.remainingIdr, loan.dailyInstallmentIdr * loan.overdueDays);
      if (loan.overdueDays >= BALANCE_CONFIG.LOAN_GRACE_DAYS) {
        shouldSeal = true;
      }
      remainingLoans.push(loan);
    }
  }

  state.loans = remainingLoans;
  state.debtCollectorActive = anyOverdue;

  if (shouldSeal) {
    const playerUnit = getPlayerUnit(state);
    const maxReclaimCap =
      BALANCE_CONFIG.RECLAIM_FEE_PROFIT_CUP_CAP * getPlayerBikeNetProfitPerCup(playerUnit.kind);

    if (state.phase === 'PHASE_3_CAFE') {
      state.isSealed = true;
      state.sealedTier = 'SHOP';
      state.reclaimFeeIdr = Math.max(1_000, Math.floor(Math.min(totalOverdueIdr, maxReclaimCap)));
      events.push({
        type: 'SEAL_STATE_CHANGED',
        isSealed: true,
        reclaimFeeIdr: state.reclaimFeeIdr,
      });
      events.push({ type: 'AUDIO_CUE', cue: 'ALERT' });
    } else if (state.phase === 'PHASE_2_FLEET') {
      state.isSealed = true;
      state.sealedTier = 'FLEET';
      state.reclaimFeeIdr = Math.max(1_000, Math.floor(Math.min(totalOverdueIdr, maxReclaimCap)));
      events.push({
        type: 'SEAL_STATE_CHANGED',
        isSealed: true,
        reclaimFeeIdr: state.reclaimFeeIdr,
      });
      events.push({ type: 'AUDIO_CUE', cue: 'ALERT' });
    }
    // Phase 1 never seals the player's only starling bike; only debtCollectorActive applies.
  }
}

function getStreetUnitZone(state: GameState): ZoneId | null {
  const player = getPlayerUnit(state);
  const playerExact = getZoneAtWorld(player.pos, DEFAULT_NAV_GRID);
  if (playerExact !== null && isStreetZone(playerExact, DISTRICT_MAP)) {
    return playerExact;
  }
  for (const unit of state.units) {
    if (unit.kind === 'EBIKE_RIDER' && unit.active && !isUnitSealed(unit, state)) {
      const z = getZoneAtWorld(unit.pos, DEFAULT_NAV_GRID);
      if (z !== null && isStreetZone(z, DISTRICT_MAP)) {
        return z;
      }
    }
  }
  return null;
}

function maybeTriggerDrama(state: GameState, events: SimEvent[], hazardsPaused: boolean): void {
  if (hazardsPaused || state.activeModal !== null) {
    return;
  }
  if (state.stats.restockCount < BALANCE_CONFIG.DRAMA_MIN_RESTOCK_COUNT) {
    return;
  }
  if (state.gameTimeSec - state.lastDramaAtSec < BALANCE_CONFIG.DRAMA_COOLDOWN_SEC) {
    return;
  }

  const hasActive = state.activeAlert !== null || state.activeIncidentId !== null;
  if (hasActive && state.pendingIncidentId !== null) {
    return;
  }

  const prob = BALANCE_CONFIG.DRAMA_CHECK_PROB_PER_SEC * BALANCE_CONFIG.ECONOMY_STEP_SEC;
  if (drawRandom(state) >= prob) {
    return;
  }

  const streetZone = getStreetUnitZone(state);
  const candidates: IncidentId[] = [];
  const phaseRank = getPhaseRank(state.phase);

  for (const spec of Object.values(INCIDENTS_CONFIG)) {
    if (phaseRank < getPhaseRank(spec.minPhase)) {
      continue;
    }
    if (spec.requiresStreetZone && streetZone === null) {
      continue;
    }
    if (hasActive && spec.id === 'SATPOL_ZONE_ALERT') {
      continue;
    }
    if (spec.id === state.activeIncidentId || spec.id === state.pendingIncidentId) {
      continue;
    }
    candidates.push(spec.id);
  }

  if (candidates.length === 0) {
    return;
  }

  const pickIndex = Math.floor(drawRandom(state) * candidates.length);
  const chosen = candidates[pickIndex];
  if (!chosen) {
    return;
  }

  state.lastDramaAtSec = state.gameTimeSec;

  if (!hasActive) {
    if (chosen === 'SATPOL_ZONE_ALERT') {
      state.activeAlert = {
        zoneId: streetZone ?? 'OFFICE_LOBBY',
        remainingSec: BALANCE_CONFIG.SATPOL_DURATION_SEC,
      };
      events.push({ type: 'INCIDENT_TRIGGERED', incidentId: chosen });
      events.push({ type: 'AUDIO_CUE', cue: 'ALERT' });
    } else {
      state.activeIncidentId = chosen;
      state.activeModal = 'EVENT_MODAL';
      events.push({ type: 'INCIDENT_TRIGGERED', incidentId: chosen });
      events.push({ type: 'AUDIO_CUE', cue: 'NOTIFY' });
    }
  } else if (state.pendingIncidentId === null) {
    state.pendingIncidentId = chosen;
    events.push({ type: 'INCIDENT_TRIGGERED', incidentId: chosen });
    events.push({ type: 'AUDIO_CUE', cue: 'NOTIFY' });
  }
}

function applyCommand(
  state: GameState,
  cmd: SimCommand,
  fixedDtSec: number,
  events: SimEvent[],
): void {
  const player = getPlayerUnit(state);

  switch (cmd.type) {
    case 'MOVE_TO_CELL': {
      const startCell = worldToCell(player.pos, DEFAULT_NAV_GRID);
      const path = findPath(startCell, { col: cmd.col, row: cmd.row }, DEFAULT_NAV_GRID, 2);
      player.path = path;
      break;
    }

    case 'MOVE_VECTOR': {
      player.path = [];
      const speed = UNIT_SPECS[player.kind].speedMps;
      player.pos = moveWithSlidingCollision(
        player.pos,
        cmd.dx,
        cmd.dz,
        speed,
        fixedDtSec,
        DEFAULT_NAV_GRID,
      );
      const exactZone = getZoneAtWorld(player.pos, DEFAULT_NAV_GRID);
      if (exactZone !== null) {
        player.zoneId = exactZone;
      }
      break;
    }

    case 'RESTOCK_PLAYER': {
      const exactZone = getZoneAtWorld(player.pos, DEFAULT_NAV_GRID);
      if (exactZone !== 'WHOLESALE_SUPPLIER') {
        break;
      }
      const minRestockCost = getMinRestockCostIdr(player.kind);
      if (cmd.emergencyConsignment) {
        if (state.cashIdr < minRestockCost && player.stockCups === 0) {
          const grant = Math.min(
            BALANCE_CONFIG.EMERGENCY_CONSIGNMENT_CUPS,
            player.maxStockCups - player.stockCups,
          );
          if (grant > 0) {
            player.stockCups += grant;
            player.consignmentCups = (player.consignmentCups ?? 0) + grant;
            state.stats.restockCount += 1;
            events.push({ type: 'AUDIO_CUE', cue: 'BELL' });
          }
        }
        break;
      }

      const unitCost = UNIT_SPECS[player.kind].wholesaleCostIdr;
      const needed = Math.max(0, player.maxStockCups - player.stockCups);
      const affordable = Math.floor(state.cashIdr / unitCost);
      const toBuy = Math.min(needed, affordable);
      if (toBuy > 0) {
        state.cashIdr = Math.max(0, Math.floor(state.cashIdr - toBuy * unitCost));
        player.stockCups += toBuy;
        state.stats.restockCount += 1;
        events.push({ type: 'AUDIO_CUE', cue: 'BELL' });
      }
      break;
    }

    case 'RESTOCK_ALL_UNITS': {
      if (getPhaseRank(state.phase) < 2) {
        break;
      }
      let boughtAny = false;
      const ordered = [...state.units].sort((a, b) => {
        const rank = (u: SalesUnit): number => {
          if (u.id === state.playerUnitId) return 0;
          if (u.kind === 'SHOP_COUNTER') return 1;
          return 2;
        };
        return rank(a) - rank(b);
      });

      for (const unit of ordered) {
        if (!unit.active || isUnitSealed(unit, state)) {
          continue;
        }
        const unitCost = UNIT_SPECS[unit.kind].wholesaleCostIdr;
        const needed = Math.max(0, unit.maxStockCups - unit.stockCups);
        const affordable = Math.floor(state.cashIdr / unitCost);
        const toBuy = Math.min(needed, affordable);
        if (toBuy > 0) {
          state.cashIdr = Math.max(0, Math.floor(state.cashIdr - toBuy * unitCost));
          unit.stockCups += toBuy;
          boughtAny = true;
        }
      }

      if (boughtAny) {
        state.stats.restockCount += 1;
        events.push({ type: 'AUDIO_CUE', cue: 'BELL' });
      }
      break;
    }

    case 'UPGRADE_EBIKE': {
      if (
        player.kind !== 'STARLING_BIKE' ||
        state.cashIdr < BALANCE_CONFIG.EBIKE_UPGRADE_COST_IDR
      ) {
        break;
      }
      state.cashIdr = Math.max(0, Math.floor(state.cashIdr - BALANCE_CONFIG.EBIKE_UPGRADE_COST_IDR));
      player.kind = 'EBIKE_PLAYER';
      player.maxStockCups = UNIT_SPECS.EBIKE_PLAYER.maxStockCups;
      if (state.phase === 'PHASE_1_STARLING') {
        state.phase = 'PHASE_2_FLEET';
        events.push({ type: 'PHASE_CHANGED', phase: 'PHASE_2_FLEET' });
      }
      events.push({ type: 'AUDIO_CUE', cue: 'BELL' });
      break;
    }

    case 'HIRE_RIDER': {
      if (getPhaseRank(state.phase) < 2) {
        break;
      }
      const existingRiders = state.units.filter((u) => u.kind === 'EBIKE_RIDER');
      if (existingRiders.length >= BALANCE_CONFIG.MAX_RIDERS) {
        break;
      }
      const cost = BALANCE_CONFIG.RIDER_HIRE_COSTS_IDR[existingRiders.length];
      if (cost === undefined || state.cashIdr < cost) {
        break;
      }
      state.cashIdr = Math.max(0, Math.floor(state.cashIdr - cost));
      const targetZone: ZoneId =
        cmd.zoneId === 'WHOLESALE_SUPPLIER' || cmd.zoneId === 'SHOPHOUSE_INTERIOR'
          ? 'OFFICE_LOBBY'
          : cmd.zoneId;
      const riderPos = cellToWorld(DISTRICT_MAP.zones[targetZone].serviceCell, DEFAULT_NAV_GRID);
      const rider: SalesUnit = {
        id: `rider-${existingRiders.length + 1}`,
        kind: 'EBIKE_RIDER',
        zoneId: targetZone,
        pos: riderPos,
        path: [],
        stockCups: 0,
        maxStockCups: UNIT_SPECS.EBIKE_RIDER.maxStockCups,
        equipmentTier: 'MANUAL_BREW',
        hasSnackDisplay: false,
        active: true,
        consignmentCups: 0,
      };
      state.units.push(rider);
      events.push({ type: 'AUDIO_CUE', cue: 'BELL' });
      break;
    }

    case 'ASSIGN_RIDER_ZONE': {
      const rider = state.units.find((u) => u.id === cmd.unitId && u.kind === 'EBIKE_RIDER');
      if (!rider) {
        break;
      }
      const startCell = worldToCell(rider.pos, DEFAULT_NAV_GRID);
      const goalCell = DISTRICT_MAP.zones[cmd.zoneId].serviceCell;
      rider.path = findPath(startCell, goalCell, DEFAULT_NAV_GRID, 2);
      if (rider.path.length === 0) {
        rider.zoneId = cmd.zoneId;
      }
      break;
    }

    case 'RENT_SHOPHOUSE': {
      if (getPhaseRank(state.phase) < 2) {
        break;
      }
      const hasShop = state.units.some((u) => u.kind === 'SHOP_COUNTER');
      if (hasShop || state.cashIdr < BALANCE_CONFIG.SHOPHOUSE_RENT_COST_IDR) {
        break;
      }
      state.cashIdr = Math.max(
        0,
        Math.floor(state.cashIdr - BALANCE_CONFIG.SHOPHOUSE_RENT_COST_IDR),
      );
      const shopPos = cellToWorld(
        DISTRICT_MAP.zones.SHOPHOUSE_INTERIOR.serviceCell,
        DEFAULT_NAV_GRID,
      );
      state.units.push({
        id: 'shop-1',
        kind: 'SHOP_COUNTER',
        zoneId: 'SHOPHOUSE_INTERIOR',
        pos: shopPos,
        path: [],
        stockCups: 0,
        maxStockCups: UNIT_SPECS.SHOP_COUNTER.maxStockCups,
        equipmentTier: 'MANUAL_BREW',
        hasSnackDisplay: false,
        active: true,
        consignmentCups: 0,
      });
      state.phase = 'PHASE_3_CAFE';
      events.push({ type: 'PHASE_CHANGED', phase: 'PHASE_3_CAFE' });
      events.push({ type: 'AUDIO_CUE', cue: 'BELL' });
      break;
    }

    case 'UPGRADE_ESPRESSO': {
      const shop = state.units.find((u) => u.kind === 'SHOP_COUNTER');
      if (
        !shop ||
        shop.equipmentTier === 'ESPRESSO' ||
        state.cashIdr < BALANCE_CONFIG.ESPRESSO_UPGRADE_COST_IDR
      ) {
        break;
      }
      state.cashIdr = Math.max(
        0,
        Math.floor(state.cashIdr - BALANCE_CONFIG.ESPRESSO_UPGRADE_COST_IDR),
      );
      shop.equipmentTier = 'ESPRESSO';
      events.push({ type: 'AUDIO_CUE', cue: 'BELL' });
      break;
    }

    case 'BUY_SNACK_DISPLAY': {
      const shop = state.units.find((u) => u.kind === 'SHOP_COUNTER');
      if (
        !shop ||
        shop.hasSnackDisplay ||
        state.cashIdr < BALANCE_CONFIG.SNACK_DISPLAY_COST_IDR
      ) {
        break;
      }
      state.cashIdr = Math.max(
        0,
        Math.floor(state.cashIdr - BALANCE_CONFIG.SNACK_DISPLAY_COST_IDR),
      );
      shop.hasSnackDisplay = true;
      events.push({ type: 'AUDIO_CUE', cue: 'BELL' });
      break;
    }

    case 'TAKE_LOAN': {
      const spec = LOAN_CATALOG[cmd.kind];
      if (getPhaseRank(state.phase) < getPhaseRank(spec.minPhase)) {
        break;
      }
      if (state.loans.some((l) => l.kind === cmd.kind)) {
        break;
      }
      state.cashIdr = Math.max(0, Math.floor(state.cashIdr + spec.principalIdr));
      state.loans.push({
        id: `loan-${cmd.kind}-${Math.floor(state.gameTimeSec)}`,
        kind: cmd.kind,
        remainingIdr: spec.totalRepayIdr,
        dailyInstallmentIdr: spec.dailyInstallmentIdr,
        overdueDays: 0,
      });
      events.push({ type: 'AUDIO_CUE', cue: 'COIN' });
      break;
    }

    case 'PAY_RECLAIM_FEE': {
      if (!state.isSealed || state.cashIdr < state.reclaimFeeIdr) {
        break;
      }
      const paid = state.reclaimFeeIdr;
      state.cashIdr = Math.max(0, Math.floor(state.cashIdr - paid));
      state.isSealed = false;
      state.sealedTier = 'NONE';
      state.reclaimFeeIdr = 0;
      state.debtCollectorActive = false;

      let credit = paid;
      const updatedLoans: LoanRecord[] = [];
      for (const loan of state.loans) {
        loan.overdueDays = 0;
        if (credit > 0 && loan.remainingIdr > 0) {
          const applied = Math.min(credit, loan.remainingIdr);
          loan.remainingIdr = Math.max(0, Math.floor(loan.remainingIdr - applied));
          credit -= applied;
        }
        if (loan.remainingIdr > 0) {
          updatedLoans.push(loan);
        }
      }
      state.loans = updatedLoans;

      events.push({ type: 'SEAL_STATE_CHANGED', isSealed: false, reclaimFeeIdr: 0 });
      events.push({ type: 'AUDIO_CUE', cue: 'BELL' });
      break;
    }

    case 'OPEN_MODAL': {
      if (
        cmd.modal === 'EVENT_MODAL' &&
        state.activeIncidentId === null &&
        state.pendingIncidentId !== null
      ) {
        state.activeIncidentId = state.pendingIncidentId;
        state.pendingIncidentId = null;
      }
      state.activeModal = cmd.modal;
      break;
    }

    case 'CLOSE_MODAL': {
      if (state.activeModal === 'EVENT_MODAL' && state.activeIncidentId !== null) {
        break;
      }
      state.activeModal = null;
      break;
    }

    case 'START_BREW_MINIGAME': {
      const shop = state.units.find((u) => u.kind === 'SHOP_COUNTER');
      const playerInShop = getZoneAtWorld(player.pos, DEFAULT_NAV_GRID) === 'SHOPHOUSE_INTERIOR';
      const brewUnit =
        playerInShop && shop && !isUnitSealed(shop, state) && shop.stockCups > 0 ? shop : player;
      if (!cmd.viralContext) {
        if (state.gameTimeSec < state.brewCooldownUntilSec || brewUnit.stockCups <= 0) {
          break;
        }
      }
      state.activeModal = 'BREW_MINIGAME';
      break;
    }

    case 'COMPLETE_BREW_MINIGAME': {
      state.activeModal = null;
      state.brewCooldownUntilSec = state.gameTimeSec + BALANCE_CONFIG.BREW_COOLDOWN_SEC;

      const shop = state.units.find((u) => u.kind === 'SHOP_COUNTER');
      const playerInShop = getZoneAtWorld(player.pos, DEFAULT_NAV_GRID) === 'SHOPHOUSE_INTERIOR';
      const brewUnit =
        playerInShop && shop && !isUnitSealed(shop, state) && shop.stockCups > 0 ? shop : player;

      if (brewUnit.stockCups > 0) {
        sellOneCup(
          brewUnit,
          state,
          events,
          true,
          cmd.hit ? BALANCE_CONFIG.BREW_TIP_MULTIPLIER : 0,
        );
      }

      const isViral = Boolean(cmd.viralContext) || state.activeIncidentId === 'VIRAL_CUSTOMER';
      if (isViral) {
        if (state.activeIncidentId === 'VIRAL_CUSTOMER') {
          state.activeIncidentId = null;
        }
        state.stats.dramasHandled += 1;
        if (cmd.hit) {
          state.cashIdr = Math.max(
            0,
            Math.floor(state.cashIdr + BALANCE_CONFIG.VIRAL_HIT_TIP_IDR),
          );
          state.activeEffects.push({
            source: 'VIRAL_BOOST',
            demandMul: BALANCE_CONFIG.VIRAL_BOOST_DEMAND_MUL,
            priceMul: 1.0,
            expiresAtGameSec: state.gameTimeSec + BALANCE_CONFIG.VIRAL_BOOST_DURATION_SEC,
          });
        } else {
          state.activeEffects.push({
            source: 'VIRAL_PENALTY',
            demandMul: BALANCE_CONFIG.VIRAL_PENALTY_DEMAND_MUL,
            priceMul: 1.0,
            expiresAtGameSec: state.gameTimeSec + BALANCE_CONFIG.VIRAL_PENALTY_DURATION_SEC,
          });
        }
      }
      break;
    }

    case 'RESOLVE_SATPOL': {
      if (!state.activeAlert) {
        break;
      }
      if (cmd.action === 'RELOCATE_SAFE_ALLEY') {
        const playerZone = getZoneAtWorld(player.pos, DEFAULT_NAV_GRID);
        if (playerZone !== null && isStreetZone(playerZone, DISTRICT_MAP)) {
          relocateUnitToZone(player, 'SAFE_ALLEY');
        }
        for (const unit of state.units) {
          if (unit.kind === 'EBIKE_RIDER') {
            const z = getZoneAtWorld(unit.pos, DEFAULT_NAV_GRID);
            if (z === state.activeAlert.zoneId) {
              relocateUnitToZone(unit, 'SAFE_ALLEY');
            }
          }
        }
        state.activeAlert = null;
        state.stats.dramasHandled += 1;
      } else if (cmd.action === 'NEGOTIATE') {
        if (state.cashIdr < BALANCE_CONFIG.SATPOL_NEGOTIATE_COST_IDR) {
          break;
        }
        state.cashIdr = Math.max(
          0,
          Math.floor(state.cashIdr - BALANCE_CONFIG.SATPOL_NEGOTIATE_COST_IDR),
        );
        state.activeAlert = null;
        state.stats.dramasHandled += 1;
        events.push({ type: 'AUDIO_CUE', cue: 'COIN' });
      }
      break;
    }

    case 'RESOLVE_INCIDENT': {
      const activeMatch = state.activeIncidentId === cmd.incidentId;
      const pendingMatch = !activeMatch && state.pendingIncidentId === cmd.incidentId;
      if (!activeMatch && !pendingMatch) {
        break;
      }

      if (cmd.incidentId === 'PUNGLI_EXTORTION') {
        if (cmd.choiceIndex === 0) {
          state.cashIdr = Math.max(0, Math.floor(state.cashIdr - BALANCE_CONFIG.PUNGLI_PAY_COST_IDR));
        } else if (cmd.choiceIndex === 1) {
          const success = drawRandom(state) < 0.5;
          if (!success) {
            state.cashIdr = Math.max(
              0,
              Math.floor(state.cashIdr - BALANCE_CONFIG.PUNGLI_NEGO_FAIL_COST_IDR),
            );
          }
        } else {
          relocateUnitToZone(player, 'SAFE_ALLEY');
        }
        if (activeMatch) state.activeIncidentId = null;
        if (pendingMatch) state.pendingIncidentId = null;
        state.activeModal = null;
        state.stats.dramasHandled += 1;
      } else if (cmd.incidentId === 'VIRAL_CUSTOMER') {
        if (cmd.choiceIndex === 0) {
          if (pendingMatch) {
            state.activeIncidentId = 'VIRAL_CUSTOMER';
            state.pendingIncidentId = null;
          }
          state.activeModal = 'BREW_MINIGAME';
        } else {
          state.activeEffects.push({
            source: 'VIRAL_PENALTY',
            demandMul: BALANCE_CONFIG.VIRAL_PENALTY_DEMAND_MUL,
            priceMul: 1.0,
            expiresAtGameSec: state.gameTimeSec + BALANCE_CONFIG.VIRAL_PENALTY_DURATION_SEC,
          });
          if (activeMatch) state.activeIncidentId = null;
          if (pendingMatch) state.pendingIncidentId = null;
          state.activeModal = null;
          state.stats.dramasHandled += 1;
        }
      } else if (cmd.incidentId === 'COMPETITOR_PRICE_WAR') {
        if (cmd.choiceIndex === 0) {
          state.activeEffects.push({
            source: 'PRICE_WAR_DISCOUNT',
            demandMul: 1.0,
            priceMul: BALANCE_CONFIG.PRICE_WAR_DISCOUNT_PRICE_MUL,
            expiresAtGameSec: state.gameTimeSec + BALANCE_CONFIG.PRICE_WAR_DURATION_SEC,
          });
        } else if (cmd.choiceIndex === 1) {
          state.activeEffects.push({
            source: 'PRICE_WAR_HOLD',
            demandMul: BALANCE_CONFIG.PRICE_WAR_HOLD_DEMAND_MUL,
            priceMul: 1.0,
            expiresAtGameSec: state.gameTimeSec + BALANCE_CONFIG.PRICE_WAR_DURATION_SEC,
          });
        } else {
          if (state.cashIdr < BALANCE_CONFIG.PRICE_WAR_PROMO_COST_IDR) {
            break;
          }
          state.cashIdr = Math.max(
            0,
            Math.floor(state.cashIdr - BALANCE_CONFIG.PRICE_WAR_PROMO_COST_IDR),
          );
          state.activeEffects.push({
            source: 'PRICE_WAR_PROMO',
            demandMul: BALANCE_CONFIG.PRICE_WAR_PROMO_DEMAND_MUL,
            priceMul: 1.0,
            expiresAtGameSec: state.gameTimeSec + BALANCE_CONFIG.PRICE_WAR_DURATION_SEC,
          });
        }
        if (activeMatch) state.activeIncidentId = null;
        if (pendingMatch) state.pendingIncidentId = null;
        state.activeModal = null;
        state.stats.dramasHandled += 1;
      }
      break;
    }

    case 'RESUME_FROM_AFK': {
      if (state.activeModal === 'AFK_RESUME') {
        state.activeModal = null;
      }
      break;
    }
  }
}

export function stepSimulation(
  inputState: GameState,
  fixedDtSec: number,
  commands: readonly SimCommand[] = [],
  hazardsPaused = false,
): SimulationStepResult {
  const state = cloneState(inputState);
  const events: SimEvent[] = [];
  const safeDt = Number.isFinite(fixedDtSec) && fixedDtSec > 0 ? fixedDtSec : 0;

  for (const cmd of commands) {
    applyCommand(state, cmd, safeDt, events);
  }

  if (safeDt <= 0) {
    return { state, events };
  }

  // Movement runs when not blocked by modal
  if (state.activeModal === null) {
    for (const unit of state.units) {
      advanceUnitMovement(unit, safeDt);
    }
  }

  const prevDay = Math.floor(state.gameTimeSec / BALANCE_CONFIG.DAY_DURATION_SEC);
  state.gameTimeSec += safeDt;
  const nextDay = Math.floor(state.gameTimeSec / BALANCE_CONFIG.DAY_DURATION_SEC);

  // Weather transitions every 120s
  if (state.gameTimeSec >= state.weatherChangesAtSec) {
    state.weather = rollNextWeather(state);
    while (state.weatherChangesAtSec <= state.gameTimeSec) {
      state.weatherChangesAtSec += BALANCE_CONFIG.WEATHER_CHANGE_INTERVAL_SEC;
    }
  }

  // Prune expired timed effects
  if (state.activeEffects.length > 0) {
    state.activeEffects = state.activeEffects.filter((e) => e.expiresAtGameSec > state.gameTimeSec);
  }

  // Satpol countdown freezes during activeModal !== null OR hazardsPaused
  if (state.activeAlert !== null && !hazardsPaused && state.activeModal === null) {
    state.activeAlert.remainingSec = Math.max(0, state.activeAlert.remainingSec - safeDt);
    if (state.activeAlert.remainingSec <= 0) {
      state.cashIdr = Math.max(
        0,
        Math.floor(state.cashIdr - BALANCE_CONFIG.SATPOL_TIMEOUT_FINE_IDR),
      );
      const alertZone = state.activeAlert.zoneId;
      const player = getPlayerUnit(state);
      const playerZone = getZoneAtWorld(player.pos, DEFAULT_NAV_GRID);
      if (playerZone !== null && isStreetZone(playerZone, DISTRICT_MAP)) {
        relocateUnitToZone(player, 'SAFE_ALLEY');
      }
      for (const unit of state.units) {
        if (unit.kind === 'EBIKE_RIDER') {
          const z = getZoneAtWorld(unit.pos, DEFAULT_NAV_GRID);
          if (z === alertZone) {
            relocateUnitToZone(unit, 'SAFE_ALLEY');
          }
        }
      }
      state.activeAlert = null;
      state.stats.dramasHandled += 1;
      events.push({ type: 'AUDIO_CUE', cue: 'ALERT' });
    }
  }

  // Day boundary upkeep & loans
  if (nextDay > prevDay) {
    const daysElapsed = nextDay - prevDay;
    for (let i = 0; i < daysElapsed; i += 1) {
      processNewDay(state, events, hazardsPaused);
    }
  }

  // Fixed 0.1s economy accumulator stored inside GameState
  state.economyAccumSec += safeDt;
  while (state.economyAccumSec + 1e-9 >= BALANCE_CONFIG.ECONOMY_STEP_SEC) {
    state.economyAccumSec = Math.max(0, state.economyAccumSec - BALANCE_CONFIG.ECONOMY_STEP_SEC);

    for (const unit of state.units) {
      const cupsPerMin = computeEffectiveRate(unit, state);
      if (cupsPerMin <= 0 || unit.stockCups <= 0) {
        continue;
      }
      const probPerStep = (cupsPerMin / 60) * BALANCE_CONFIG.ECONOMY_STEP_SEC;
      if (drawRandom(state) < probPerStep) {
        sellOneCup(unit, state, events, false, 0);
      }
    }

    maybeTriggerDrama(state, events, hazardsPaused);
  }

  // Guarantee integer IDR invariant
  state.cashIdr = Number.isFinite(state.cashIdr) ? Math.max(0, Math.floor(state.cashIdr)) : 0;

  return { state, events };
}
