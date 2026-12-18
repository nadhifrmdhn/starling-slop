import { create } from 'zustand';
import type { RuntimeSnapshot } from '@runtime/gameController';
import type { RenderStats } from '@render/sceneManager';

export interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'warn';
}

export interface HudStoreState {
  snapshot: RuntimeSnapshot | null;
  toast: ToastItem | null;
  isWebView: boolean;
  dismissedWebViewBanner: boolean;
  dismissedMultiTabBanner: boolean;
  debugGridVisible: boolean;
  renderStats: RenderStats;
  setSnapshot: (snapshot: RuntimeSnapshot) => void;
  showToast: (message: string, tone?: 'info' | 'success' | 'warn') => void;
  clearToast: () => void;
  dismissWebViewBanner: () => void;
  dismissMultiTabBanner: () => void;
  setDebugGridVisible: (visible: boolean) => void;
  setRenderStats: (stats: RenderStats) => void;
}

function detectInAppWebView(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent || '';
  return /\b(WhatsApp|Instagram|FBAN|FBAV|Line\/|Twitter|TikTok)\b/i.test(ua);
}

let toastSeq = 0;

export const useHudStore = create<HudStoreState>((set) => ({
  snapshot: null,
  toast: null,
  isWebView: detectInAppWebView(),
  dismissedWebViewBanner: false,
  dismissedMultiTabBanner: false,
  debugGridVisible: false,
  renderStats: { fps: 60, drawCalls: 0, triangles: 0 },

  setSnapshot: (snapshot) => set({ snapshot }),

  showToast: (message, tone = 'info') => {
    toastSeq += 1;
    const id = toastSeq;
    set({ toast: { id, message, tone } });
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        set((curr) => (curr.toast?.id === id ? { toast: null } : curr));
      }, 2_600);
    }
  },

  clearToast: () => set({ toast: null }),
  dismissWebViewBanner: () => set({ dismissedWebViewBanner: true }),
  dismissMultiTabBanner: () => set({ dismissedMultiTabBanner: true }),
  setDebugGridVisible: (debugGridVisible) => set({ debugGridVisible }),
  setRenderStats: (renderStats) => set({ renderStats }),
}));

export function formatIdr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
  return `Rp ${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}
