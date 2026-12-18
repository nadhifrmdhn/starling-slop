import type {
  BusinessPhase,
  EquipmentTier,
  IncidentId,
  LoanKind,
  UnitKind,
  WeatherKind,
  ZoneId,
} from '@contracts/types';

export interface UnitSpec {
  kind: UnitKind;
  label: string;
  wholesaleCostIdr: number;
  sellPriceIdr: number;
  espressoSellPriceIdr?: number;
  maxStockCups: number;
  baseCupsPerMin: number;
  espressoCupsPerMin?: number;
  speedMps: number;
  dailyUpkeepIdr: number;
  isOutdoor: boolean;
}

export interface LoanSpec {
  kind: LoanKind;
  label: string;
  minPhase: BusinessPhase;
  principalIdr: number;
  totalRepayIdr: number;
  dailyInstallmentIdr: number;
  termDays: number;
}

export interface WeatherSpec {
  kind: WeatherKind;
  label: string;
  weight: number;
  outdoorDemandMul: number;
  indoorDemandMul: number;
  outdoorMarginDeltaIdr: number;
  effectSummary: string;
}

export interface IncidentChoiceSpec {
  index: number;
  label: string;
  comedyLine: string;
  effectTag: string;
}

export interface IncidentSpec {
  id: IncidentId;
  title: string;
  description: string;
  minPhase: BusinessPhase;
  requiresStreetZone: boolean;
  isNonBlockingBanner: boolean;
  choices: IncidentChoiceSpec[];
}

export const BALANCE_CONFIG = {
  // Time & Rush Hours (1 in-game day = 300 real seconds)
  DAY_DURATION_SEC: 300,
  MORNING_END_SEC: 100, // 0–100s peak OFFICE_LOBBY
  NOON_END_SEC: 200, // 100–200s peak PARK_CANTEEN; 200–300s peak BUS_STOP
  PEAK_ZONE_DEMAND_MUL: 1.5,
  NON_PEAK_DEMAND_MUL: 1.0,
  SAFE_ALLEY_DEMAND_MUL: 0.4,
  ECONOMY_STEP_SEC: 0.1,

  // Offline Catch-Up Rules
  MAX_OFFLINE_SEC: 14_400, // 4 hours
  OFFLINE_EFFICIENCY: 0.5,
  OFFLINE_AVG_WEATHER_MUL: 0.9,
  OFFLINE_MODAL_MIN_ELAPSED_SEC: 120,

  // Starting State
  INITIAL_CASH_IDR: 15_000,
  INITIAL_STOCK_CUPS: 30,

  // Progression & Upgrades (Integer IDR)
  EBIKE_UPGRADE_COST_IDR: 180_000,
  MAX_RIDERS: 3,
  RIDER_HIRE_COSTS_IDR: [120_000, 180_000, 250_000] as readonly number[],
  SHOPHOUSE_RENT_COST_IDR: 650_000,
  ESPRESSO_UPGRADE_COST_IDR: 400_000,
  SNACK_DISPLAY_COST_IDR: 220_000,
  SNACK_DISPLAY_BONUS_IDR: 4_000,

  // Restock & Emergency Consignment
  MIN_RESTOCK_CUPS: 5,
  EMERGENCY_CONSIGNMENT_CUPS: 10,
  CONSIGNMENT_AGENT_CUT: 0.4, // 40% setoran agen

  // Weather
  WEATHER_CHANGE_INTERVAL_SEC: 120,
  HOT_WEATHER_ICE_COST_IDR: 500,

  // Manual Brew Mini-Game
  BREW_CYCLE_SEC: 2.0,
  BREW_HIT_MIN: 0.38,
  BREW_HIT_MAX: 0.62,
  BREW_COOLDOWN_SEC: 5,
  BREW_TIP_MULTIPLIER: 0.4, // +40% tips

  // Loans, Debt Collector & Temporary Seal
  LOAN_GRACE_DAYS: 2,
  DEBT_COLLECTOR_DEMAND_MUL: 0.75, // -25% demand
  RECLAIM_FEE_PROFIT_CUP_CAP: 15,

  // Drama Director & Incident Numbers
  DRAMA_COOLDOWN_SEC: 90,
  DRAMA_MIN_RESTOCK_COUNT: 1,
  DRAMA_CHECK_PROB_PER_SEC: 0.08,
  SATPOL_DURATION_SEC: 15,
  SATPOL_NEGOTIATE_COST_IDR: 15_000,
  SATPOL_TIMEOUT_FINE_IDR: 35_000,
  PUNGLI_PAY_COST_IDR: 10_000,
  PUNGLI_NEGO_FAIL_COST_IDR: 20_000,
  VIRAL_HIT_TIP_IDR: 25_000,
  VIRAL_BOOST_DEMAND_MUL: 1.5,
  VIRAL_BOOST_DURATION_SEC: 60,
  VIRAL_PENALTY_DEMAND_MUL: 0.85,
  VIRAL_PENALTY_DURATION_SEC: 45,
  PRICE_WAR_DISCOUNT_PRICE_MUL: 0.8,
  PRICE_WAR_HOLD_DEMAND_MUL: 0.8,
  PRICE_WAR_PROMO_COST_IDR: 20_000,
  PRICE_WAR_PROMO_DEMAND_MUL: 1.25,
  PRICE_WAR_DURATION_SEC: 60,
} as const;

