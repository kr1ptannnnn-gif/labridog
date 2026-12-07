// Точка входа веб-версии: SDK, canvas, масштабирование, ввод, игровой цикл.

import { WIDTH, HEIGHT } from './config.js';
import { Game } from './game.js';
import { setLang, tr } from './i18n.js';
import { Platform } from './platform.js';
import { Save } from './storage.js';

// старые Safari не умеют roundRect — добавляем полифилл
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function roundRect(x, y, w, h, r) {
    const rr = Math.min(typeof r === 'number' ? r : 0, w / 2, h / 2);
    this.moveTo(x + rr, y);
    this.arcTo(x + w, y, x + w, y + h, rr);
    this.arcTo(x + w, y + h, x, y + h, rr);
    this.arcTo(x, y + h, x, y, rr);
    this.arcTo(x, y, x + w, y, rr);
    this.closePath();
    return this;
  };
}

// сбор ошибок
window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => window.__errors.push(String(e.reason)));

const canvas = document.getElementById('game');
let game = null;
let readySent = false;

function resize() {
  if (!game) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const scale = Math.min(vw / WIDTH, vh / HEIGHT);
  const cssW = Math.floor(WIDTH * scale);
  const cssH = Math.floor(HEIGHT * scale);

  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);

  const s = (cssW * dpr) / WIDTH;
  game.ctx.setTransform(s, 0, 0, s, 0, 0);
}

function toLogical(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * WIDTH,
    y: ((clientY - rect.top) / rect.height) * HEIGHT,
  };
}

window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  canvas.setPointerCapture?.(e.pointerId);
  const p = toLogical(e.clientX, e.clientY);
  game?.onPointerDown(p.x, p.y);
  if (game?.isTouch && !document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  }
});

canvas.addEventListener('pointermove', (e) => {
  const p = toLogical(e.clientX, e.clientY);
  game?.onPointerMove(p.x, p.y);
});

canvas.addEventListener('pointerup', (e) => {
  const p = toLogical(e.clientX, e.clientY);
  game?.onPointerUp(p.x, p.y);
});

canvas.addEventListener('pointercancel', () => game?.onPointerUp(-100, -100));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  game?.onKeyDown(e.code);
});

window.addEventListener('keyup', (e) => game?.onKeyUp(e.code));

window.addEventListener('blur', () => {
  if (game?.state === 'play') {
    game.state = 'pause';
    Platform.gameplayStop();
  }
  game?.audio.ctx?.suspend?.();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (game?.state === 'play') {
      game.state = 'pause';
      Platform.gameplayStop();
    }
    game?.save.save();
  }
});

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (game) {
    game.update(dt);
    game.draw();
  }
  if (!readySent && game) {
    readySent = true;
    Platform.ready();
  }
  requestAnimationFrame(frame);
}

async function boot() {
  await Platform.init();
  await Platform.initPayments();
  Platform.initLeaderboards();

  // ?lang=ru|en — принудительный язык для проверки локализации
  const forced = new URLSearchParams(window.location.search).get('lang');
  setLang(forced || Platform.lang);

  const save = new Save();
  await save.syncFromCloud();

  // невосполнимая покупка «без рекламы» восстанавливается из истории платежей
  if (Platform.payments) {
    const purchases = await Platform.getPurchases();
    const ownsNoAds = purchases.some((p) => (p.productId || p.id || p.productID) === 'no_ads');
    if (ownsNoAds && !save.data.noAds) {
      save.data.noAds = true;
      save.save();
    }
  }

  game = new Game(canvas, save);
  window.__game = game;
  window.__platform = Platform;
  window.__tr = tr;

  document.getElementById('loading')?.classList.add('hidden');

  resize();
  requestAnimationFrame(frame);
}

boot();
