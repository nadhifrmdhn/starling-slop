import { Howl, Howler } from 'howler';
import type { AudioCue } from '@contracts/types';

export const SFX_SPRITE_MAP: Record<AudioCue, [number, number]> = {
  COIN: [0, 260],
  BELL: [500, 380],
  BREW_OK: [1000, 420],
  ALERT: [1500, 420],
  NOTIFY: [2000, 320],
};

export interface AudioManagerOptions {
  initialMuted?: boolean;
  disabled?: boolean;
}

export class AudioManager {
  private howl: Howl | null = null;
  private userMuted: boolean;
  private tabHidden = false;
  private failed = false;
  private unlocked = false;
  private unlockHandler: (() => void) | null = null;
  private visibilityHandler: (() => void) | null = null;

  constructor(options: AudioManagerOptions = {}) {
    this.userMuted = Boolean(options.initialMuted);

    if (options.disabled || typeof window === 'undefined') {
      this.failed = true;
      return;
    }

    try {
      this.howl = new Howl({
        src: ['/audio/sfx.webm', '/audio/sfx.mp3'],
        sprite: SFX_SPRITE_MAP,
        preload: true,
        volume: 0.7,
        mute: this.userMuted,
        onloaderror: () => {
          this.failed = true;
        },
        onplayerror: () => {
          this.failed = true;
        },
      });
    } catch {
      this.failed = true;
      this.howl = null;
    }

    this.attachLifecycleListeners();
  }

  get isMuted(): boolean {
    return this.userMuted;
  }

  get isFallbackSilent(): boolean {
    return this.failed || this.howl === null;
  }

  private applyEffectiveMute(): void {
    const effectiveMute = this.userMuted || this.tabHidden;
    if (this.howl) {
      this.howl.mute(effectiveMute);
    }
    try {
      Howler.mute(effectiveMute);
    } catch {
      // Ignore in headless environments
    }
  }

  private attachLifecycleListeners(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    this.unlockHandler = () => {
      if (this.unlocked) {
        return;
      }
      this.unlocked = true;
      try {
        const ctx = Howler.ctx;
        if (ctx && ctx.state === 'suspended') {
          void ctx.resume().catch(() => {
            // Silent no-op fallback
          });
        }
      } catch {
        // Silent no-op fallback
      }
      this.detachUnlockListeners();
    };

    window.addEventListener('pointerdown', this.unlockHandler, { passive: true });
    window.addEventListener('keydown', this.unlockHandler, { passive: true });

    this.visibilityHandler = () => {
      this.tabHidden = document.visibilityState === 'hidden';
      this.applyEffectiveMute();
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);
  }

  private detachUnlockListeners(): void {
    if (this.unlockHandler && typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.unlockHandler);
      window.removeEventListener('keydown', this.unlockHandler);
      this.unlockHandler = null;
    }
  }

  setMuted(muted: boolean): void {
    this.userMuted = Boolean(muted);
    this.applyEffectiveMute();
  }

  play(cue: AudioCue): void {
    if (this.failed || this.howl === null || this.userMuted || this.tabHidden) {
      return;
    }
    try {
      this.howl.play(cue);
    } catch {
      this.failed = true;
    }
  }

  dispose(): void {
    this.detachUnlockListeners();
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    if (this.howl) {
      try {
        this.howl.unload();
      } catch {
        // Ignore unload errors
      }
      this.howl = null;
    }
  }
}
