import { Inflate, deflateSync } from 'fflate';
import type {
  BusinessPhase,
  EquipmentTier,
  GameState,
  IncidentId,
  LoanKind,
  ModalKind,
  SaveEnvelope,
  SealedTier,
  UnitKind,
  WeatherKind,
  ZoneId,
} from '@contracts/types';

export const CURRENT_SCHEMA_VERSION = 1;
export const APP_VERSION = '1.0.0';
export const SAVE_STORAGE_KEY = 'starling_save_v1';
export const BACKUP_STORAGE_KEY = 'starling_save_v1_backup';
export const MAX_SAVE_CODE_LENGTH = 16_384;
export const MAX_INFLATED_BYTES = 262_144;

const VALID_PHASES = new Set<BusinessPhase>([
  'PHASE_1_STARLING',
  'PHASE_2_FLEET',
  'PHASE_3_CAFE',
]);
const VALID_UNIT_KINDS = new Set<UnitKind>([
  'STARLING_BIKE',
  'EBIKE_PLAYER',
  'EBIKE_RIDER',
  'SHOP_COUNTER',
]);
const VALID_EQUIPMENT = new Set<EquipmentTier>(['MANUAL_BREW', 'ESPRESSO']);
const VALID_ZONES = new Set<ZoneId>([
  'OFFICE_LOBBY',
  'PARK_CANTEEN',
  'BUS_STOP',
  'WHOLESALE_SUPPLIER',
  'COMPETITOR_CAFE',
  'SHOPHOUSE_INTERIOR',
  'SAFE_ALLEY',
]);
const VALID_WEATHERS = new Set<WeatherKind>(['SUNNY', 'RAIN', 'HOT']);
const VALID_MODALS = new Set<ModalKind>([
  'BREW_MINIGAME',
  'EVENT_MODAL',
  'PHONE_UI',
  'OFFLINE_SUMMARY',
  'SAVE_TRANSFER',
  'AFK_RESUME',
]);
const VALID_INCIDENTS = new Set<IncidentId>([
  'SATPOL_ZONE_ALERT',
  'PUNGLI_EXTORTION',
  'VIRAL_CUSTOMER',
  'COMPETITOR_PRICE_WAR',
]);
const VALID_LOANS = new Set<LoanKind>(['KASBON_PINJOL', 'KREDIT_UMKM']);
const VALID_SEALED_TIERS = new Set<SealedTier>(['NONE', 'FLEET', 'SHOP']);

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

export function computeCrc32Hex(bytes: Uint8Array): string {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = bytes[i] ?? 0;
    const tableVal = CRC32_TABLE[(crc ^ byte) & 0xff] ?? 0;
    crc = tableVal ^ (crc >>> 8);
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalize(item));
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const v = record[key];
      if (v !== undefined) {
        sorted[key] = canonicalize(v);
      }
    }
    return sorted;
  }
  return value;
}

export function canonicalStringify(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) {
    return null;
  }
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function inflateBounded(compressed: Uint8Array, maxBytes: number): Uint8Array | null {
  const chunks: Uint8Array[] = [];
  let total = 0;
  let exceeded = false;
  let finished = false;

  const inflater = new Inflate((chunk, final) => {
    total += chunk.byteLength;
    if (total > maxBytes) {
      exceeded = true;
      return;
    }
    chunks.push(chunk);
    if (final) {
      finished = true;
    }
  });

  try {
    inflater.push(compressed, true);
  } catch {
    return null;
  }

  if (exceeded || !finished) {
    return null;
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isNonNegInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
}

function hasAnyNonFiniteNumber(value: unknown): boolean {
  if (typeof value === 'number') {
    return !Number.isFinite(value);
  }
  if (Array.isArray(value)) {
    return value.some(hasAnyNonFiniteNumber);
  }
  if (value !== null && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).some(hasAnyNonFiniteNumber);
  }
  return false;
}

