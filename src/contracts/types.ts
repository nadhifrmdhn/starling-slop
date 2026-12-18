export type BusinessPhase = 'PHASE_1_STARLING' | 'PHASE_2_FLEET' | 'PHASE_3_CAFE';

export type UnitKind = 'STARLING_BIKE' | 'EBIKE_PLAYER' | 'EBIKE_RIDER' | 'SHOP_COUNTER';

export type EquipmentTier = 'MANUAL_BREW' | 'ESPRESSO';

export type ZoneId =
  | 'OFFICE_LOBBY'
  | 'PARK_CANTEEN'
  | 'BUS_STOP'
  | 'WHOLESALE_SUPPLIER'
  | 'COMPETITOR_CAFE'
  | 'SHOPHOUSE_INTERIOR'
  | 'SAFE_ALLEY';

export type WeatherKind = 'SUNNY' | 'RAIN' | 'HOT';

export type ModalKind =
  | 'BREW_MINIGAME'
  | 'EVENT_MODAL'
  | 'PHONE_UI'
  | 'OFFLINE_SUMMARY'
  | 'SAVE_TRANSFER'
  | 'AFK_RESUME';

export type IncidentId =
  | 'SATPOL_ZONE_ALERT'
  | 'PUNGLI_EXTORTION'
  | 'VIRAL_CUSTOMER'
  | 'COMPETITOR_PRICE_WAR';

export type LoanKind = 'KASBON_PINJOL' | 'KREDIT_UMKM';

export type SealedTier = 'NONE' | 'FLEET' | 'SHOP';

export type AudioCue = 'COIN' | 'BELL' | 'BREW_OK' | 'ALERT' | 'NOTIFY';

export type TimedEffectSource =
  | 'VIRAL_BOOST'
  | 'VIRAL_PENALTY'
  | 'PRICE_WAR_DISCOUNT'
  | 'PRICE_WAR_HOLD'
  | 'PRICE_WAR_PROMO';

export interface GridCoord {
  col: number;
  row: number;
}

export interface WorldPos2D {
  x: number;
  z: number;
}

export interface SalesUnit {
  id: string;
  kind: UnitKind;
  zoneId: ZoneId;
  pos: WorldPos2D;
  path: GridCoord[];
  stockCups: number;
  maxStockCups: number;
  equipmentTier: EquipmentTier;
  hasSnackDisplay: boolean;
  active: boolean;
  consignmentCups?: number;
}

export interface LoanRecord {
  id: string;
  kind: LoanKind;
  remainingIdr: number;
  dailyInstallmentIdr: number;
  overdueDays: number;
}

export interface SatpolAlert {
  zoneId: ZoneId;
  remainingSec: number; // Starts at 15s; freezes when activeModal !== null || hazardsPaused
}

export interface TimedEffect {
  source: TimedEffectSource;
  demandMul: number;
  priceMul: number;
  expiresAtGameSec: number;
}

export interface GameStats {
  totalCupsSold: number;
  restockCount: number;
  dramasHandled: number;
  loanDefaults: number;
  firstBootMs: number;
  lastPlayDayKey: string;
  day2Return: boolean;
}

export interface GameState {
  phase: BusinessPhase;
  cashIdr: number; // Always integer >= 0 (Math.floor)
  gameTimeSec: number; // Monotonic; day = floor(gameTimeSec / 300) + 1
  economyAccumSec: number; // 0.1s economy step accumulator (stored in state, not global)
  rngState: number; // Seeded Mulberry32 PRNG state for deterministic simulation
  weather: WeatherKind;
  weatherChangesAtSec: number;
  playerUnitId: string;
  units: SalesUnit[];
  loans: LoanRecord[];
  isSealed: boolean;
  sealedTier: SealedTier;
  reclaimFeeIdr: number;
  debtCollectorActive: boolean;
  activeModal: ModalKind | null;
  activeAlert: SatpolAlert | null;
  activeIncidentId: IncidentId | null;
  pendingIncidentId: IncidentId | null; // At most 1 queued Smartphone notification
  lastDramaAtSec: number; // Cooldown >= 90 active seconds
  brewCooldownUntilSec: number; // 5s cooldown after manual brew mini-game
  activeEffects: TimedEffect[];
  stats: GameStats;
}

