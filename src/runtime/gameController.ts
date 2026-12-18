import type {
  BusinessPhase,
  GameState,
  IncidentId,
  OfflineSummary,
  SimCommand,
  SimEvent,
  WeatherKind,
} from '@contracts/types';
import { BALANCE_CONFIG, UNIT_SPECS } from '@data/config';
import { DEFAULT_NAV_GRID, DISTRICT_MAP, cellToWorld } from '@sim/navGrid';
import { simulateOffline } from '@sim/offlineResolver';
import {
  createInitialState,
  formatUtcDayKey,
  getPlayerUnit,
  stepSimulation,
} from '@sim/simulation';
import { AudioManager } from './audioManager';
import {
  APP_VERSION,
  SaveManager,
  decodeSaveCode,
  encodeSaveCode,
  type DecodeSaveCodeResult,
} from './saveManager';

export const FIXED_DT_SEC = 0.05;
export const MAX_RAW_DT_SEC = 0.25;
export const MAX_SUBSTEPS_PER_FRAME = 20;
export const IDLE_HAZARD_PAUSE_SEC = 60;
export const DEFAULT_HUD_THROTTLE_MS = 150;
export const AUTOSAVE_INTERVAL_MS = 15_000;

export type DebugTimeScale = 1 | 5 | 20;

export interface RuntimeSnapshot {
  state: GameState;
  hazardsPaused: boolean;
  isMuted: boolean;
  isMemoryFallback: boolean;
  isFutureVersionLocked: boolean;
  rawFutureSaveJson: string | null;
  hasMultiTabConflict: boolean;
  restoredFromBackup: boolean;
  lastOfflineSummary: OfflineSummary | null;
  debugEnabled: boolean;
  timeScale: DebugTimeScale;
  appVersion: string;
}

export interface DebugSnapshotPayload {
  appVersion: string;
  phase: BusinessPhase;
  daysPlayed: number;
  day2Return: boolean;
  cashIdr: number;
  stockCups: number;
  unitsCount: number;
  loansCount: number;
  isSealed: boolean;
  sealedTier: GameState['sealedTier'];
  weather: WeatherKind;
  activeModal: GameState['activeModal'];
  hasActiveAlert: boolean;
  hazardsPaused: boolean;
  isMemoryFallback: boolean;
  isFutureVersionLocked: boolean;
  lastError: string | null;
  timestampIso: string;
}

export interface GameControllerOptions {
  saveManager?: SaveManager;
  audioManager?: AudioManager;
  hudThrottleMs?: number;
  appVersion?: string;
  nowFn?: () => number;
  onFatalError?: (message: string, debugJson: string) => void;
}

export type SnapshotListener = (snapshot: RuntimeSnapshot) => void;
export type FrameRenderListener = (state: GameState, alpha: number, events: readonly SimEvent[]) => void;

export class GameController {
  private readonly saveManager: SaveManager;
  private readonly audioManager: AudioManager;
  private readonly hudThrottleMs: number;
  private readonly appVersion: string;
  private readonly nowFn: () => number;
  private readonly onFatalError?: (message: string, debugJson: string) => void;

  private state: GameState;
  private pendingCommands: SimCommand[] = [];
  private snapshotListeners = new Set<SnapshotListener>();
  private frameListeners = new Set<FrameRenderListener>();

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private accumulatorSec = 0;
  private lastHudPushMs = 0;
  private lastAutosaveMs = 0;
  private lastActivityMs = 0;
  private hiddenAtMs: number | null = null;
  private pausedExternal = false;

  private hazardsPaused = false;
  private hasMultiTabConflict = false;
  private restoredFromBackup = false;
  private lastOfflineSummary: OfflineSummary | null = null;
  private lastError: string | null = null;
  private debugEnabled = false;
  private timeScale: DebugTimeScale = 1;