export function validateGameState(raw: unknown): raw is GameState {
  if (raw === null || typeof raw !== 'object' || hasAnyNonFiniteNumber(raw)) {
    return false;
  }
  const s = raw as Record<string, unknown>;
  if (!VALID_PHASES.has(s.phase as BusinessPhase)) return false;
  if (!isNonNegInt(s.cashIdr)) return false;
  if (!isFiniteNum(s.gameTimeSec) || s.gameTimeSec < 0) return false;
  if (!isFiniteNum(s.economyAccumSec) || s.economyAccumSec < 0) return false;
  if (!isFiniteNum(s.rngState)) return false;
  if (!VALID_WEATHERS.has(s.weather as WeatherKind)) return false;
  if (!isFiniteNum(s.weatherChangesAtSec)) return false;
  if (typeof s.playerUnitId !== 'string' || s.playerUnitId.length === 0) return false;
  if (!Array.isArray(s.units) || s.units.length === 0) return false;
  for (const u of s.units) {
    if (u === null || typeof u !== 'object') return false;
    const unit = u as Record<string, unknown>;
    const pos = unit.pos as Record<string, unknown> | undefined;
    if (
      typeof unit.id !== 'string' ||
      !VALID_UNIT_KINDS.has(unit.kind as UnitKind) ||
      !VALID_ZONES.has(unit.zoneId as ZoneId) ||
      !pos ||
      !isFiniteNum(pos.x) ||
      !isFiniteNum(pos.z) ||
      !Array.isArray(unit.path) ||
      !isNonNegInt(unit.stockCups) ||
      !isNonNegInt(unit.maxStockCups) ||
      !VALID_EQUIPMENT.has(unit.equipmentTier as EquipmentTier) ||
      typeof unit.hasSnackDisplay !== 'boolean' ||
      typeof unit.active !== 'boolean'
    ) {
      return false;
    }
    if (unit.consignmentCups !== undefined && !isNonNegInt(unit.consignmentCups)) {
      return false;
    }
  }
  if (!Array.isArray(s.loans)) return false;
  for (const l of s.loans) {
    if (l === null || typeof l !== 'object') return false;
    const loan = l as Record<string, unknown>;
    if (
      typeof loan.id !== 'string' ||
      !VALID_LOANS.has(loan.kind as LoanKind) ||
      !isNonNegInt(loan.remainingIdr) ||
      !isNonNegInt(loan.dailyInstallmentIdr) ||
      !isNonNegInt(loan.overdueDays)
    ) {
      return false;
    }
  }
  if (typeof s.isSealed !== 'boolean') return false;
  if (!VALID_SEALED_TIERS.has(s.sealedTier as SealedTier)) return false;
  if (!isNonNegInt(s.reclaimFeeIdr)) return false;
  if (typeof s.debtCollectorActive !== 'boolean') return false;
  if (s.activeModal !== null && !VALID_MODALS.has(s.activeModal as ModalKind)) return false;
  if (s.activeAlert !== null) {
    if (typeof s.activeAlert !== 'object') return false;
    const alert = s.activeAlert as Record<string, unknown>;
    if (!VALID_ZONES.has(alert.zoneId as ZoneId) || !isFiniteNum(alert.remainingSec)) return false;
  }
  if (s.activeIncidentId !== null && !VALID_INCIDENTS.has(s.activeIncidentId as IncidentId)) {
    return false;
  }
  if (s.pendingIncidentId !== null && !VALID_INCIDENTS.has(s.pendingIncidentId as IncidentId)) {
    return false;
  }
  if (!isFiniteNum(s.lastDramaAtSec) || !isFiniteNum(s.brewCooldownUntilSec)) return false;
  if (!Array.isArray(s.activeEffects)) return false;
  if (s.stats === null || typeof s.stats !== 'object') return false;
  const stats = s.stats as Record<string, unknown>;
  if (
    !isNonNegInt(stats.totalCupsSold) ||
    !isNonNegInt(stats.restockCount) ||
    !isNonNegInt(stats.dramasHandled) ||
    !isNonNegInt(stats.loanDefaults) ||
    !isFiniteNum(stats.firstBootMs) ||
    typeof stats.lastPlayDayKey !== 'string' ||
    typeof stats.day2Return !== 'boolean'
  ) {
    return false;
  }
  return true;
}