export const UNIT_SPECS: Record<UnitKind, UnitSpec> = {
  STARLING_BIKE: {
    kind: 'STARLING_BIKE',
    label: 'Sepeda Starling',
    wholesaleCostIdr: 2_000,
    sellPriceIdr: 5_000,
    maxStockCups: 30,
    baseCupsPerMin: 4.0,
    speedMps: 4.0,
    dailyUpkeepIdr: 0,
    isOutdoor: true,
  },
  EBIKE_PLAYER: {
    kind: 'EBIKE_PLAYER',
    label: 'Sepeda Listrik Kopi',
    wholesaleCostIdr: 3_000,
    sellPriceIdr: 8_000,
    maxStockCups: 50,
    baseCupsPerMin: 6.0,
    speedMps: 6.0,
    dailyUpkeepIdr: 0,
    isOutdoor: true,
  },
  EBIKE_RIDER: {
    kind: 'EBIKE_RIDER',
    label: 'Rider Armada',
    wholesaleCostIdr: 3_000,
    sellPriceIdr: 8_000,
    maxStockCups: 40,
    baseCupsPerMin: 4.5,
    speedMps: 5.0,
    dailyUpkeepIdr: 15_000,
    isOutdoor: true,
  },
  SHOP_COUNTER: {
    kind: 'SHOP_COUNTER',
    label: 'Meja Bar Ruko',
    wholesaleCostIdr: 4_000,
    sellPriceIdr: 14_000,
    espressoSellPriceIdr: 22_000,
    maxStockCups: 120,
    baseCupsPerMin: 8.0,
    espressoCupsPerMin: 11.0,
    speedMps: 0,
    dailyUpkeepIdr: 45_000,
    isOutdoor: false,
  },
};

export const LOAN_CATALOG: Record<LoanKind, LoanSpec> = {
  KASBON_PINJOL: {
    kind: 'KASBON_PINJOL',
    label: 'Kasbon Agen / Pinjol Kilat',
    minPhase: 'PHASE_1_STARLING',
    principalIdr: 80_000,
    totalRepayIdr: 100_000,
    dailyInstallmentIdr: 50_000,
    termDays: 2,
  },
  KREDIT_UMKM: {
    kind: 'KREDIT_UMKM',
    label: 'Kredit UMKM Kopi',
    minPhase: 'PHASE_2_FLEET',
    principalIdr: 350_000,
    totalRepayIdr: 402_500,
    dailyInstallmentIdr: 80_500,
    termDays: 5,
  },
};