  private activityHandler: (() => void) | null = null;
  private visibilityHandler: (() => void) | null = null;
  private pageHideHandler: (() => void) | null = null;
  private errorHandler: ((ev: ErrorEvent) => void) | null = null;
  private rejectionHandler: ((ev: PromiseRejectionEvent) => void) | null = null;

  constructor(options: GameControllerOptions = {}) {
    this.appVersion = options.appVersion ?? APP_VERSION;
    this.saveManager = options.saveManager ?? new SaveManager(this.appVersion);
    this.audioManager = options.audioManager ?? new AudioManager();
    this.hudThrottleMs = Math.max(100, Math.min(250, options.hudThrottleMs ?? DEFAULT_HUD_THROTTLE_MS));
    this.nowFn = options.nowFn ?? (() => Date.now());
    this.onFatalError = options.onFatalError;

    const nowMs = this.nowFn();
    this.lastActivityMs = nowMs;
    this.lastAutosaveMs = nowMs;
    this.debugEnabled = this.detectDebugQuery();
    this.state = this.loadOrInitState(nowMs);
    this.attachBrowserLifecycle();
  }

  private detectDebugQuery(): boolean {
    if (typeof window === 'undefined') {
      return false;
    }
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('debug') === '1';
    } catch {
      return false;
    }
  }

  private loadOrInitState(nowMs: number): GameState {
    const loaded = this.saveManager.load();
    if (loaded.status === 'ok') {
      this.restoredFromBackup = loaded.restoredFromBackup;
      let restored = loaded.envelope.payload;

      const todayKey = formatUtcDayKey(nowMs);
      if (restored.stats.lastPlayDayKey !== todayKey) {
        restored = {
          ...restored,
          stats: {
            ...restored.stats,
            lastPlayDayKey: todayKey,
            day2Return: true,
          },
        };
      }

      const rawElapsedSec = (nowMs - loaded.envelope.savedAtMs) / 1000;
      const offline = simulateOffline(restored, rawElapsedSec);
      this.lastOfflineSummary = offline.summary.shouldShowModal ? offline.summary : null;
      return offline.state;
    }

    return createInitialState(undefined, nowMs);
  }

  private attachBrowserLifecycle(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    this.saveManager.startMultiTabListener(() => {
      this.hasMultiTabConflict = true;
      this.emitSnapshot(true);
    });

    this.activityHandler = () => {
      this.lastActivityMs = this.nowFn();
      if (this.hazardsPaused && document.hasFocus()) {
        this.hazardsPaused = false;
        this.emitSnapshot(true);
      }
    };
    window.addEventListener('pointerdown', this.activityHandler, { passive: true });
    window.addEventListener('keydown', this.activityHandler, { passive: true });
    window.addEventListener('focus', this.activityHandler);

    this.visibilityHandler = () => {
      if (document.visibilityState === 'hidden') {
        this.hiddenAtMs = this.nowFn();
        this.flushNow();
      } else if (document.visibilityState === 'visible') {
        this.handleReturnFromHidden();
      }
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);

    this.pageHideHandler = () => {
      this.hiddenAtMs = this.nowFn();
      this.flushNow();
    };
    window.addEventListener('pagehide', this.pageHideHandler);

    this.errorHandler = (ev: ErrorEvent) => {
      const msg = ev.message || 'Unhandled runtime error';
      this.handleFatalError(msg);
    };
    window.addEventListener('error', this.errorHandler);

    this.rejectionHandler = (ev: PromiseRejectionEvent) => {
      const reason = ev.reason instanceof Error ? ev.reason.message : String(ev.reason);
      this.handleFatalError(`Unhandled rejection: ${reason}`);
    };
    window.addEventListener('unhandledrejection', this.rejectionHandler);
  }

  private handleReturnFromHidden(): void {
    const nowMs = this.nowFn();
    this.lastActivityMs = nowMs;
    this.lastFrameMs = 0;

    const todayKey = formatUtcDayKey(nowMs);
    if (this.state.stats.lastPlayDayKey !== todayKey) {
      this.state = {
        ...this.state,
        stats: {
          ...this.state.stats,
          lastPlayDayKey: todayKey,
          day2Return: true,
        },
      };
    }

    if (this.hiddenAtMs !== null) {
      const rawElapsedSec = (nowMs - this.hiddenAtMs) / 1000;
      this.hiddenAtMs = null;
      const offline = simulateOffline(this.state, rawElapsedSec);
      this.state = offline.state;
      if (offline.summary.shouldShowModal) {
        this.lastOfflineSummary = offline.summary;
      }
      this.flushNow();
      this.emitSnapshot(true);
    }
  }

  handleFatalError(message: string): void {
    this.lastError = message;
    this.flushNow();
    const debugJson = JSON.stringify(this.buildDebugSnapshot(), null, 2);

    if (this.onFatalError) {
      this.onFatalError(message, debugJson);
    }

    if (typeof document !== 'undefined') {
      const overlay = document.getElementById('fatal-overlay');
      const msgEl = document.getElementById('fatal-message');
      const output = document.getElementById('fatal-debug-output');
      if (overlay) {
        overlay.hidden = false;
      }
      if (msgEl) {
        msgEl.textContent = `${message} — Progres lokal Anda telah disimpan.`;
      }
      if (output instanceof HTMLTextAreaElement) {
        output.value = debugJson;
      }
    }
  }

  start(): void {
    if (this.rafId !== null || typeof window === 'undefined') {
      return;
    }
    this.lastFrameMs = 0;
    const loop = (timestampMs: number): void => {
      this.rafId = window.requestAnimationFrame(loop);
      this.tickFrame(timestampMs);
    };
    this.rafId = window.requestAnimationFrame(loop);
    this.emitSnapshot(true);
  }

  stop(): void {
    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  setExternalPaused(paused: boolean): void {
    this.pausedExternal = paused;
    if (paused) {
      this.flushNow();
    } else {
      this.lastFrameMs = 0;
    }
  }

  tickFrame(frameNowMs: number): void {
    if (this.pausedExternal) {
      return;
    }
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }

    const wallNowMs = this.nowFn();
    const hasFocus = typeof document === 'undefined' ? true : document.hasFocus();
    const idleSec = (wallNowMs - this.lastActivityMs) / 1000;
    const nextHazardsPaused = !hasFocus || idleSec >= IDLE_HAZARD_PAUSE_SEC;
    const hazardChanged = nextHazardsPaused !== this.hazardsPaused;
    this.hazardsPaused = nextHazardsPaused;

    if (this.lastFrameMs === 0) {
      this.lastFrameMs = frameNowMs;
      if (hazardChanged) {
        this.emitSnapshot(true);
      }
      return;
    }

    const rawDtSec = Math.max(0, Math.min((frameNowMs - this.lastFrameMs) / 1000, MAX_RAW_DT_SEC));
    this.lastFrameMs = frameNowMs;

    const effectiveScale = this.debugEnabled ? this.timeScale : 1;
    this.accumulatorSec += rawDtSec * effectiveScale;

    let substeps = 0;
    const allEvents: SimEvent[] = [];
    let discreteChange = hazardChanged || this.pendingCommands.length > 0;

    if (this.pendingCommands.length > 0 && this.accumulatorSec < FIXED_DT_SEC) {
      const cmds = this.pendingCommands;
      this.pendingCommands = [];
      const res = stepSimulation(this.state, 0, cmds, this.hazardsPaused);
      this.state = res.state;
      allEvents.push(...res.events);
    }

    while (this.accumulatorSec >= FIXED_DT_SEC && substeps < MAX_SUBSTEPS_PER_FRAME) {
      this.accumulatorSec -= FIXED_DT_SEC;
      substeps += 1;
      const cmds = this.pendingCommands;
      this.pendingCommands = [];
      const res = stepSimulation(this.state, FIXED_DT_SEC, cmds, this.hazardsPaused);
      this.state = res.state;
      allEvents.push(...res.events);
    }

    if (substeps === MAX_SUBSTEPS_PER_FRAME && this.accumulatorSec > FIXED_DT_SEC) {
      this.accumulatorSec = 0;
    }

    for (const ev of allEvents) {
      if (ev.type === 'AUDIO_CUE') {
        this.audioManager.play(ev.cue);
      }
      if (
        ev.type === 'PHASE_CHANGED' ||
        ev.type === 'INCIDENT_TRIGGERED' ||
        ev.type === 'SEAL_STATE_CHANGED'
      ) {
        discreteChange = true;
      }
    }

    const alpha = Math.max(0, Math.min(1, this.accumulatorSec / FIXED_DT_SEC));
    for (const listener of this.frameListeners) {
      listener(this.state, alpha, allEvents);
    }

    if (wallNowMs - this.lastAutosaveMs >= AUTOSAVE_INTERVAL_MS) {
      this.lastAutosaveMs = wallNowMs;
      this.flushNow();
    }

    if (discreteChange || wallNowMs - this.lastHudPushMs >= this.hudThrottleMs) {
      this.emitSnapshot(true, wallNowMs);
    }
  }

  dispatch(command: SimCommand): void {
    this.lastActivityMs = this.nowFn();
    this.pendingCommands.push(command);
    if (this.rafId === null) {
      const cmds = this.pendingCommands;
      this.pendingCommands = [];
      const res = stepSimulation(this.state, 0, cmds, this.hazardsPaused);
      this.state = res.state;
      for (const ev of res.events) {
        if (ev.type === 'AUDIO_CUE') {
          this.audioManager.play(ev.cue);
        }
      }
      this.emitSnapshot(true);
    }
  }

  setMuted(muted: boolean): void {
    this.audioManager.setMuted(muted);
    this.emitSnapshot(true);
  }

  flushNow(): boolean {
    return this.saveManager.flushNow(this.state, this.nowFn());
  }

  exportSaveCode(): string {
    return encodeSaveCode(this.state, this.appVersion, this.nowFn());
  }

  importSaveCode(rawCode: string): DecodeSaveCodeResult {
    const result = decodeSaveCode(rawCode);
    if (!result.ok) {
      return result;
    }
    this.state = result.envelope.payload;
    this.lastOfflineSummary = null;
    this.flushNow();
    this.emitSnapshot(true);
    return result;
  }

  restoreBackup(): boolean {
    const restored = this.saveManager.restoreBackup();
    if (!restored) {
      return false;
    }
    this.state = restored.payload;
    this.restoredFromBackup = true;
    this.emitSnapshot(true);
    return true;
  }

  resetGame(): void {
    this.saveManager.clearSave();
    this.state = createInitialState(undefined, this.nowFn());
    this.lastOfflineSummary = null;
    this.hasMultiTabConflict = false;
    this.restoredFromBackup = false;
    this.flushNow();
    this.emitSnapshot(true);
  }

  dismissOfflineSummary(): void {
    this.lastOfflineSummary = null;
    if (this.state.activeModal === 'OFFLINE_SUMMARY') {
      this.dispatch({ type: 'CLOSE_MODAL' });
    } else {
      this.emitSnapshot(true);
    }
  }

  getState(): GameState {
    return this.state;
  }

  getSnapshot(): RuntimeSnapshot {
    return {
      state: this.state,
      hazardsPaused: this.hazardsPaused,
      isMuted: this.audioManager.isMuted,
      isMemoryFallback: this.saveManager.isMemoryFallback,
      isFutureVersionLocked: this.saveManager.isFutureVersionLocked,
      rawFutureSaveJson: this.saveManager.rawFutureSaveJson,
      hasMultiTabConflict: this.hasMultiTabConflict,
      restoredFromBackup: this.restoredFromBackup,
      lastOfflineSummary: this.lastOfflineSummary,
      debugEnabled: this.debugEnabled,
      timeScale: this.timeScale,
      appVersion: this.appVersion,
    };
  }

  subscribe(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  subscribeFrame(listener: FrameRenderListener): () => void {
    this.frameListeners.add(listener);
    return () => {
      this.frameListeners.delete(listener);
    };
  }

  private emitSnapshot(force = false, nowMs = this.nowFn()): void {
    if (!force && nowMs - this.lastHudPushMs < this.hudThrottleMs) {
      return;
    }
    this.lastHudPushMs = nowMs;
    const snap = this.getSnapshot();
    for (const listener of this.snapshotListeners) {
      listener(snap);
    }
  }

  buildPlaytestFormUrl(baseUrl?: string): string {
    const rawBase =
      baseUrl ??
      (typeof import.meta !== 'undefined' && import.meta.env?.VITE_PLAYTEST_FORM_URL) ??
      'https://tally.so/r/example-playtest';
    const daysPlayed = Math.floor(this.state.gameTimeSec / BALANCE_CONFIG.DAY_DURATION_SEC) + 1;
    try {
      const url = new URL(rawBase);
      url.searchParams.set('phase', this.state.phase);
      url.searchParams.set('daysPlayed', String(daysPlayed));
      url.searchParams.set('day2Return', String(this.state.stats.day2Return));
      url.searchParams.set('appVersion', this.appVersion);
      return url.toString();
    } catch {
      return rawBase;
    }
  }

  buildDebugSnapshot(): DebugSnapshotPayload {
    const player = getPlayerUnit(this.state);
    const daysPlayed = Math.floor(this.state.gameTimeSec / BALANCE_CONFIG.DAY_DURATION_SEC) + 1;
    return {
      appVersion: this.appVersion,
      phase: this.state.phase,
      daysPlayed,
      day2Return: this.state.stats.day2Return,
      cashIdr: this.state.cashIdr,
      stockCups: player.stockCups,
      unitsCount: this.state.units.length,
      loansCount: this.state.loans.length,
      isSealed: this.state.isSealed,
      sealedTier: this.state.sealedTier,
      weather: this.state.weather,
      activeModal: this.state.activeModal,
      hasActiveAlert: this.state.activeAlert !== null,
      hazardsPaused: this.hazardsPaused,
      isMemoryFallback: this.saveManager.isMemoryFallback,
      isFutureVersionLocked: this.saveManager.isFutureVersionLocked,
      lastError: this.lastError,
      timestampIso: new Date(this.nowFn()).toISOString(),
    };
  }

  // ?debug=1 QA hooks
  setDebugTimeScale(scale: DebugTimeScale): void {
    if (!this.debugEnabled) {
      return;
    }
    this.timeScale = scale;
    this.emitSnapshot(true);
  }

  debugJumpToPhase(phase: BusinessPhase): void {
    if (!this.debugEnabled) {
      return;
    }
    let next = createInitialState(this.state.rngState, this.nowFn());
    if (phase === 'PHASE_2_FLEET' || phase === 'PHASE_3_CAFE') {
      next.cashIdr = 2_000_000;
      next = stepSimulation(next, 0, [{ type: 'UPGRADE_EBIKE' }]).state;
      next = stepSimulation(next, 0, [{ type: 'HIRE_RIDER', zoneId: 'PARK_CANTEEN' }]).state;
      next = stepSimulation(next, 0, [{ type: 'HIRE_RIDER', zoneId: 'BUS_STOP' }]).state;
      next = stepSimulation(next, 0, [{ type: 'RESTOCK_ALL_UNITS' }]).state;
    }
    if (phase === 'PHASE_3_CAFE') {
      next = stepSimulation(next, 0, [{ type: 'RENT_SHOPHOUSE' }]).state;
      next = stepSimulation(next, 0, [{ type: 'RESTOCK_ALL_UNITS' }]).state;
    }
    this.state = next;
    this.flushNow();
    this.emitSnapshot(true);
  }

  debugSetCashAndStock(cashIdr: number, stockCups: number): void {
    if (!this.debugEnabled) {
      return;
    }
    const safeCash = Math.max(0, Math.floor(cashIdr));
    const safeStock = Math.max(0, Math.floor(stockCups));
    this.state = {
      ...this.state,
      cashIdr: safeCash,
      units: this.state.units.map((u) => ({
        ...u,
        stockCups: Math.min(u.maxStockCups, safeStock),
      })),
    };
    this.emitSnapshot(true);
  }

  debugSetWeather(weather: WeatherKind): void {
    if (!this.debugEnabled) {
      return;
    }
    this.state = {
      ...this.state,
      weather,
      weatherChangesAtSec: this.state.gameTimeSec + BALANCE_CONFIG.WEATHER_CHANGE_INTERVAL_SEC,
    };
    this.emitSnapshot(true);
  }

  debugTriggerIncident(incidentId: IncidentId): void {
    if (!this.debugEnabled) {
      return;
    }
    if (incidentId === 'SATPOL_ZONE_ALERT') {
      this.state = {
        ...this.state,
        activeAlert: {
          zoneId: 'OFFICE_LOBBY',
          remainingSec: BALANCE_CONFIG.SATPOL_DURATION_SEC,
        },
      };
      this.audioManager.play('ALERT');
    } else {
      this.state = {
        ...this.state,
        activeIncidentId: incidentId,
        activeModal: 'EVENT_MODAL',
      };
      this.audioManager.play('NOTIFY');
    }
    this.emitSnapshot(true);
  }

  debugTriggerLoanDefault(): void {
    if (!this.debugEnabled) {
      return;
    }
    let next = this.state;
    if (next.loans.length === 0) {
      const kind = next.phase === 'PHASE_1_STARLING' ? 'KASBON_PINJOL' : 'KREDIT_UMKM';
      next = stepSimulation(next, 0, [{ type: 'TAKE_LOAN', kind }]).state;
    }
    next = {
      ...next,
      cashIdr: 0,
      loans: next.loans.map((l) => ({ ...l, overdueDays: BALANCE_CONFIG.LOAN_GRACE_DAYS - 1 })),
      gameTimeSec:
        (Math.floor(next.gameTimeSec / BALANCE_CONFIG.DAY_DURATION_SEC) + 1) *
          BALANCE_CONFIG.DAY_DURATION_SEC -
        0.02,
      units: next.units.map((u) => ({
        ...u,
        pos: u.id === next.playerUnitId ? cellToWorld(DISTRICT_MAP.zones.OFFICE_LOBBY.serviceCell, DEFAULT_NAV_GRID) : u.pos,
        stockCups: Math.min(u.stockCups, UNIT_SPECS[u.kind].maxStockCups),
      })),
    };
    this.state = stepSimulation(next, 0.05, [], false).state;
    this.emitSnapshot(true);
  }

  dispose(): void {
    this.stop();
    this.saveManager.stopMultiTabListener();
    this.audioManager.dispose();

    if (typeof window !== 'undefined') {
      if (this.activityHandler) {
        window.removeEventListener('pointerdown', this.activityHandler);
        window.removeEventListener('keydown', this.activityHandler);
        window.removeEventListener('focus', this.activityHandler);
      }
      if (this.pageHideHandler) {
        window.removeEventListener('pagehide', this.pageHideHandler);
      }
      if (this.errorHandler) {
        window.removeEventListener('error', this.errorHandler);
      }
      if (this.rejectionHandler) {
        window.removeEventListener('unhandledrejection', this.rejectionHandler);
      }
    }
    if (typeof document !== 'undefined' && this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
    }
  }
}
