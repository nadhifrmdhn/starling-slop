import type { BusinessPhase } from '@contracts/types';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas');
  const uiRoot = document.getElementById('ui-root');

  if (!(canvas instanceof HTMLCanvasElement) || !(uiRoot instanceof HTMLElement)) {
    throw new Error('Missing required DOM mount elements (#game-canvas or #ui-root).');
  }

  const initialPhase: BusinessPhase = 'PHASE_1_STARLING';
  canvas.dataset.phase = initialPhase;
  uiRoot.dataset.bootReady = 'true';
}

bootstrap();
