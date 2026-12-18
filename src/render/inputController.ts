import type { GameController } from '@runtime/gameController';
import { DEFAULT_NAV_GRID, worldToCell } from '@sim/navGrid';
import type { SceneManager } from './sceneManager';

export interface InputControllerOptions {
  canvas: HTMLCanvasElement;
  sceneManager: SceneManager;
  gameController: GameController;
}

const DIRECTION_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

export class InputController {
  private readonly canvas: HTMLCanvasElement;
  private readonly sceneManager: SceneManager;
  private readonly gameController: GameController;

  private heldKeys = new Set<string>();
  private pointerDownPos: { x: number; y: number } | null = null;
  private activePointerId: number | null = null;

  private pointerDownHandler: ((ev: PointerEvent) => void) | null = null;
  private pointerUpHandler: ((ev: PointerEvent) => void) | null = null;
  private keyDownHandler: ((ev: KeyboardEvent) => void) | null = null;
  private keyUpHandler: ((ev: KeyboardEvent) => void) | null = null;
  private blurHandler: (() => void) | null = null;
  private unsubscribeFrame: (() => void) | null = null;

  constructor(options: InputControllerOptions) {
    this.canvas = options.canvas;
    this.sceneManager = options.sceneManager;
    this.gameController = options.gameController;
    this.attach();
  }

  private isTypingInField(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
      return false;
    }
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
  }

  private attach(): void {
    // Pointer Events API with strict event.target === canvas guard
    this.pointerDownHandler = (ev: PointerEvent) => {
      if (ev.target !== this.canvas || ev.button !== 0) {
        return;
      }
      if (this.gameController.getState().activeModal !== null) {
        return;
      }
      this.activePointerId = ev.pointerId;
      this.pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    this.pointerUpHandler = (ev: PointerEvent) => {
      if (ev.target !== this.canvas || this.activePointerId !== ev.pointerId) {
        return;
      }
      const down = this.pointerDownPos;
      this.activePointerId = null;
      this.pointerDownPos = null;

      if (!down || this.gameController.getState().activeModal !== null) {
        return;
      }
      // Treat tap / click as Tap-to-Move (ignore large accidental drags > 28px)
      if (Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 28) {
        return;
      }

      const hit = this.sceneManager.raycastGround(ev.clientX, ev.clientY);
      if (!hit) {
        return;
      }

      const cell = worldToCell(hit, DEFAULT_NAV_GRID);
      this.sceneManager.setTapMarker(hit.x, hit.z);
      this.gameController.dispatch({ type: 'MOVE_TO_CELL', col: cell.col, row: cell.row });
    };

    this.keyDownHandler = (ev: KeyboardEvent) => {
      if (this.isTypingInField(ev.target)) {
        return;
      }
      if (DIRECTION_KEYS.has(ev.code)) {
        ev.preventDefault();
        this.heldKeys.add(ev.code);
      }
    };

    this.keyUpHandler = (ev: KeyboardEvent) => {
      if (DIRECTION_KEYS.has(ev.code)) {
        this.heldKeys.delete(ev.code);
      }
    };

    this.blurHandler = () => {
      this.heldKeys.clear();
      this.activePointerId = null;
      this.pointerDownPos = null;
    };

    this.canvas.addEventListener('pointerdown', this.pointerDownHandler);
    this.canvas.addEventListener('pointerup', this.pointerUpHandler);
    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('blur', this.blurHandler);

    // Emit isometric-aligned WASD/Arrow movement vector each frame while held
    this.unsubscribeFrame = this.gameController.subscribeFrame(() => {
      if (this.heldKeys.size === 0 || this.gameController.getState().activeModal !== null) {
        return;
      }
      let screenRight = 0;
      let screenUp = 0;
      if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) screenRight += 1;
      if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) screenRight -= 1;
      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) screenUp += 1;
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) screenUp -= 1;

      if (screenRight === 0 && screenUp === 0) {
        return;
      }

      // Camera looks from (+X, +Y, +Z) toward origin (yaw 45°):
      // Screen-up maps to (-X, -Z), screen-right maps to (+X, -Z)
      const dx = screenRight - screenUp;
      const dz = -screenRight - screenUp;
      this.gameController.dispatch({ type: 'MOVE_VECTOR', dx, dz });
    });
  }

  dispose(): void {
    if (this.pointerDownHandler) {
      this.canvas.removeEventListener('pointerdown', this.pointerDownHandler);
    }
    if (this.pointerUpHandler) {
      this.canvas.removeEventListener('pointerup', this.pointerUpHandler);
    }
    if (this.keyDownHandler) {
      window.removeEventListener('keydown', this.keyDownHandler);
    }
    if (this.keyUpHandler) {
      window.removeEventListener('keyup', this.keyUpHandler);
    }
    if (this.blurHandler) {
      window.removeEventListener('blur', this.blurHandler);
    }
    if (this.unsubscribeFrame) {
      this.unsubscribeFrame();
      this.unsubscribeFrame = null;
    }
    this.heldKeys.clear();
  }
}