export const WEATHER_WEIGHTS: Record<WeatherKind, WeatherSpec> = {
  SUNNY: {
    kind: 'SUNNY',
    label: 'Cerah',
    weight: 0.6,
    outdoorDemandMul: 1.0,
    indoorDemandMul: 1.0,
    outdoorMarginDeltaIdr: 0,
    effectSummary: 'Normal (1.0x)',
  },
  RAIN: {
    kind: 'RAIN',
    label: 'Hujan',
    weight: 0.25,
    outdoorDemandMul: 0.6,
    indoorDemandMul: 1.0,
    outdoorMarginDeltaIdr: 0,
    effectSummary: 'Luar ruang -40%, Ruko normal',
  },
  HOT: {
    kind: 'HOT',
    label: 'Panas Terik',
    weight: 0.15,
    outdoorDemandMul: 1.2,
    indoorDemandMul: 1.0,
    outdoorMarginDeltaIdr: -BALANCE_CONFIG.HOT_WEATHER_ICE_COST_IDR,
    effectSummary: 'Luar ruang +20%, es -Rp 500/gelas',
  },
};

export const INCIDENTS_CONFIG: Record<IncidentId, IncidentSpec> = {
  SATPOL_ZONE_ALERT: {
    id: 'SATPOL_ZONE_ALERT',
    title: 'Razia Satpol-X!',
    description: 'Patroli ketertiban parodi mendekati trotoar kawasan perkantoran.',
    minPhase: 'PHASE_1_STARLING',
    requiresStreetZone: true,
    isNonBlockingBanner: true,
    choices: [
      {
        index: 0,
        label: 'Pindah ke Gang Aman',
        comedyLine: 'Ngacir dulu ke gang belakang sebelum kena foto!',
        effectTag: 'Rp 0 · Pindah unit jalanan ke Gang Aman',
      },
      {
        index: 1,
        label: 'Negosiasi Kopi Hangat',
        comedyLine: 'Traktir ngopi biar tetap boleh ngetem.',
        effectTag: '-Rp 15.000 · Tetap di posisi',
      },
    ],
  },
  PUNGLI_EXTORTION: {
    id: 'PUNGLI_EXTORTION',
    title: 'Uang Keamanan Parodi',
    description: 'Bang Jago penguasa parkiran menagih iuran keamanan dadakan di lokasi ngetem.',
    minPhase: 'PHASE_1_STARLING',
    requiresStreetZone: true,
    isNonBlockingBanner: false,
    choices: [
      {
        index: 0,
        label: 'Bayar Iuran',
        comedyLine: 'Biar adem ayem, kasih uang rokok saja.',
        effectTag: '-Rp 10.000 · Aman lanjut jualan',
      },
      {
        index: 1,
        label: 'Nego Candaan',
        comedyLine: 'Ajak ngobrol soal nasib pekerja lapangan.',
        effectTag: '50% Rp 0 / 50% -Rp 20.000',
      },
      {
        index: 2,
        label: 'Pindah Lokasi',
        comedyLine: 'Minggir ke gang aman daripada ribut.',
        effectTag: 'Rp 0 · Pindah ke Gang Aman',
      },
    ],
  },
  VIRAL_CUSTOMER: {
    id: 'VIRAL_CUSTOMER',
    title: 'Food Vlogger Dadakan!',
    description: 'Konten kreator kopi minta racikan spesial sambil live streaming 200 penonton.',
    minPhase: 'PHASE_1_STARLING',
    requiresStreetZone: false,
    isNonBlockingBanner: false,
    choices: [
      {
        index: 0,
        label: 'Terima Tantangan Racik',
        comedyLine: 'Buktikan skill racik 1 jempol di depan kamera!',
        effectTag: 'Mini-game · Tepat: +50% ramai 60 dtk & +Rp 25.000 / Meleset: -15% ramai 45 dtk',
      },
      {
        index: 1,
        label: 'Tolak Sopan',
        comedyLine: 'Maaf Kak, lagi fokus antrean reguler dulu.',
        effectTag: '-15% permintaan selama 45 detik',
      },
    ],
  },
  COMPETITOR_PRICE_WAR: {
    id: 'COMPETITOR_PRICE_WAR',
    title: 'Perang Harga Kafe Sebelah!',
    description: 'Kedai kompetitor memasang spanduk promo gila-gilaan tepat di seberang jalan.',
    minPhase: 'PHASE_2_FLEET',
    requiresStreetZone: false,
    isNonBlockingBanner: false,
    choices: [
      {
        index: 0,
        label: 'Ikut Diskon',
        comedyLine: 'Turunkan harga sementara demi jaga pelanggan.',
        effectTag: '-20% harga jual selama 60 detik',
      },
      {
        index: 1,
        label: 'Jaga Kualitas',
        comedyLine: 'Pertahankan harga dan rasa andalan.',
        effectTag: '-20% permintaan selama 60 detik',
      },
      {
        index: 2,
        label: 'Promo Balik',
        comedyLine: 'Bagi voucher kopi pagi di sekitar lobi kantor!',
        effectTag: '-Rp 20.000 · +25% permintaan selama 60 detik',
      },
    ],
  },
};