export function prepareStateForSave(state: GameState): GameState {
  return {
    ...state,
    cashIdr: Math.max(0, Math.floor(state.cashIdr)),
    units: state.units.map((u) => ({
      ...u,
      pos: { x: u.pos.x, z: u.pos.z },
      path: [],
    })),
    loans: state.loans.map((l) => ({ ...l })),
    activeAlert: state.activeAlert ? { ...state.activeAlert } : null,
    activeEffects: state.activeEffects.map((e) => ({ ...e })),
    stats: { ...state.stats },
  };
}

export function createSaveEnvelope(
  state: GameState,
  appVersion = APP_VERSION,
  savedAtMs = Date.now(),
): SaveEnvelope {
  const payload = prepareStateForSave(state);
  const payloadBytes = textEncoder.encode(canonicalStringify(payload));
  const checksum = computeCrc32Hex(payloadBytes);
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    appVersion,
    savedAtMs: Math.floor(savedAtMs),
    checksum,
    payload,
  };
}

export type EnvelopeValidationResult =
  | { ok: true; envelope: SaveEnvelope; isFutureVersion: false }
  | { ok: true; envelope: SaveEnvelope; isFutureVersion: true }
  | { ok: false; reason: string };

export function validateSaveEnvelope(raw: unknown): EnvelopeValidationResult {
  if (raw === null || typeof raw !== 'object') {
    return { ok: false, reason: 'INVALID_ENVELOPE' };
  }
  const env = raw as Record<string, unknown>;
  if (!isNonNegInt(env.schemaVersion) || env.schemaVersion < 1) {
    return { ok: false, reason: 'INVALID_SCHEMA_VERSION' };
  }
  if (env.schemaVersion > CURRENT_SCHEMA_VERSION) {
    return { ok: true, envelope: env as unknown as SaveEnvelope, isFutureVersion: true };
  }
  if (typeof env.appVersion !== 'string' || !isFiniteNum(env.savedAtMs)) {
    return { ok: false, reason: 'INVALID_METADATA' };
  }
  if (typeof env.checksum !== 'string' || !/^[0-9a-f]{8}$/.test(env.checksum)) {
    return { ok: false, reason: 'INVALID_CHECKSUM_FORMAT' };
  }
  if (!validateGameState(env.payload)) {
    return { ok: false, reason: 'INVALID_PAYLOAD_SCHEMA' };
  }
  const expectedChecksum = computeCrc32Hex(textEncoder.encode(canonicalStringify(env.payload)));
  if (expectedChecksum !== env.checksum) {
    return { ok: false, reason: 'PAYLOAD_CHECKSUM_MISMATCH' };
  }
  return { ok: true, envelope: env as unknown as SaveEnvelope, isFutureVersion: false };
}

export function encodeSaveCode(
  state: GameState,
  appVersion = APP_VERSION,
  savedAtMs = Date.now(),
): string {
  const envelope = createSaveEnvelope(state, appVersion, savedAtMs);
  const jsonBytes = textEncoder.encode(canonicalStringify(envelope));
  const codeCrc = computeCrc32Hex(jsonBytes);
  const compressed = deflateSync(jsonBytes, { level: 6 });
  return `ST1:${codeCrc}:${bytesToBase64Url(compressed)}`;
}

export type DecodeSaveCodeResult =
  | { ok: true; envelope: SaveEnvelope }
  | {
      ok: false;
      code:
        | 'EMPTY'
        | 'TOO_LONG'
        | 'INVALID_FORMAT'
        | 'DECOMPRESSION_FAILED'
        | 'CHECKSUM_MISMATCH'
        | 'FUTURE_VERSION'
        | 'INVALID_SCHEMA';
      message: string;
    };