export type SimCommand =
  | { type: 'MOVE_TO_CELL'; col: number; row: number }
  | { type: 'MOVE_VECTOR'; dx: number; dz: number }
  | { type: 'RESTOCK_PLAYER'; emergencyConsignment?: boolean }
  | { type: 'RESTOCK_ALL_UNITS' }
  | { type: 'UPGRADE_EBIKE' }
  | { type: 'HIRE_RIDER'; zoneId: ZoneId }
  | { type: 'ASSIGN_RIDER_ZONE'; unitId: string; zoneId: ZoneId }
  | { type: 'RENT_SHOPHOUSE' }
  | { type: 'UPGRADE_ESPRESSO' }
  | { type: 'BUY_SNACK_DISPLAY' }
  | { type: 'TAKE_LOAN'; kind: LoanKind }
  | { type: 'PAY_RECLAIM_FEE' }
  | { type: 'OPEN_MODAL'; modal: ModalKind }
  | { type: 'CLOSE_MODAL' }
  | { type: 'START_BREW_MINIGAME'; viralContext?: boolean }
  | { type: 'COMPLETE_BREW_MINIGAME'; hit: boolean; viralContext?: boolean }
  | { type: 'RESOLVE_SATPOL'; action: 'RELOCATE_SAFE_ALLEY' | 'NEGOTIATE' }
  | { type: 'RESOLVE_INCIDENT'; incidentId: IncidentId; choiceIndex: number }
  | { type: 'RESUME_FROM_AFK' };

export type SimEvent =
  | { type: 'SALE_COMPLETED'; unitId: string; amountIdr: number; isManualBrew: boolean }
  | { type: 'PHASE_CHANGED'; phase: BusinessPhase }
  | { type: 'INCIDENT_TRIGGERED'; incidentId: IncidentId }
  | { type: 'SEAL_STATE_CHANGED'; isSealed: boolean; reclaimFeeIdr: number }
  | { type: 'AUDIO_CUE'; cue: AudioCue };

export interface SaveEnvelope {
  schemaVersion: number; // 1
  appVersion: string;
  savedAtMs: number;
  checksum: string; // IEEE 802.3 CRC32 (8-char lowercase hex) over UTF-8 canonical JSON payload
  payload: GameState; // Transient path arrays cleared before serialization
}

export interface OfflineUnitSummary {
  unitId: string;
  kind: UnitKind;
  cupsSold: number;
  revenueIdr: number;
}

export interface OfflineSummary {
  rawElapsedSec: number;
  clampedElapsedSec: number;
  wasCapped: boolean;
  totalCupsSold: number;
  totalRevenueIdr: number;
  perUnit: OfflineUnitSummary[];
  shouldShowModal: boolean;
}

export type AssetId =
  | 'STARLING_BIKE'
  | 'EBIKE_PLAYER'
  | 'EBIKE_RIDER'
  | 'CUSTOMER'
  | 'OFFICE_BUILDING'
  | 'PARK_KIOSK'
  | 'BUS_SHELTER'
  | 'WHOLESALE_DEPOT'
  | 'COMPETITOR_BUILDING'
  | 'SHOPHOUSE_BUILDING'
  | 'SHOP_COUNTER'
  | 'ESPRESSO_MACHINE'
  | 'SNACK_DISPLAY'
  | 'TREE_PROP'
  | 'SAFE_ALLEY_SIGN';

export interface ZoneBounds {
  id: ZoneId;
  label: string;
  col: number;
  row: number;
  w: number;
  h: number;
  isStreetZone: boolean;
  serviceCell: GridCoord;
}

export interface StructurePlacement {
  id: string;
  assetId: AssetId;
  col: number;
  row: number;
  footprintMeters: [number, number, number];
  colorHex: string;
  zoneId?: ZoneId;
  hasInteriorCutaway?: boolean;
}

export interface DistrictMapData {
  cols: number;
  rows: number;
  cellSizeMeters: number;
  playerSpawn: GridCoord;
  shophouseEntrance: GridCoord;
  blockedCells: GridCoord[];
  zones: Record<ZoneId, ZoneBounds>;
  structures: StructurePlacement[];
}