export function getPhaseRank(phase: BusinessPhase): number {
  switch (phase) {
    case 'PHASE_1_STARLING':
      return 1;
    case 'PHASE_2_FLEET':
      return 2;
    case 'PHASE_3_CAFE':
      return 3;
  }
}

export function getPeakZoneForTime(gameTimeSec: number): ZoneId {
  const timeOfDay = ((gameTimeSec % BALANCE_CONFIG.DAY_DURATION_SEC) + BALANCE_CONFIG.DAY_DURATION_SEC) %
    BALANCE_CONFIG.DAY_DURATION_SEC;
  if (timeOfDay < BALANCE_CONFIG.MORNING_END_SEC) {
    return 'OFFICE_LOBBY';
  }
  if (timeOfDay < BALANCE_CONFIG.NOON_END_SEC) {
    return 'PARK_CANTEEN';
  }
  return 'BUS_STOP';
}

export function getUnitSellPriceIdr(
  kind: UnitKind,
  equipmentTier: EquipmentTier,
  hasSnackDisplay: boolean,
): number {
  const spec = UNIT_SPECS[kind];
  let base = spec.sellPriceIdr;
  if (kind === 'SHOP_COUNTER' && equipmentTier === 'ESPRESSO' && spec.espressoSellPriceIdr !== undefined) {
    base = spec.espressoSellPriceIdr;
  }
  if (kind === 'SHOP_COUNTER' && hasSnackDisplay) {
    base += BALANCE_CONFIG.SNACK_DISPLAY_BONUS_IDR;
  }
  return base;
}

export function getUnitBaseCupsPerMin(kind: UnitKind, equipmentTier: EquipmentTier): number {
  const spec = UNIT_SPECS[kind];
  if (kind === 'SHOP_COUNTER' && equipmentTier === 'ESPRESSO' && spec.espressoCupsPerMin !== undefined) {
    return spec.espressoCupsPerMin;
  }
  return spec.baseCupsPerMin;
}

export function getMinRestockCostIdr(playerUnitKind: UnitKind): number {
  return BALANCE_CONFIG.MIN_RESTOCK_CUPS * UNIT_SPECS[playerUnitKind].wholesaleCostIdr;
}

export function getPlayerBikeNetProfitPerCup(playerUnitKind: UnitKind): number {
  const spec = UNIT_SPECS[playerUnitKind];
  return Math.max(1, spec.sellPriceIdr - spec.wholesaleCostIdr);
}

export const PHASE_ORDER: readonly BusinessPhase[] = [
  'PHASE_1_STARLING',
  'PHASE_2_FLEET',
  'PHASE_3_CAFE',
];

export const RUSH_ZONES: readonly ZoneId[] = ['OFFICE_LOBBY', 'PARK_CANTEEN', 'BUS_STOP'];

export const ALL_ZONES: readonly ZoneId[] = [
  'OFFICE_LOBBY',
  'PARK_CANTEEN',
  'BUS_STOP',
  'WHOLESALE_SUPPLIER',
  'COMPETITOR_CAFE',
  'SHOPHOUSE_INTERIOR',
  'SAFE_ALLEY',
];
