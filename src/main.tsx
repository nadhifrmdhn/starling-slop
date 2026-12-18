import React from 'react';
import { createRoot } from 'react-dom/client';
import { InputController } from '@render/inputController';
import { SceneManager } from '@render/sceneManager';
import { AudioManager } from '@runtime/audioManager';
import { GameController } from '@runtime/gameController';
import { APP_VERSION, SaveManager } from '@runtime/saveManager';
import { App } from '@ui/App';
import { useHudStore } from '@ui/store/hudStore';
import '@ui/styles/index.css';

function wireFatalOverlayControls(controller: GameController): void {
  const reloadBtn = document.getElementById('fatal-reload-btn');
  const restoreBtn = document.getElementById('fatal-restore-btn');
  const copyBtn = document.getElementById('fatal-copy-btn');
  const output = document.getElementById('fatal-debug-output');

  reloadBtn?.addEventListener('click', () => {
    window.location.reload();
  });

  restoreBtn?.addEventListener('click', () => {
    controller.restoreBackup();
    window.location.reload();
  });

  copyBtn?.addEventListener('click', () => {
    const json = JSON.stringify(controller.buildDebugSnapshot(), null, 2);
    if (output instanceof HTMLTextAreaElement) {
      output.value = json;
    }
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(json).catch(() => {
        if (output instanceof HTMLTextAreaElement) {
          output.hidden = false;
          output.select();
        }
      });
    } else if (output instanceof HTMLTextAreaElement) {
      output.hidden = false;
      output.select();
    }
  });
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas');
  const uiRoot = document.getElementById('ui-root');

  if (!(canvas instanceof HTMLCanvasElement) || !(uiRoot instanceof HTMLElement)) {
    throw new Error('Missing required DOM mount elements (#game-canvas or #ui-root).');
  }

  // Initialization sequence: saveManager -> audioManager -> gameController -> sceneManager -> inputController -> React <App />
  const saveManager = new SaveManager(APP_VERSION);
  const audioManager = new AudioManager();
  const gameController = new GameController({
    saveManager,
    audioManager,
    appVersion: APP_VERSION,
  });

  wireFatalOverlayControls(gameController);

  const sceneManager = new SceneManager({
    canvas,
    onContextLostPause: () => {
      gameController.setExternalPaused(true);
    },
    onContextRestoredResume: () => {
      gameController.setExternalPaused(false);
    },
    onContextLostFatal: (message) => {
      gameController.handleFatalError(message);
    },
  });

  const inputController = new InputController({
    canvas,
    sceneManager,
    gameController,
  });

  // Subscribe throttled snapshots to Zustand HUD store
  const unsubSnapshot = gameController.subscribe((snapshot) => {
    useHudStore.getState().setSnapshot(snapshot);
    if (snapshot.debugEnabled) {
      useHudStore.getState().setRenderStats(sceneManager.getRenderStats());
    }
  });

  // Subscribe per-frame Three.js render projection
  const unsubFrame = gameController.subscribeFrame((state) => {
    sceneManager.renderFrame(state);
  });

  // Render initial frame immediately before first rAF tick
  sceneManager.renderFrame(gameController.getState());

  // Mount React overlay inside #ui-root (outside #game-canvas ownership)
  const root = createRoot(uiRoot);
  root.render(
    <React.StrictMode>
      <App
        controller={gameController}
        onToggleDebugGrid={(visible) => sceneManager.setDebugGridVisible(visible)}
        onSimulateContextLost={() => sceneManager.simulateContextLost()}
      />
    </React.StrictMode>,
  );

  gameController.start();

  window.addEventListener('beforeunload', () => {
    gameController.flushNow();
    unsubSnapshot();
    unsubFrame();
    inputController.dispose();
    sceneManager.dispose();
    gameController.dispose();
  });
}

bootstrap();
