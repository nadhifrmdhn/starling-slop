// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SaveEnvelope } from '@contracts/types';
import { AudioManager } from '@runtime/audioManager';
import { GameController } from '@runtime/gameController';
import {
  BACKUP_STORAGE_KEY,
  MAX_SAVE_CODE_LENGTH,
  SAVE_STORAGE_KEY,
  SaveManager,
  computeCrc32Hex,
  decodeSaveCode,
  encodeSaveCode,
  validateSaveEnvelope,
} from '@runtime/saveManager';
import { createInitialState } from '@sim/simulation';
import saveV1Fixture from '../fixtures/save_v1.json';

describe('saveManager codec, IEEE 802.3 CRC32, and persistence invariants', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('matches standard IEEE 802.3 CRC32 check vector ("123456789" -> cbf43926)', () => {
    const bytes = new TextEncoder().encode('123456789');
    expect(computeCrc32Hex(bytes)).toBe('cbf43926');
  });

  it('round-trips ST1: fflate + CRC32 code, clears transient paths, and sanitizes whitespace/zero-width chars', () => {
    const state = createInitialState(1234, 1_766_000_000_000);
    state.cashIdr = 195_000;
    state.units[0]!.path = [
      { col: 5, row: 7 },
      { col: 5, row: 6 },
    ];

    const code = encodeSaveCode(state, '1.0.0', 1_766_000_005_000);
    expect(code.startsWith('ST1:')).toBe(true);
    expect(code.length).toBeLessThan(MAX_SAVE_CODE_LENGTH);

    // Inject spaces, newlines, and zero-width characters (simulating chat copy-paste)
    const dirtyCode = `  \uFEFF${code.slice(0, 18)} \r\n\u200B ${code.slice(18, 45)}\t\u200D${code.slice(45)}  \n`;
    const decoded = decodeSaveCode(dirtyCode);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.envelope.schemaVersion).toBe(1);
      expect(decoded.envelope.payload.cashIdr).toBe(195_000);
      expect(decoded.envelope.payload.units[0]?.path).toEqual([]);
    }
  });

  it('rejects corrupted codes, mismatched checksums, malformed prefixes, and >16384 chars without mutating active state', () => {
    const state = createInitialState(4321, 1_766_000_000_000);
    const validCode = encodeSaveCode(state, '1.0.0', 1_766_000_001_000);

    // 1. Oversized input (> 16,384 chars) rejected before decompression
    const oversized = `ST1:00000000:${'A'.repeat(MAX_SAVE_CODE_LENGTH)}`;
    const tooLongRes = decodeSaveCode(oversized);
    expect(tooLongRes.ok).toBe(false);
    if (!tooLongRes.ok) {
      expect(tooLongRes.code).toBe('TOO_LONG');
    }

    // 2. Wrong checksum
    const parts = validCode.split(':');
    const badCrcCode = `ST1:deadbeef:${parts[2]}`;
    const badCrcRes = decodeSaveCode(badCrcCode);
    expect(badCrcRes.ok).toBe(false);
    if (!badCrcRes.ok) {
      expect(badCrcRes.code).toBe('CHECKSUM_MISMATCH');
    }

    // 3. Truncated/corrupted payload
    const truncatedRes = decodeSaveCode(validCode.slice(0, validCode.length - 10));
    expect(truncatedRes.ok).toBe(false);

    // 4. Wrong prefix
    const badPrefixRes = decodeSaveCode(`ST2:00000000:${parts[2]}`);
    expect(badPrefixRes.ok).toBe(false);
    if (!badPrefixRes.ok) {
      expect(badPrefixRes.code).toBe('INVALID_FORMAT');
    }

    // 5. Importing invalid code via GameController does NOT alter active state
    const controller = new GameController({
      saveManager: new SaveManager('1.0.0'),
      audioManager: new AudioManager({ disabled: true }),
      nowFn: () => 1_766_000_000_000,
    });
    const beforeCash = controller.getState().cashIdr;
    const importRes = controller.importSaveCode(badCrcCode);
    expect(importRes.ok).toBe(false);
    expect(controller.getState().cashIdr).toBe(beforeCash);
    controller.dispose();
  });

  it('loads tests/fixtures/save_v1.json regression fixture cleanly', () => {
    const validated = validateSaveEnvelope(saveV1Fixture);
    expect(validated.ok).toBe(true);
    if (validated.ok) {
      expect(validated.isFutureVersion).toBe(false);
      expect(validated.envelope.schemaVersion).toBe(1);
      expect(validated.envelope.payload.phase).toBe('PHASE_2_FLEET');
      expect(validated.envelope.payload.units).toHaveLength(3);
      expect(validated.envelope.payload.loans).toHaveLength(1);
    }

    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(saveV1Fixture));
    const manager = new SaveManager('1.0.0');
    const loaded = manager.load();
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') {
      expect(loaded.restoredFromBackup).toBe(false);
      expect(loaded.envelope.payload.cashIdr).toBe(245_000);
    }
  });

  it('locks auto-save on future schemaVersion (> 1) without overwriting stored data', () => {
    const futureEnvelope: SaveEnvelope = {
      ...(saveV1Fixture as unknown as SaveEnvelope),
      schemaVersion: 2,
    };
    const rawFuture = JSON.stringify(futureEnvelope);
    window.localStorage.setItem(SAVE_STORAGE_KEY, rawFuture);

    const manager = new SaveManager('1.0.0');
    const loaded = manager.load();
    expect(loaded.status).toBe('future_version');
    expect(manager.isFutureVersionLocked).toBe(true);
    expect(manager.rawFutureSaveJson).toBe(rawFuture);

    // flushNow must refuse to overwrite newer save
    const newState = createInitialState(1, 1_766_000_000_000);
    expect(manager.flushNow(newState)).toBe(false);
    expect(window.localStorage.getItem(SAVE_STORAGE_KEY)).toBe(rawFuture);
  });

  it('automatically backs up previous save and recovers from backup when primary slot is corrupted', () => {
    const manager = new SaveManager('1.0.0');
    const s1 = createInitialState(10, 1_766_000_000_000);
    s1.cashIdr = 55_000;
    expect(manager.flushNow(s1, 1_766_000_001_000)).toBe(true);

    const s2 = createInitialState(10, 1_766_000_000_000);
    s2.cashIdr = 99_000;
    expect(manager.flushNow(s2, 1_766_000_002_000)).toBe(true);

    // Backup slot should hold s1 (55,000)
    expect(window.localStorage.getItem(BACKUP_STORAGE_KEY)).not.toBeNull();

    // Corrupt primary slot
    window.localStorage.setItem(SAVE_STORAGE_KEY, '{"broken": NaN');

    const loaded = manager.load();
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') {
      expect(loaded.restoredFromBackup).toBe(true);
      expect(loaded.envelope.payload.cashIdr).toBe(55_000);
    }

    const explicitlyRestored = manager.restoreBackup();
    expect(explicitlyRestored?.payload.cashIdr).toBe(55_000);
  });

  it('falls back to in-memory storage on QuotaExceededError and SecurityError', () => {
    const quotaErr = new DOMException('Quota exceeded', 'QuotaExceededError');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw quotaErr;
    });

    const manager = new SaveManager('1.0.0');
    const s = createInitialState(22, 1_766_000_000_000);
    s.cashIdr = 77_000;
    expect(manager.flushNow(s, 1_766_000_005_000)).toBe(true);
    expect(manager.isMemoryFallback).toBe(true);

    const loaded = manager.load();
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') {
      expect(loaded.envelope.payload.cashIdr).toBe(77_000);
    }

    vi.restoreAllMocks();
    const secErr = new DOMException('Blocked', 'SecurityError');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw secErr;
    });

    const manager2 = new SaveManager('1.0.0');
    expect(manager2.load().status).toBe('empty');
    expect(manager2.isMemoryFallback).toBe(true);
  });

  it('detects multi-tab storage events and builds 4-field pre-filled playtest form URLs', () => {
    const manager = new SaveManager('1.0.0');
    const onExternalSave = vi.fn();
    manager.startMultiTabListener(onExternalSave);

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: SAVE_STORAGE_KEY,
        newValue: JSON.stringify(saveV1Fixture),
      }),
    );
    expect(onExternalSave).toHaveBeenCalledTimes(1);
    manager.stopMultiTabListener();

    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(saveV1Fixture));
    const controller = new GameController({
      saveManager: new SaveManager('1.0.0'),
      audioManager: new AudioManager({ disabled: true }),
      nowFn: () => 1_766_016_300_000,
    });
    const url = new URL(controller.buildPlaytestFormUrl('https://tally.so/r/test'));
    expect(url.searchParams.get('phase')).toBe('PHASE_2_FLEET');
    expect(url.searchParams.get('daysPlayed')).toBe('3');
    expect(url.searchParams.get('day2Return')).toBe('true');
    expect(url.searchParams.get('appVersion')).toBe('1.0.0');

    const debugSnap = controller.buildDebugSnapshot();
    expect(debugSnap.phase).toBe('PHASE_2_FLEET');
    expect(debugSnap.appVersion).toBe('1.0.0');
    controller.dispose();
  });
});