export function decodeSaveCode(rawInput: string): DecodeSaveCodeResult {
  const cleaned = rawInput.replace(/[\s\u200B-\u200D\uFEFF]+/g, '');
  if (cleaned.length === 0) {
    return { ok: false, code: 'EMPTY', message: 'Kode save kosong.' };
  }
  if (cleaned.length > MAX_SAVE_CODE_LENGTH) {
    return {
      ok: false,
      code: 'TOO_LONG',
      message: `Kode save melebihi batas maksimum ${MAX_SAVE_CODE_LENGTH} karakter.`,
    };
  }

  const parts = cleaned.split(':');
  if (parts.length !== 3 || parts[0] !== 'ST1') {
    return { ok: false, code: 'INVALID_FORMAT', message: 'Format kode harus diawali ST1:.' };
  }

  const expectedCrc = (parts[1] ?? '').toLowerCase();
  const payloadB64 = parts[2] ?? '';
  if (!/^[0-9a-f]{8}$/.test(expectedCrc) || payloadB64.length === 0) {
    return { ok: false, code: 'INVALID_FORMAT', message: 'Header checksum ST1 tidak valid.' };
  }

  const compressed = base64UrlToBytes(payloadB64);
  if (compressed === null) {
    return { ok: false, code: 'INVALID_FORMAT', message: 'Encoding Base64URL rusak.' };
  }

  const inflated = inflateBounded(compressed, MAX_INFLATED_BYTES);
  if (inflated === null) {
    return {
      ok: false,
      code: 'DECOMPRESSION_FAILED',
      message: 'Data terkompresi rusak atau melebihi batas ukuran aman.',
    };
  }

  const actualCrc = computeCrc32Hex(inflated);
  if (actualCrc !== expectedCrc) {
    return {
      ok: false,
      code: 'CHECKSUM_MISMATCH',
      message: 'Checksum kode tidak cocok (kemungkinan terpotong saat disalin).',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(textDecoder.decode(inflated));
  } catch {
    return { ok: false, code: 'INVALID_SCHEMA', message: 'JSON save tidak valid.' };
  }

  const validation = validateSaveEnvelope(parsed);
  if (!validation.ok) {
    return {
      ok: false,
      code: 'INVALID_SCHEMA',
      message: `Struktur save tidak valid (${validation.reason}).`,
    };
  }
  if (validation.isFutureVersion) {
    return {
      ok: false,
      code: 'FUTURE_VERSION',
      message: 'Kode save berasal dari versi aplikasi yang lebih baru.',
    };
  }

  return { ok: true, envelope: validation.envelope };
}

export type LoadSaveResult =
  | { status: 'empty' }
  | { status: 'ok'; envelope: SaveEnvelope; restoredFromBackup: boolean }
  | { status: 'future_version'; rawJson: string; schemaVersion: number }
  | { status: 'corrupted' };

export class SaveManager {
  private memoryStore = new Map<string, string>();
  private _isMemoryFallback = false;
  private _isFutureVersionLocked = false;
  private _rawFutureSaveJson: string | null = null;
  private storageListener: ((e: StorageEvent) => void) | null = null;
  private readonly appVersion: string;

  constructor(appVersion = APP_VERSION) {
    this.appVersion = appVersion;
  }

  get isMemoryFallback(): boolean {
    return this._isMemoryFallback;
  }

  get isFutureVersionLocked(): boolean {
    return this._isFutureVersionLocked;
  }

  get rawFutureSaveJson(): string | null {
    return this._rawFutureSaveJson;
  }

  private safeGet(key: string): string | null {
    if (!this._isMemoryFallback) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        this._isMemoryFallback = true;
      }
    }
    return this.memoryStore.get(key) ?? null;
  }

  private safeSet(key: string, value: string): void {
    if (!this._isMemoryFallback) {
      try {
        window.localStorage.setItem(key, value);
        return;
      } catch {
        this._isMemoryFallback = true;
      }
    }
    this.memoryStore.set(key, value);
  }

  private safeRemove(key: string): void {
    if (!this._isMemoryFallback) {
      try {
        window.localStorage.removeItem(key);
        return;
      } catch {
        this._isMemoryFallback = true;
      }
    }
    this.memoryStore.delete(key);
  }

  flushNow(state: GameState, savedAtMs = Date.now()): boolean {
    if (this._isFutureVersionLocked) {
      return false;
    }
    const envelope = createSaveEnvelope(state, this.appVersion, savedAtMs);
    const serialized = canonicalStringify(envelope);
    const previous = this.safeGet(SAVE_STORAGE_KEY);
    if (previous !== null) {
      this.safeSet(BACKUP_STORAGE_KEY, previous);
    }
    this.safeSet(SAVE_STORAGE_KEY, serialized);
    return true;
  }

  private parseStoredRaw(raw: string | null): EnvelopeValidationResult | null {
    if (raw === null) {
      return null;
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      return validateSaveEnvelope(parsed);
    } catch {
      return { ok: false, reason: 'JSON_PARSE_ERROR' };
    }
  }

  load(): LoadSaveResult {
    const primaryRaw = this.safeGet(SAVE_STORAGE_KEY);
    const primaryParsed = this.parseStoredRaw(primaryRaw);

    if (primaryParsed !== null) {
      if (primaryParsed.ok && primaryParsed.isFutureVersion) {
        this._isFutureVersionLocked = true;
        this._rawFutureSaveJson = primaryRaw;
        return {
          status: 'future_version',
          rawJson: primaryRaw ?? '',
          schemaVersion: primaryParsed.envelope.schemaVersion,
        };
      }
      if (primaryParsed.ok) {
        return { status: 'ok', envelope: primaryParsed.envelope, restoredFromBackup: false };
      }
    }

    const backupRaw = this.safeGet(BACKUP_STORAGE_KEY);
    const backupParsed = this.parseStoredRaw(backupRaw);
    if (backupParsed !== null && backupParsed.ok && !backupParsed.isFutureVersion) {
      return { status: 'ok', envelope: backupParsed.envelope, restoredFromBackup: true };
    }

    if (primaryRaw === null && backupRaw === null) {
      return { status: 'empty' };
    }
    return { status: 'corrupted' };
  }

  restoreBackup(): SaveEnvelope | null {
    const backupRaw = this.safeGet(BACKUP_STORAGE_KEY);
    const backupParsed = this.parseStoredRaw(backupRaw);
    if (backupParsed !== null && backupParsed.ok && !backupParsed.isFutureVersion) {
      this._isFutureVersionLocked = false;
      this._rawFutureSaveJson = null;
      if (backupRaw !== null) {
        this.safeSet(SAVE_STORAGE_KEY, backupRaw);
      }
      return backupParsed.envelope;
    }
    return null;
  }

  clearSave(): void {
    this._isFutureVersionLocked = false;
    this._rawFutureSaveJson = null;
    this.safeRemove(SAVE_STORAGE_KEY);
    this.safeRemove(BACKUP_STORAGE_KEY);
  }

  startMultiTabListener(onExternalSave: () => void): void {
    this.stopMultiTabListener();
    if (typeof window === 'undefined') {
      return;
    }
    this.storageListener = (event: StorageEvent) => {
      if (event.key === SAVE_STORAGE_KEY && event.newValue !== null) {
        onExternalSave();
      }
    };
    window.addEventListener('storage', this.storageListener);
  }

  stopMultiTabListener(): void {
    if (this.storageListener !== null && typeof window !== 'undefined') {
      window.removeEventListener('storage', this.storageListener);
      this.storageListener = null;
    }
  }
}
