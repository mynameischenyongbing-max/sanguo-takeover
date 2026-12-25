import './style.css';
import { assets } from './game/AssetManager';
import { Game } from './game/Game';
import { Camera } from './game/Camera';
import { AudioEngine } from './game/Audio';
import { MapRenderer } from './game/MapRenderer';
import { InputController } from './game/Input';
import { HudView } from './ui/Hud';
import { CityPanelView } from './ui/CityPanel';
import { SkillBarView } from './ui/SkillBar';
import { DialogueView } from './ui/Dialogue';
import { ToastView } from './ui/Toast';
import { MenusView } from './ui/Menus';

function resizeStage(): void {
  const stage = document.getElementById('game-stage');
  if (!stage) return;
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  stage.style.transform = `scale(${scale})`;
}

function bootstrap(): void {
  window.addEventListener('resize', resizeStage);
  resizeStage();

  const canvas = document.getElementById('battle-canvas') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  const audio = new AudioEngine();
  const camera = new Camera();
  const renderer = new MapRenderer();

  let syncUI = () => {};

  const game = new Game({
    onSound: (sfx) => audio.play(sfx),
    onStateChange: () => syncUI(),
    onLevelStart: () => {
      camera.setWorldBounds(
        game.template.worldWidth,
        game.template.worldHeight,
      );
      const capA = game.getCity('cap_a');
      if (capA) {
        camera.centerOn(capA.x, capA.y);
      } else {
        camera.centerOn(0, 0);
      }
    },
  });

  // 预加载全套 51 张手绘三国高清精灵素材
  assets.preloadAll();

  const input = new InputController(canvas, game, camera, renderer);

  const hud = new HudView(document.getElementById('ui-hud')!, game);
  const cityPanel = new CityPanelView(
    document.getElementById('ui-city-panel')!,
    game,
  );
  const skillBar = new SkillBarView(
    document.getElementById('ui-skill-bar')!,
    game,
  );
  const dialogue = new DialogueView(
    document.getElementById('ui-dialogue')!,
    game,
  );
  const toast = new ToastView(document.getElementById('ui-toast')!, game);
  const menus = new MenusView(document.getElementById('ui-menus')!, game, () => {
    camera.x = 0;
    camera.y = 0;
  });

  syncUI = () => {
    hud.render();
    cityPanel.render();
    skillBar.render();
    dialogue.render();
    toast.render();
    menus.render();
  };

  syncUI();

  // 60Hz 固定步长主循环，倍速通过每帧多次模拟实现
  const FIXED_DT = 1 / 60;
  let lastTime = performance.now();
  let accumulator = 0;
  let uiAccum = 0;

  const frame = (now: number) => {
    const rawDt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;

    input.update(rawDt);

    if (game.screen === 'playing') {
      accumulator += rawDt * game.speed;
      let steps = 0;
      const maxSteps = 12;
      while (accumulator >= FIXED_DT && steps < maxSteps) {
        game.fixedStep(FIXED_DT);
        accumulator -= FIXED_DT;
        steps++;
        if (game.screen !== 'playing') {
          accumulator = 0;
          break;
        }
      }
      uiAccum += rawDt;
      if (uiAccum >= 0.12) {
        uiAccum = 0;
        syncUI();
      }
    } else {
      accumulator = 0;
    }

    renderer.render(ctx, game, camera);
    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

bootstrap();
