// Игровая логика и отрисовка веб-версии.

import {
  BONE_SCORE, COLORS, FONT_STACK, HEIGHT, INVULNERABLE_TIME, LEVEL_BONUS, LIFE_BONUS,
  MAZE_H, MAZE_W, MAZE_X, MAZE_Y, PLAYER_HALF, PLAYER_SPEED, START_LIVES, SUPPORT_EMAIL,
  SUPPORT_URL, TILE, WIDTH,
} from './config.js';
import { DOGS, drawDog, drawShadow, getDog } from './dogs.js';
import { tr } from './i18n.js';
import { Maze, makeRng, renderMaze } from './maze.js';
import { MODES, getMode } from './modes.js';
import * as ui from './ui.js';
import { GameAudio } from './audio.js';
import { Save } from './storage.js';
import { Platform } from './platform.js';

const SC = {
  MENU: 'menu', MODES: 'modes', SHOP: 'shop', SETTINGS: 'settings',
  PURCHASES: 'purchases', LEADERS: 'leaders',
  PLAY: 'play', PAUSE: 'pause', WIN: 'win', LOSE: 'lose',
};

const DIFF_NAMES = ['Легко', 'Норма', 'Сложно'];
const DIFF_KEYS = ['easy', 'normal', 'hard'];

export class Game {
  constructor(canvas, save = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.save = save || new Save();
    this.audio = new GameAudio();
    this.audio.setEnabled(this.save.sound);
    this.adBusy = false;

    Platform.onPause = () => this.handlePlatformPause();
    Platform.onResume = () => this.handlePlatformResume();

    this.state = SC.MENU;
    this.time = 0;
    this.rng = makeRng(Math.floor(Math.random() * 1e9));

    this.pointer = { x: -100, y: -100, down: false, downX: -100, downY: -100 };
    this.keys = new Set();
    this.clickables = [];
    this.isTouch = Platform.isMobile();

    this.joystick = { active: false, baseX: 0, baseY: 0, dx: 0, dy: 0, kx: 0, ky: 0 };

    this.mode = getMode(this.save.mode);
    this.maxLives = START_LIVES;
    this.lives = START_LIVES;
    this.level = 1;
    this.levelScore = 0;
    this.runScore = 0;
    this.levelTimeLeft = 0;
    this.timeFlash = 0;
    this.winBreakdown = { level: 0, lives: 0, time: 0, bonus: 0 };
    this.winLivesLeft = 0;

    this.maze = null;
    this.mazeCanvas = null;
    this.traps = [];
    this.guns = [];
    this.bullets = [];
    this.bones = [];
    this.particles = [];
    this.floats = [];
    this.inv = 0;
    this.shake = 0;
    this.exitGlow = 0;

    this.player = { x: 0, y: 0, angle: 0, targetAngle: 0, phase: 0, moving: false };

    this.confirmResetUntil = 0;
    this.tutorialStep = null;
    this.showSupport = false;
    this.bg = this.makeBackground();

    // лидерборды и покупки
    this.leaders = [];
    this.leadersLoading = false;
    this.leadersError = false;
    this.userRank = null;
    this.purchaseBusy = false;
    this.purchaseMessage = '';
    this.purchaseMessageUntil = 0;

    this.debugScreen = new URLSearchParams(window.location.search).get('screen');
    if (this.debugScreen) this.applyDebugScreen(this.debugScreen);
  }

  // ==================================================================
  //  Фон и отладка
  // ==================================================================
  makeBackground() {
    const c = document.createElement('canvas');
    c.width = WIDTH;
    c.height = HEIGHT;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, HEIGHT);
    grad.addColorStop(0, COLORS.bgTop);
    grad.addColorStop(1, COLORS.bgBottom);
    g.fillStyle = grad;
    g.fillRect(0, 0, WIDTH, HEIGHT);
    for (const [x, y, r] of [[140, 120, 220], [980, 620, 260], [860, 120, 140]]) {
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(70,60,110,0.16)');
      rg.addColorStop(1, 'rgba(70,60,110,0)');
      g.fillStyle = rg;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return c;
  }

  applyDebugScreen(name) {
    // ?screen=... — только для отладки и скриншотов
    if (name === 'modes') this.state = SC.MODES;
    else if (name === 'shop') this.state = SC.SHOP;
    else if (name === 'settings') this.state = SC.SETTINGS;
    else if (name === 'play' || name === 'night') {
      this.save.data.selected = this.save.owned[0];
      this.startRun(name === 'night' ? 'night' : 'classic');
    }
  }

  // ==================================================================
  //  Состояния
  // ==================================================================
  setState(state) {
    this.state = state;
    if (state === SC.MENU) this.audio.play('click');
  }

  startRun(modeId = null) {
    if (modeId) {
      this.save.mode = modeId;
      this.save.save();
    }
    this.mode = getMode(this.save.mode);
    const dog = getDog(this.save.selected);
    this.maxLives = this.mode.lives + (dog.livesBonus || 0);
    this.level = 1;
    this.lives = this.maxLives;
    this.levelScore = 0;
    this.runScore = 0;
    this.save.data.runs = (this.save.data.runs || 0) + 1;
    this.save.save();
    this.newLevel();
    this.state = SC.PLAY;
    // обучение показываем только новым игрокам и только один раз
    this.tutorialStep = this.save.data.tutorialDone ? null : 0;
    this.audio.play('click');
    Platform.gameplayStart();
  }

  nextLevel() {
    this.level += 1;
    this.newLevel();
    this.state = SC.PLAY;
    this.audio.play('click');
    Platform.gameplayStart();
  }

  /** «Следующий уровень»: сначала межстраничная реклама (если можно), потом игра. */
  async requestNextLevel() {
    if (this.adBusy) return;
    if (!this.save.data.noAds && Platform.canShowInterstitial()) {
      this.adBusy = true;
      this.audio.ctx?.suspend?.();
      await Platform.showInterstitial();
      this.audio.ctx?.resume?.();
      this.adBusy = false;
    }
    this.nextLevel();
  }

  /** Продолжить забег после проигрыша за просмотр рекламы. */
  async reviveWithAd() {
    if (this.adBusy) return;
    this.adBusy = true;
    this.audio.ctx?.suspend?.();
    const rewarded = await Platform.showRewarded();
    this.audio.ctx?.resume?.();
    this.adBusy = false;
    if (!rewarded) return;

    this.lives = 1;
    this.inv = INVULNERABLE_TIME;
    this.state = SC.PLAY;
    this.audio.play('win');
    Platform.gameplayStart();
  }

  handlePlatformPause() {
    if (this.state === SC.PLAY) {
      this.state = SC.PAUSE;
      Platform.gameplayStop();
    }
    this.audio.ctx?.suspend?.();
  }

  handlePlatformResume() {
    this.audio.ctx?.resume?.();
  }

  newLevel() {
    this.maze = new Maze(this.rng);
    this.mazeCanvas = renderMaze(this.maze);
    const { traps, bones } = this.maze.populate(this.level, this.save.difficulty, this.mode.extraTraps);
    const taken = new Set([...traps.map((t) => t.cell.join(',')), ...bones.map((b) => b.cell.join(','))]);
    const gunCount = Math.min(6, 1 + Math.floor(this.level / 2) + (this.mode.extraGuns || 0));
    this.traps = traps;
    this.bones = bones;
    this.guns = this.maze.placeGuns(gunCount, taken);
    this.bullets = [];
    this.levelScore = 0;
    this.levelTimeLeft = this.mode.timer || 0;
    this.inv = 0;
    this.shake = 0;
    this.timeFlash = 0;
    this.particles = [];
    this.floats = [];
    const c = this.maze.center(this.maze.start);
    this.player = { x: c.x, y: c.y, angle: 0, targetAngle: 0, phase: 0, moving: false };
    this.joystick.active = false;
  }

  // ==================================================================
  //  Ввод
  // ==================================================================
  onKeyDown(code) {
    this.keys.add(code);
    if (code === 'Escape') {
      if (this.showSupport) {
        this.showSupport = false;
        return;
      }
      this.togglePause();
    }
    if (code === 'Enter' || code === 'Space') {
      if (this.state === SC.MENU) this.setState(SC.MODES);
      else if (this.state === SC.WIN) this.nextLevel();
      else if (this.state === SC.LOSE) this.startRun();
    }
  }

  onKeyUp(code) {
    this.keys.delete(code);
  }

  togglePause() {
    if (this.state === SC.PLAY) {
      this.state = SC.PAUSE;
      Platform.gameplayStop();
      this.audio.play('click');
    } else if (this.state === SC.PAUSE) {
      this.state = SC.PLAY;
      Platform.gameplayStart();
    } else if ([SC.MODES, SC.SHOP, SC.SETTINGS, SC.PURCHASES, SC.LEADERS].includes(this.state)) {
      this.setState(SC.MENU);
    }
  }

  onPointerMove(x, y) {
    this.pointer.x = x;
    this.pointer.y = y;
    if (this.joystick.active) {
      const dx = x - this.joystick.baseX;
      const dy = y - this.joystick.baseY;
      const len = Math.hypot(dx, dy);
      const max = 62;
      const k = len > max ? max / len : 1;
      this.joystick.kx = dx * k;
      this.joystick.ky = dy * k;
      const dead = 12;
      this.joystick.dx = len > dead ? (dx / len) : 0;
      this.joystick.dy = len > dead ? (dy / len) : 0;
    }
  }

  onPointerDown(x, y) {
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.down = true;
    this.pointer.downX = x;
    this.pointer.downY = y;
    this.audio.init();
    this.audio.resume();

    if (this.state === SC.PLAY && this.isTouch) {
      this.joystick.active = true;
      this.joystick.baseX = x;
      this.joystick.baseY = y;
      this.joystick.kx = 0;
      this.joystick.ky = 0;
      this.joystick.dx = 0;
      this.joystick.dy = 0;
    }
  }

  onPointerUp(x, y) {
    this.pointer.down = false;
    if (this.joystick.active) {
      this.joystick.active = false;
      this.joystick.dx = 0;
      this.joystick.dy = 0;
      return;
    }
    for (let i = this.clickables.length - 1; i >= 0; i -= 1) {
      const c = this.clickables[i];
      if (ui.inRect(c.rect, x, y) && ui.inRect(c.rect, this.pointer.downX, this.pointer.downY)) {
        c.fn();
        return;
      }
    }
  }

  // ==================================================================
  //  Обновление
  // ==================================================================
  update(dt) {
    this.time += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.6);
    this.updateEffects(dt);
    if (this.state === SC.PLAY) this.updatePlay(dt);
  }

  updatePlay(dt) {
    const dog = getDog(this.save.selected);
    const p = this.player;

    // обучение: подсказка про шипы гаснет, когда игрок подошёл к ловушке.
    // Проверяем в начале кадра, чтобы шаг не перескакивал в момент подбора косточки.
    if (this.tutorialStep === 1) {
      for (const trap of this.traps) {
        const c = this.maze.center(trap.cell);
        if (dist2(p.x, p.y, c.x, c.y) < (TILE * 1.25) ** 2) {
          this.tutorialStep = 2;
          break;
        }
      }
    }

    if (this.mode.timer) {
      this.levelTimeLeft -= dt;
      if (this.levelTimeLeft <= 0) {
        this.timeOut();
        if (this.state !== SC.PLAY) return;
      }
    }

    let dx = 0;
    let dy = 0;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) dx += 1;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) dx -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) dy += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) dy -= 1;
    if (this.joystick.active) {
      dx += this.joystick.dx;
      dy += this.joystick.dy;
    }

    const len = Math.hypot(dx, dy);
    const moving = len > 0.05;
    p.moving = moving;

    if (moving) {
      const nx = dx / len;
      const ny = dy / len;
      const speed = PLAYER_SPEED * dog.speedMult;
      this.movePlayer(nx * speed * dt, ny * speed * dt);
      p.phase += dt * 11;
      if (Math.abs(nx) > Math.abs(ny)) p.targetAngle = nx > 0 ? 0 : 180;
      else p.targetAngle = ny > 0 ? 270 : 90;
      if (Math.random() < dt * 14) this.puff(p.x, p.y);
    } else {
      p.phase += dt * 2.2;
    }

    p.angle = lerpAngle(p.angle, p.targetAngle, Math.min(1, dt * 16));

    if (this.inv > 0) this.inv = Math.max(0, this.inv - dt);
    if (this.timeFlash > 0) this.timeFlash = Math.max(0, this.timeFlash - dt);

    // шипы
    for (const trap of this.traps) {
      if (!this.trapActive(trap)) continue;
      const c = this.maze.center(trap.cell);
      if (dist2(p.x, p.y, c.x, c.y) < (TILE * 0.34) ** 2) this.hitTrap(trap);
    }

    // пистолетики
    this.updateGuns(dt);

    // косточки
    for (const bone of this.bones) {
      if (bone.taken) continue;
      const c = this.maze.center(bone.cell);
      if (dist2(p.x, p.y, c.x, c.y) < (TILE * 0.38) ** 2) this.pickBone(bone, c.x, c.y);
    }

    // выход
    const e = this.maze.center(this.maze.exit);
    if (dist2(p.x, p.y, e.x, e.y) < (TILE * 0.34) ** 2) this.winLevel();
  }

  movePlayer(dx, dy) {
    const p = this.player;
    const h = PLAYER_HALF;
    const rect = { x: p.x - h, y: p.y - h, w: h * 2, h: h * 2 };

    p.x += dx;
    rect.x += dx;
    for (const w of this.maze.walls) {
      if (overlap(rect, w)) {
        if (dx > 0) { p.x = w.x - h; rect.x = p.x - h; }
        else if (dx < 0) { p.x = w.x + w.w + h; rect.x = p.x - h; }
      }
    }

    p.y += dy;
    rect.y += dy;
    for (const w of this.maze.walls) {
      if (overlap(rect, w)) {
        if (dy > 0) { p.y = w.y - h; rect.y = p.y - h; }
        else if (dy < 0) { p.y = w.y + w.h + h; rect.y = p.y - h; }
      }
    }
  }

  trapActive(trap) {
    return Math.sin(this.time * 3 + trap.phase) > 0;
  }

  updateGuns(dt) {
    const p = this.player;

    for (const gun of this.guns) {
      gun.t -= dt;
      if (gun.t <= 0) {
        gun.t = Math.max(1.5, 2.8 - this.level * 0.1);
        this.fire(gun);
      }
    }

    const alive = [];
    for (const b of this.bullets) {
      b.life -= dt;
      b.x += b.dir[0] * 390 * dt;
      b.y += b.dir[1] * 390 * dt;

      const cx = Math.floor((b.x - MAZE_X) / TILE);
      const cy = Math.floor((b.y - MAZE_Y) / TILE);
      if (b.life <= 0 || this.maze.isWall(cx, cy)) {
        this.burst(b.x, b.y, '#ffc878', 4);
        continue;
      }
      if (dist2(p.x, p.y, b.x, b.y) < (PLAYER_HALF + 3) ** 2) {
        this.damage(b.x, b.y, 'попадание!');
        continue;
      }
      alive.push(b);
    }
    this.bullets = alive;
  }

  fire(gun) {
    const c = this.maze.center(gun.cell);
    this.bullets.push({
      x: c.x + gun.dir[0] * 18,
      y: c.y + gun.dir[1] * 18,
      dir: gun.dir,
      life: 0.9,
    });
    this.audio.play('shot');
  }

  damage(x, y, label = '-1 жизнь') {
    if (this.inv > 0) return;
    this.inv = INVULNERABLE_TIME;
    this.shake = 0.55;
    this.audio.play('hurt');
    this.burst(x, y, COLORS.bad, 18);

    if (this.mode.timer) {
      this.levelTimeLeft = Math.max(0, this.levelTimeLeft - 10);
      this.timeFlash = 0.6;
      this.addFloat(x, y - 10, '-10 сек', COLORS.bad);
      if (this.levelTimeLeft <= 0) this.timeOut();
      return;
    }

    this.lives -= 1;
    this.addFloat(x, y - 10, label, COLORS.bad);
    if (this.lives <= 0) this.lose();
  }

  hitTrap(trap) {
    const c = this.maze.center(trap.cell);
    this.damage(c.x, c.y);
  }

  timeOut() {
    this.lives -= 1;
    this.shake = 0.6;
    this.timeFlash = 1;
    this.audio.play('hurt');
    this.addFloat(this.player.x, this.player.y - 24, 'Время вышло!', COLORS.bad);
    if (this.lives <= 0) this.lose();
    else this.levelTimeLeft = this.mode.timer;
  }

  mult() {
    const dog = getDog(this.save.selected);
    return (dog.scoreMult || 1) * this.mode.scoreMult;
  }

  pickBone(bone, x, y) {
    bone.taken = true;
    const dog = getDog(this.save.selected);
    const gain = Math.floor(BONE_SCORE * dog.boneMult * this.mult());
    this.levelScore += gain;
    this.save.addPoints(gain);
    this.save.data.totalBones = (this.save.data.totalBones || 0) + 1;
    this.save.save();
    this.audio.play('pick');
    this.burst(x, y, COLORS.accent, 14);
    this.addFloat(x, y - 12, `+${gain}`, COLORS.accent);
    // обучение: первая косточка собрана — переходим к подсказке про шипы
    if (this.tutorialStep === 0) this.tutorialStep = 1;
  }

  winLevel() {
    this.winLivesLeft = this.lives;
    // обучение пройдено — больше не показываем
    if (!this.save.data.tutorialDone) {
      this.save.data.tutorialDone = true;
      this.tutorialStep = null;
    }
    const levelBonus = LEVEL_BONUS;
    const livesBonus = this.lives * LIFE_BONUS;
    const timeBonus = this.mode.timer ? Math.floor(this.levelTimeLeft * 3) : 0;
    const bonus = Math.floor((levelBonus + livesBonus + timeBonus) * this.mult());
    this.levelScore += bonus;
    this.runScore += this.levelScore;
    this.save.addPoints(bonus);
    this.save.data.bestLevel = Math.max(this.save.data.bestLevel || 1, this.level);
    this.save.save();
    this.winBreakdown = { level: levelBonus, lives: livesBonus, time: timeBonus, bonus };
    this.lives = Math.min(this.maxLives, this.lives + 1);
    this.audio.play('win');
    this.burst(this.player.x, this.player.y, COLORS.good, 40);
    this.state = SC.WIN;
    Platform.gameplayStop();
  }

  lose() {
    this.runScore += this.levelScore;
    this.audio.play('lose');
    this.state = SC.LOSE;
    Platform.gameplayStop();
    this.submitRunScore();
  }

  /** Отправить результат забега в лидерборд (для VK отключено: нужен сервер). */
  async submitRunScore() {
    if (!Platform.lb || !this.runScore) return;
    if (this.runScore <= (this.save.data.bestRun || 0)) return;
    this.save.data.bestRun = this.runScore;
    this.save.save();
    await Platform.submitScore('best_run', this.runScore);
  }

  openLeaders() {
    this.state = SC.LEADERS;
    this.leaders = [];
    this.userRank = null;
    this.leadersError = false;
    if (!Platform.lb) {
      this.leadersError = true;
      return;
    }
    this.leadersLoading = true;
    Platform.getTop('best_run', 10).then((res) => {
      this.leadersLoading = false;
      this.leaders = res.entries;
      this.userRank = res.userRank;
      this.leadersError = !res.ok;
    });
  }

  openPurchases() {
    this.state = SC.PURCHASES;
    this.purchaseMessage = '';
  }

  async buyProduct(id) {
    if (this.purchaseBusy) return;
    this.purchaseBusy = true;
    const purchase = await Platform.purchase(id, id === 'chest');
    this.purchaseBusy = false;
    if (!purchase) {
      this.purchaseMessage = 'Покупка не завершена';
      this.purchaseMessageUntil = this.time + 3;
      return;
    }
    if (id === 'chest') this.grantChest();
    if (id === 'no_ads') {
      this.save.data.noAds = true;
      this.save.save();
      this.purchaseMessage = 'Реклама отключена';
      this.purchaseMessageUntil = this.time + 3;
    }
    this.audio.play('buy');
  }

  /** Сундук: открывает случайную не купленную собаку, иначе даёт очки. */
  grantChest() {
    const locked = DOGS.filter((d) => !this.save.owns(d.id) && d.price > 0);
    if (locked.length) {
      const dog = locked[Math.floor(Math.random() * locked.length)];
      this.save.data.owned.push(dog.id);
      this.save.save();
      this.purchaseMessage = `Открыт ${dog.name}!`;
    } else {
      this.save.addPoints(500);
      this.save.save();
      this.purchaseMessage = 'Все собаки открыты: +500 очков';
    }
    this.purchaseMessageUntil = this.time + 4;
  }

  // ==================================================================
  //  Эффекты
  // ==================================================================
  burst(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 150;
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.45,
        max: 0.8,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  puff(x, y) {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 12,
      y: y + 4 + Math.random() * 8,
      vx: (Math.random() - 0.5) * 20,
      vy: -4 - Math.random() * 12,
      life: 0.45,
      max: 0.45,
      color: '#78709a',
      size: 2 + Math.random(),
    });
  }

  addFloat(x, y, text, color) {
    this.floats.push({ x, y, text, color, life: 1 });
  }

  updateEffects(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy = p.vy * 0.94 + 60 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const f of this.floats) {
      f.life -= dt;
      f.y -= 34 * dt;
    }
    this.floats = this.floats.filter((f) => f.life > 0);
  }

  // ==================================================================
  //  UI-хелперы
  // ==================================================================
  clickArea(rect, fn) {
    this.clickables.push({ rect, fn });
  }

  button(rect, label, fn, opts = {}) {
    const hover = !opts.disabled && ui.inRect(rect, this.pointer.x, this.pointer.y);
    ui.button(this.ctx, rect, label, { ...opts, hover, enabled: !opts.disabled });
    this.clickArea(rect, fn);
  }

  // ==================================================================
  //  Отрисовка
  // ==================================================================
  draw() {
    const ctx = this.ctx;
    this.clickables = [];
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    if ([SC.PLAY, SC.PAUSE, SC.WIN, SC.LOSE].includes(this.state) && this.mazeCanvas) {
      this.drawWorld(ctx);
    } else {
      ctx.drawImage(this.bg, 0, 0);
      if (this.state === SC.MENU) this.drawMenu(ctx);
      else if (this.state === SC.MODES) this.drawModes(ctx);
      else if (this.state === SC.SHOP) this.drawShop(ctx);
      else if (this.state === SC.SETTINGS) this.drawSettings(ctx);
      else if (this.state === SC.PURCHASES) this.drawPurchases(ctx);
      else if (this.state === SC.LEADERS) this.drawLeaders(ctx);
    }

    if (this.state === SC.PAUSE) this.drawPause(ctx);
    else if (this.state === SC.WIN) this.drawWin(ctx);
    else if (this.state === SC.LOSE) this.drawLose(ctx);

    if (this.state === SC.PLAY && this.isTouch) this.drawJoystick(ctx);
  }

  // -- мир -----------------------------------------------------------
  drawWorld(ctx) {
    ctx.drawImage(this.bg, 0, 0);

    let ox = 0;
    let oy = 0;
    if (this.shake > 0) {
      const amp = this.shake * 10;
      ox = (Math.random() * 2 - 1) * amp;
      oy = (Math.random() * 2 - 1) * amp;
    }

    ui.panel(ctx, MAZE_X - 12, MAZE_Y - 12, MAZE_W + 24, MAZE_H + 24, {
      fill: '#1e1b2a', stroke: '#3a3452', radius: 16,
    });

    ctx.save();
    ctx.translate(ox, oy);
    ctx.drawImage(this.mazeCanvas, MAZE_X, MAZE_Y);

    // выход
    const e = this.maze.center(this.maze.exit);
    this.exitGlow = (this.exitGlow + 0.06) % (Math.PI * 2);
    const radius = TILE * 0.3 + Math.sin(this.exitGlow * 1.6) * 3;
    const glow = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, TILE * 0.9);
    glow.addColorStop(0, 'rgba(120,220,160,0.30)');
    glow.addColorStop(1, 'rgba(120,220,160,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(e.x - TILE, e.y - TILE, TILE * 2, TILE * 2);
    ctx.beginPath();
    ctx.arc(e.x, e.y, radius + 3, 0, Math.PI * 2);
    ctx.fillStyle = '#3c785a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(e.x, e.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.good;
    ctx.fill();
    this.drawFlag(ctx, e.x, e.y - 2);

    // косточки
    for (const bone of this.bones) {
      if (bone.taken) continue;
      const c = this.maze.center(bone.cell);
      const bob = Math.sin(this.time * 3 + c.x * 0.05) * 3;
      ui.bone(ctx, c.x, c.y + bob, 15, Math.sin(this.time * 2 + c.x * 0.02) * 12);
    }

    // шипы
    for (const trap of this.traps) {
      const c = this.maze.center(trap.cell);
      this.drawTrap(ctx, c.x, c.y, this.trapActive(trap));
    }

    // пистолетики
    for (const gun of this.guns) {
      const c = this.maze.center(gun.cell);
      this.drawGun(ctx, c.x, c.y, gun);
    }

    // пули
    for (const b of this.bullets) {
      ctx.strokeStyle = '#ffb45a';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x - b.dir[0] * 12, b.y - b.dir[1] * 12);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe2a0';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#ff8c32';
      ctx.fill();
    }

    // собака
    const p = this.player;
    const dog = getDog(this.save.selected);
    const blink = this.inv > 0 && Math.floor(this.time * 18) % 2 === 0;
    drawShadow(ctx, p.x, p.y, 0.85);
    if (!blink) drawDog(ctx, dog, p.x, p.y, p.angle, p.phase, 0.88);

    // частицы
    for (const part of this.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, part.life / part.max));
      ctx.beginPath();
      ctx.arc(part.x, part.y, part.size, 0, Math.PI * 2);
      ctx.fillStyle = part.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // всплывающий текст
    for (const f of this.floats) {
      ui.text(ctx, f.text, f.x, f.y, {
        size: 22, color: f.color, weight: 700, align: 'center', alpha: Math.max(0, Math.min(1, f.life)),
      });
    }
    ctx.restore();

    if (this.mode.fog) {
      this.drawFog(ctx, p.x + ox, p.y + oy);
      ctx.beginPath();
      ctx.arc(e.x + ox, e.y + oy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#6ab088';
      ctx.fill();
    }

    if (this.tutorialStep !== null) this.drawTutorial(ctx, ox, oy);

    this.drawHud(ctx);
  }

  tutorialTarget() {
    if (this.tutorialStep === 0) {
      const bone = this.bones.find((b) => !b.taken);
      return bone ? this.maze.center(bone.cell) : null;
    }
    if (this.tutorialStep === 1) {
      const trap = this.traps[0];
      return trap ? this.maze.center(trap.cell) : null;
    }
    return this.maze.center(this.maze.exit);
  }

  drawTutorial(ctx, ox, oy) {
    const hints = [
      'Собери косточку — за неё дают очки',
      'Шипы прячутся. Иди, когда они внизу',
      'Дойди до зелёного флажка',
    ];
    const step = this.tutorialStep;
    if (step === null || step === undefined || step > 2) return;

    // пульсирующее кольцо у цели
    const target = this.tutorialTarget();
    if (target) {
      const pulse = 1 + Math.sin(this.time * 4) * 0.12;
      ctx.save();
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(target.x + ox, target.y + oy, 17 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(target.x + ox, target.y + oy, 26 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // плашка с подсказкой — под лабиринтом, чтобы не закрывать поле
    const bar = { x: MAZE_X + 40, y: MAZE_Y + MAZE_H + 10, w: MAZE_W - 80, h: 42 };
    ui.fillRound(ctx, bar.x, bar.y, bar.w, bar.h, 14, 'rgba(18, 16, 28, 0.92)');
    ctx.strokeStyle = 'rgba(255,196,92,0.55)';
    ctx.lineWidth = 2;
    ui.roundRect(ctx, bar.x + 1, bar.y + 1, bar.w - 2, bar.h - 2, 14);
    ctx.stroke();

    ui.text(ctx, hints[step], bar.x + 18, bar.y + 27, {
      size: 18, weight: 700, color: COLORS.accent,
    });
    ui.text(ctx, `${step + 1}/3`, bar.x + bar.w - 16, bar.y + 27, {
      size: 15, color: COLORS.textDim, align: 'right',
    });
  }

  drawTrap(ctx, x, y, active) {
    const r = TILE * 0.33;
    ctx.beginPath();
    ctx.arc(x, y, r + 4, 0, Math.PI * 2);
    ctx.fillStyle = '#1a121a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#2e1c24';
    ctx.fill();

    if (active) {
      for (let i = 0; i < 5; i += 1) {
        const ang = (i * Math.PI * 2) / 5;
        const tip = [x + Math.cos(ang) * r * 0.95, y + Math.sin(ang) * r * 0.95];
        const b1 = [x + Math.cos(ang + 0.55) * r * 0.32, y + Math.sin(ang + 0.55) * r * 0.32];
        const b2 = [x + Math.cos(ang - 0.55) * r * 0.32, y + Math.sin(ang - 0.55) * r * 0.32];
        ctx.beginPath();
        ctx.moveTo(tip[0], tip[1]);
        ctx.lineTo(b1[0], b1[1]);
        ctx.lineTo(b2[0], b2[1]);
        ctx.closePath();
        ctx.fillStyle = '#e88a8a';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(x, y, Math.max(2, r / 4), 0, Math.PI * 2);
      ctx.fillStyle = '#96424e';
      ctx.fill();
    } else {
      ctx.strokeStyle = '#784654';
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i += 1) {
        const ang = (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(ang) * r * 0.55, y + Math.sin(ang) * r * 0.55);
        ctx.lineTo(x + Math.cos(ang) * r * 0.85, y + Math.sin(ang) * r * 0.85);
        ctx.stroke();
      }
    }
  }

  drawGun(ctx, x, y, gun) {
    const charge = Math.max(0, Math.min(1, 1 - gun.t / 0.5));
    const [dx, dy] = gun.dir;

    if (charge > 0) {
      ctx.fillStyle = 'rgba(250,150,80,0.75)';
      for (let step = 1; step <= 5; step += 1) {
        ctx.beginPath();
        ctx.arc(x + dx * TILE * step, y + dy * TILE * step, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // тумба
    ctx.beginPath();
    ctx.ellipse(x, y, 15, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#1a1624';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,128,74,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((-gun.angle * Math.PI) / 180);
    const s = 1.08;
    ctx.scale(s, s);

    // ствол
    ctx.fillStyle = '#bc603a';
    ctx.beginPath();
    ctx.roundRect(26, 10, 14, 6, 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(39, 13, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#342a28';
    ctx.fill();

    // корпус
    ctx.fillStyle = '#e8804a';
    ctx.beginPath();
    ctx.roundRect(4, 8, 25, 11, 5);
    ctx.fill();
    ctx.fillStyle = '#fca86e';
    ctx.beginPath();
    ctx.roundRect(6, 9, 20, 3, 2);
    ctx.fill();
    ctx.fillStyle = '#ffecd0';
    ctx.beginPath();
    ctx.roundRect(20, 14, 8, 3, 1);
    ctx.fill();

    // барабан
    ctx.beginPath();
    ctx.arc(13, 14, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#aa5834';
    ctx.fill();

    // рукоятка и скоба
    ctx.fillStyle = '#5c4840';
    ctx.beginPath();
    ctx.moveTo(8, 19);
    ctx.lineTo(17, 19);
    ctx.lineTo(19, 28);
    ctx.lineTo(10, 28);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5c4840';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(21.5, 23, 4.5, 4, 0, 0, Math.PI * 2);
    ctx.stroke();

    // вспышка
    if (charge > 0.75) {
      const a = (charge - 0.75) / 0.25;
      ctx.beginPath();
      ctx.arc(40, 13, 9 * a + 2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,170,80,${0.75 * a})`;
      ctx.fill();
    }
    ctx.restore();
  }

  drawFlag(ctx, x, y) {
    ctx.strokeStyle = '#f0f4f0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 18);
    ctx.lineTo(x - 7, y + 13);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 18);
    ctx.lineTo(x + 14, y - 11);
    ctx.lineTo(x - 7, y - 4);
    ctx.closePath();
    ctx.fillStyle = '#60c88c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - 7, y - 18, 2, 0, Math.PI * 2);
    ctx.fillStyle = '#f0f4f0';
    ctx.fill();
  }

  drawFog(ctx, cx, cy, radius = 250) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    g.addColorStop(0, 'rgba(4,3,10,0)');
    g.addColorStop(0.55, 'rgba(4,3,10,0.14)');
    g.addColorStop(0.82, 'rgba(4,3,10,0.78)');
    g.addColorStop(1, 'rgba(4,3,10,0.96)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  drawHud(ctx) {
    ui.panel(ctx, 40, 22, WIDTH - 80, 118, { fill: COLORS.panel, stroke: COLORS.border, radius: 20, shadow: false });

    const dog = getDog(this.save.selected);
    ui.text(ctx, `Уровень ${this.level}`, 72, 58, { size: 30, weight: 700 });
    ui.text(ctx, `${dog.name}  ·  ${this.mode.name}`, 74, 96, { size: 18, color: COLORS.textDim });

    const totalW = this.maxLives * 34;
    ui.hearts(ctx, WIDTH / 2 - totalW / 2, 58, this.lives, this.maxLives, 22);

    if (this.mode.timer) {
      const left = Math.max(0, this.levelTimeLeft);
      const color = left < 12 ? COLORS.bad : left < 25 ? COLORS.accent : COLORS.good;
      const mm = Math.floor(left / 60);
      const ss = String(Math.floor(left % 60)).padStart(2, '0');
      ui.text(ctx, `${mm}:${ss}`, WIDTH / 2, 98, { size: 26, color, weight: 700, align: 'center' });
      const frac = Math.max(0, Math.min(1, left / this.mode.timer));
      ctx.fillStyle = '#3c3650';
      ctx.beginPath();
      ctx.roundRect(WIDTH / 2 - 110, 112, 220, 6, 3);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(WIDTH / 2 - 110, 112, 220 * frac, 6, 3);
      ctx.fill();
    }

    ui.coin(ctx, WIDTH - 208, 62, 15);
    ui.text(ctx, String(this.save.points), WIDTH - 184, 62, {
      size: 30, color: COLORS.accent, weight: 700, baseline: 'middle',
    });
    ui.text(ctx, `за уровень +${this.levelScore}`, WIDTH - 72, 100, {
      size: 17, color: COLORS.textDim, align: 'right',
    });

    if (this.inv > 0) {
      ctx.fillStyle = '#46282f';
      ctx.beginPath();
      ctx.roundRect(WIDTH - 232, 120, 160, 6, 3);
      ctx.fill();
      ctx.fillStyle = COLORS.bad;
      ctx.beginPath();
      ctx.roundRect(WIDTH - 232, 120, (160 * this.inv) / INVULNERABLE_TIME, 6, 3);
      ctx.fill();
    }

    let hint = 'Стрелки / WASD — движение    ·    Esc — пауза';
    if (this.isTouch) hint = 'Ведите пальцем — движение';
    else if (this.mode.timer) hint = 'Стрелки / WASD — движение    ·    шипы и пули крадут время    ·    Esc — пауза';
    else if (this.guns.length) hint = 'Стрелки / WASD — движение    ·    пистолетики стреляют по коридору    ·    Esc — пауза';
    if (this.tutorialStep === null) {
      ui.text(ctx, hint, WIDTH / 2, 754, { size: 18, color: COLORS.textDim, align: 'center' });
    }
  }

  drawJoystick(ctx) {
    const j = this.joystick;
    const x = j.active ? j.baseX + j.kx : 110;
    const y = j.active ? j.baseY + j.ky : 690;
    const bx = j.active ? j.baseX : 110;
    const by = j.active ? j.baseY : 690;
    ctx.save();
    ctx.globalAlpha = j.active ? 0.55 : 0.22;
    ctx.beginPath();
    ctx.arc(bx, by, 62, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,18,30,0.6)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,196,92,0.75)';
    ctx.fill();
    ctx.restore();
  }

  // -- меню ----------------------------------------------------------
  drawMenu(ctx) {
    ui.text(ctx, 'ЛАБРИДОГ', 120, 132, { size: 78, weight: 800 });
    ui.text(ctx, 'лабиринт с собакой', 122, 198, { size: 30, color: COLORS.accent, weight: 700 });
    ui.text(ctx, '8 собак · 4 режима · магазин', 122, 258, { size: 20, color: COLORS.textDim });

    const items = [
      ['Играть', () => this.setState(SC.MODES), 'primary'],
      ['Магазин собак', () => this.setState(SC.SHOP), 'ghost'],
    ];
    if (Platform.lb) items.push(['Рекорды', () => this.openLeaders(), 'ghost']);
    items.push(['Настройки', () => this.setState(SC.SETTINGS), 'ghost']);

    items.forEach(([label, fn, kind], i) => {
      const primary = i === 0;
      this.button(
        { x: 120, y: 372 + i * 78, w: 320, h: primary ? 64 : 56 },
        label, fn, { kind, size: primary ? 26 : 22 },
      );
    });

    const card = { x: 680, y: 250, w: 340, h: 420 };
    ui.panel(ctx, card.x, card.y, card.w, card.h, { fill: COLORS.panel, stroke: COLORS.border, radius: 24 });
    const dog = getDog(this.save.selected);
    ui.text(ctx, 'Ваш напарник', card.x + card.w / 2, card.y + 44, { size: 20, color: COLORS.textDim, align: 'center' });

    drawShadow(ctx, card.x + card.w / 2, card.y + 250, 1.6);
    drawDog(ctx, dog, card.x + card.w / 2, card.y + 215, 0, this.time * 6, 2.2);

    ui.text(ctx, dog.name, card.x + card.w / 2, card.y + 316, { size: 34, weight: 700, align: 'center' });
    ui.text(ctx, dog.perk, card.x + card.w / 2, card.y + 350, { size: 17, color: COLORS.accent, align: 'center' });
    ui.text(ctx, `Лучший уровень: ${this.save.data.bestLevel || 1}`, card.x + card.w / 2, card.y + 384, {
      size: 18, color: COLORS.textDim, align: 'center',
    });
    ui.text(ctx, `Режим: ${this.mode.name}`, card.x + card.w / 2, card.y + 410, {
      size: 18, color: this.mode.color, weight: 700, align: 'center',
    });

    ui.coin(ctx, WIDTH - 210, 62, 15);
    ui.text(ctx, String(this.save.points), WIDTH - 186, 62, {
      size: 30, color: COLORS.accent, weight: 700, baseline: 'middle',
    });
    ui.text(ctx, `Собрано косточек: ${this.save.data.totalBones || 0}`, 120, 700, {
      size: 18, color: COLORS.textDim,
    });
  }

  // -- режимы --------------------------------------------------------
  drawModes(ctx) {
    ui.text(ctx, 'ВЫБЕРИ РЕЖИМ', 58, 74, { size: 40, weight: 800 });
    ui.text(ctx, 'Правила и множитель очков у каждого режима свои', 60, 104, {
      size: 17, color: COLORS.textDim,
    });

    const w = 250;
    const h = 498;
    const gap = 20;
    const x0 = (WIDTH - (4 * w + 3 * gap)) / 2;
    const y0 = 140;

    MODES.forEach((mode, i) => {
      const rect = { x: x0 + i * (w + gap), y: y0, w, h };
      const hover = ui.inRect(rect, this.pointer.x, this.pointer.y);
      const active = this.save.mode === mode.id;
      ui.panel(ctx, rect.x, rect.y, rect.w, rect.h, {
        fill: COLORS.panel, stroke: active || hover ? mode.color : COLORS.border, radius: 22,
      });
      if (active) {
        ui.text(ctx, 'ВЫБРАН', rect.x + w / 2, rect.y + 26, {
          size: 13, color: mode.color, weight: 700, align: 'center',
        });
      }
      ui.modeIcon(ctx, mode.icon, rect.x + w / 2, rect.y + 92, 42, mode.color);
      ui.text(ctx, mode.name, rect.x + w / 2, rect.y + 172, { size: 26, weight: 700, align: 'center' });
      ui.text(ctx, mode.tagline, rect.x + w / 2, rect.y + 202, { size: 15, color: mode.color, align: 'center' });

      let yy = rect.y + 248;
      for (const rule of mode.rules) {
        ctx.beginPath();
        ctx.arc(rect.x + 30, yy - 5, 3, 0, Math.PI * 2);
        ctx.fillStyle = mode.color;
        ctx.fill();
        ui.text(ctx, rule, rect.x + 42, yy, { size: 16 });
        yy += 30;
      }

      yy = rect.y + 348;
      for (const line of wrapText(ctx, tr(mode.desc), w - 48, 14)) {
        ui.text(ctx, line, rect.x + 24, yy, { size: 14, color: COLORS.textDim });
        yy += 20;
      }

      const btn = { x: rect.x + 24, y: rect.bottom || rect.y + rect.h - 62, w: w - 48, h: 40 };
      const bY = rect.y + rect.h - 62;
      const btnRect = { x: rect.x + 24, y: bY, w: w - 48, h: 40 };
      ui.fillRound(ctx, btnRect.x, btnRect.y, btnRect.w, btnRect.h, 12,
        active || hover ? mode.color : COLORS.panelLight);
      ui.text(ctx, 'Играть', btnRect.x + btnRect.w / 2, btnRect.y + 26, {
        size: 18, weight: 700, align: 'center', color: active || hover ? '#1e1a28' : COLORS.text,
      });
      this.clickArea(rect, () => this.startRun(mode.id));
      void btn;
    });

    this.button({ x: WIDTH / 2 - 160, y: 706, w: 320, h: 54 }, 'Назад', () => this.setState(SC.MENU));
  }

  // -- магазин -------------------------------------------------------
  drawShop(ctx) {
    ui.text(ctx, 'МАГАЗИН СОБАК', 58, 60, { size: 40, weight: 800 });
    ui.text(ctx, `Открыто ${this.save.owned.length} из ${DOGS.length} — заходите за новыми напарниками`,
      60, 92, { size: 17, color: COLORS.textDim });

    ui.coin(ctx, WIDTH - 172, 56, 16);
    ui.text(ctx, String(this.save.points), WIDTH - 146, 56, {
      size: 30, color: COLORS.accent, weight: 700, baseline: 'middle',
    });

    const w = 236;
    const h = 282;
    const gap = 20;
    const cols = 4;
    const x0 = (WIDTH - (cols * w + (cols - 1) * gap)) / 2;
    const y0 = 118;

    DOGS.forEach((dog, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const rect = {
        x: x0 + col * (w + gap), y: y0 + row * (h + 22), w, h,
      };
      const owned = this.save.owns(dog.id);
      const selected = this.save.selected === dog.id;
      const afford = this.save.points >= dog.price;
      const hover = ui.inRect(rect, this.pointer.x, this.pointer.y);

      const stroke = selected ? COLORS.good : (afford && hover && !owned ? COLORS.accent : COLORS.border);
      ui.panel(ctx, rect.x, rect.y, rect.w, rect.h, { fill: COLORS.panel, stroke, radius: 18 });

      let status = 'НЕ ХВАТАЕТ';
      let statusColor = COLORS.textDim;
      if (selected) { status = 'ВЫБРАНО'; statusColor = COLORS.good; }
      else if (owned) { status = 'КУПЛЕНО'; statusColor = COLORS.textDim; }
      else if (afford) { status = 'МОЖНО КУПИТЬ'; statusColor = COLORS.accent; }
      ui.text(ctx, status, rect.x + w / 2, rect.y + 24, {
        size: 12, color: statusColor, weight: 700, align: 'center',
      });

      const phase = hover || selected ? this.time * 6 : this.time * 2.4;
      drawShadow(ctx, rect.x + w / 2, rect.y + 150, 1.3);
      drawDog(ctx, dog, rect.x + w / 2, rect.y + 108, 0, phase, 1.55);

      ui.text(ctx, dog.name, rect.x + w / 2, rect.y + 182, { size: 24, weight: 700, align: 'center' });
      ui.text(ctx, dog.perk, rect.x + w / 2, rect.y + 208, { size: 14, color: COLORS.accent, align: 'center' });

      const bar = { x: rect.x + 16, y: rect.y + h - 46, w: w - 32, h: 34 };
      if (owned) {
        ui.fillRound(ctx, bar.x, bar.y, bar.w, bar.h, 10, COLORS.panelLight);
        ui.text(ctx, selected ? 'Играю с ним' : 'Выбрать', bar.x + bar.w / 2, bar.y + 23, {
          size: 16, weight: 700, align: 'center', color: selected ? COLORS.good : COLORS.text,
        });
      } else {
        ui.fillRound(ctx, bar.x, bar.y, bar.w, bar.h, 10, afford ? COLORS.accentDark : '#363050');
        ui.coin(ctx, bar.x + bar.w / 2 - 34, bar.y + bar.h / 2, 11);
        ui.text(ctx, String(dog.price), bar.x + bar.w / 2 - 14, bar.y + 23, {
          size: 19, weight: 700, color: afford ? '#2c2008' : COLORS.text,
        });
      }

      this.clickArea(rect, () => {
        if (this.save.owns(dog.id)) {
          if (this.save.selected !== dog.id) {
            this.save.selected = dog.id;
            this.save.save();
            this.audio.play('click');
          }
        } else if (this.save.buy(dog.id, dog.price)) {
          this.audio.play('buy');
          this.burst(rect.x + w / 2, rect.y + h / 2, COLORS.accent, 24);
        } else {
          this.audio.play('hurt');
        }
      });
    });

    this.button({ x: 58, y: 744, w: 200, h: 46 }, 'Назад', () => this.setState(SC.MENU));
    if (Platform.catalog.length) {
      this.button({ x: 274, y: 744, w: 240, h: 46 }, 'Покупки', () => this.openPurchases(), { kind: 'primary' });
    }
  }

  // -- настройки -----------------------------------------------------
  drawSettings(ctx) {
    ui.text(ctx, 'НАСТРОЙКИ', 120, 60, { size: 46, weight: 800 });

    ui.panel(ctx, 260, 240, 600, 504, { fill: COLORS.panel, stroke: COLORS.border, radius: 24 });

    ui.text(ctx, 'Звук', 300, 318, { size: 22 });
    // переключатель
    const box = { x: 760, y: 300, w: 64, h: 32 };
    const on = this.save.sound;
    ui.fillRound(ctx, box.x, box.y, box.w, box.h, 16, on ? '#3c8c64' : '#423c54');
    ctx.beginPath();
    ctx.arc(on ? box.x + box.w - 16 : box.x + 16, box.y + box.h / 2, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#f0f0f5';
    ctx.fill();
    ui.text(ctx, on ? 'ВКЛ' : 'ВЫКЛ', box.x - 14, 322, {
      size: 16, weight: 700, align: 'right', color: on ? COLORS.good : COLORS.textDim,
    });
    this.clickArea({ x: 290, y: 296, w: 520, h: 44 }, () => {
      this.save.sound = !this.save.sound;
      this.save.save();
      this.audio.setEnabled(this.save.sound);
      this.audio.play('click');
    });

    ui.text(ctx, 'Сложность', 300, 372, { size: 22 });
    const segW = Math.floor(520 / 3);
    DIFF_NAMES.forEach((name, i) => {
      const cell = { x: 300 + i * segW, y: 392, w: segW - 6, h: 48 };
      const active = DIFF_KEYS[i] === this.save.difficulty;
      const hover = ui.inRect(cell, this.pointer.x, this.pointer.y);
      ui.fillRound(ctx, cell.x, cell.y, cell.w, cell.h, 12,
        active ? COLORS.accentDark : (hover ? '#3f3a56' : COLORS.panel));
      ui.text(ctx, name, cell.x + cell.w / 2, cell.y + 30, {
        size: 18, weight: 700, align: 'center', color: active ? '#2c2008' : COLORS.text,
      });
      this.clickArea(cell, () => {
        this.save.difficulty = DIFF_KEYS[i];
        this.save.save();
        this.audio.play('click');
      });
    });

    ui.text(ctx,
      `Лучший уровень: ${this.save.data.bestLevel || 1}    ·    Косточек: ${this.save.data.totalBones || 0}    ·    Запусков: ${this.save.data.runs || 0}`,
      WIDTH / 2, 492, { size: 17, color: COLORS.textDim, align: 'center' });

    this.button({ x: 300, y: 548, w: 520, h: 54 },
      this.time < this.confirmResetUntil ? 'Точно? Нажмите ещё раз' : 'Сбросить прогресс',
      () => {
        if (this.time < this.confirmResetUntil) {
          this.save.reset();
          this.audio.setEnabled(this.save.sound);
          this.audio.play('lose');
        } else {
          this.confirmResetUntil = this.time + 3;
          this.audio.play('click');
        }
      }, { kind: 'danger' });

    this.button({ x: 300, y: 616, w: 520, h: 54 }, 'Назад', () => this.setState(SC.MENU));

    this.button({ x: 300, y: 682, w: 520, h: 46 }, 'Поддержка', () => {
      this.showSupport = true;
      this.audio.play('click');
    }, { size: 18 });

    if (this.showSupport) this.drawSupport(ctx);
  }

  drawSupport(ctx) {
    // затемнение и перехват кликов вне окна
    ctx.fillStyle = 'rgba(8, 7, 13, 0.74)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    this.clickArea({ x: 0, y: 0, w: WIDTH, h: HEIGHT }, () => {});

    const w = 600;
    const h = 330;
    const x = (WIDTH - w) / 2;
    const y = (HEIGHT - h) / 2;
    ui.panel(ctx, x, y, w, h, { fill: COLORS.panel, stroke: COLORS.border, radius: 22 });

    ui.text(ctx, 'Поддержка', x + 32, y + 58, { size: 28, weight: 800 });
    ui.text(ctx, 'Напишите нам, если что-то пошло не так:', x + 32, y + 104, {
      size: 18, color: COLORS.textDim,
    });
    ui.text(ctx, SUPPORT_EMAIL, x + 32, y + 148, {
      size: 24, weight: 700, color: COLORS.accent,
    });

    this.button({ x: x + 32, y: y + h - 126, w: w - 64, h: 50 }, 'Открыть почту', () => {
      Platform.openUrl(SUPPORT_URL);
      this.audio.play('click');
    });

    this.button({ x: x + 32, y: y + h - 64, w: w - 64, h: 44 }, 'Закрыть', () => {
      this.showSupport = false;
      this.audio.play('click');
    }, { kind: 'ghost' });
  }

  // -- покупки -------------------------------------------------------
  drawPurchases(ctx) {
    ui.text(ctx, 'ПОКУПКИ', 58, 60, { size: 40, weight: 800 });
    ui.text(ctx, 'Покупки за голоса ВКонтакте', 60, 92, {
      size: 17, color: COLORS.textDim,
    });

    const ids = ['chest', 'no_ads'].filter((id) => Platform.hasProduct(id));

    if (!ids.length) {
      ui.panel(ctx, 260, 240, 600, 220, { fill: COLORS.panel, stroke: COLORS.border, radius: 24 });
      ui.text(ctx, 'Покупки пока недоступны', WIDTH / 2, 330, { size: 24, weight: 700, align: 'center' });
      ui.text(ctx, 'Магазин включится после настройки товаров в приложении', WIDTH / 2, 370, {
        size: 17, color: COLORS.textDim, align: 'center',
      });
    } else {
      const w = 380;
      const h = 320;
      const gap = 40;
      const x0 = (WIDTH - (ids.length * w + (ids.length - 1) * gap)) / 2;
      const y0 = 176;

      ids.forEach((id, i) => {
        const rect = { x: x0 + i * (w + gap), y: y0, w, h };
        const product = Platform.getProduct(id);
        const owned = id === 'no_ads' && this.save.data.noAds;
        ui.panel(ctx, rect.x, rect.y, rect.w, rect.h, {
          fill: COLORS.panel, stroke: owned ? COLORS.good : COLORS.border, radius: 22,
        });

        if (id === 'chest') this.drawChestIcon(ctx, rect.x + w / 2, rect.y + 96, 52);
        else this.drawNoAdsIcon(ctx, rect.x + w / 2, rect.y + 96, 52);

        const title = (product && product.title)
          || (id === 'chest' ? 'Сундук с собакой' : 'Отключить рекламу');
        ui.text(ctx, title, rect.x + w / 2, rect.y + 176, { size: 24, weight: 700, align: 'center' });

        const desc = (product && product.description)
          || (id === 'chest'
            ? 'Открывает случайную собаку, которой у вас ещё нет. Если все открыты — 500 очков.'
            : 'Убирает межстраничную рекламу между уровнями. Реклама за награду остаётся по желанию.');
        let yy = rect.y + 210;
        for (const line of wrapText(ctx, desc, w - 64, 15)) {
          ui.text(ctx, line, rect.x + w / 2, yy, { size: 15, color: COLORS.textDim, align: 'center' });
          yy += 21;
        }

        const price = Platform.formatPrice(product);
        const bar = { x: rect.x + 28, y: rect.y + h - 62, w: w - 56, h: 44 };
        if (owned) {
          ui.fillRound(ctx, bar.x, bar.y, bar.w, bar.h, 12, COLORS.panelLight);
          ui.text(ctx, 'Уже куплено', bar.x + bar.w / 2, bar.y + 30, {
            size: 18, weight: 700, align: 'center', color: COLORS.good,
          });
        } else {
          ui.fillRound(ctx, bar.x, bar.y, bar.w, bar.h, 12, this.purchaseBusy ? '#4a4460' : COLORS.accentDark);
          ui.text(ctx, `Купить · ${price}`, bar.x + bar.w / 2, bar.y + 30, {
            size: 18, weight: 700, align: 'center', color: '#2c2008',
          });
          this.clickArea(bar, () => this.buyProduct(id));
        }
      });
    }

    if (this.time < this.purchaseMessageUntil) {
      ui.text(ctx, this.purchaseMessage, WIDTH / 2, 690, {
        size: 20, weight: 700, color: COLORS.accent, align: 'center',
      });
    }

    this.button({ x: WIDTH / 2 - 160, y: 744, w: 320, h: 46 }, 'Назад', () => this.setState(SC.SHOP));
  }

  drawChestIcon(ctx, x, y, s) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, s * 1.3);
    g.addColorStop(0, 'rgba(255,196,92,0.22)');
    g.addColorStop(1, 'rgba(255,196,92,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - s * 1.3, y - s * 1.3, s * 2.6, s * 2.6);

    ctx.fillStyle = '#8a5a30';
    ctx.beginPath();
    ctx.roundRect(x - s * 0.8, y - s * 0.1, s * 1.6, s * 0.75, 8);
    ctx.fill();
    ctx.fillStyle = '#a86e3c';
    ctx.beginPath();
    ctx.roundRect(x - s * 0.8, y - s * 0.55, s * 1.6, s * 0.5, 10);
    ctx.fill();
    ctx.fillStyle = '#f0c060';
    ctx.fillRect(x - s * 0.8, y - s * 0.12, s * 1.6, s * 0.1);
    ctx.beginPath();
    ctx.roundRect(x - s * 0.12, y - s * 0.05, s * 0.24, s * 0.34, 3);
    ctx.fill();
    ctx.fillStyle = '#5c3a1e';
    ctx.beginPath();
    ctx.arc(x, y + s * 0.12, s * 0.05, 0, Math.PI * 2);
    ctx.fill();
  }

  drawNoAdsIcon(ctx, x, y, s) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, s * 1.3);
    g.addColorStop(0, 'rgba(110,205,145,0.20)');
    g.addColorStop(1, 'rgba(110,205,145,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - s * 1.3, y - s * 1.3, s * 2.6, s * 2.6);

    ctx.fillStyle = '#2a2638';
    ctx.beginPath();
    ctx.roundRect(x - s * 0.8, y - s * 0.55, s * 1.6, s * 1.1, 10);
    ctx.fill();
    ctx.strokeStyle = COLORS.textDim;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.strokeStyle = COLORS.bad;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.5, y - s * 0.35);
    ctx.lineTo(x + s * 0.5, y + s * 0.35);
    ctx.stroke();

    ui.text(ctx, 'AD', x, y + 6, { size: 16, weight: 700, color: COLORS.textDim, align: 'center' });
  }

  // -- рекорды -------------------------------------------------------
  drawLeaders(ctx) {
    ui.text(ctx, 'РЕКОРДЫ', 58, 60, { size: 40, weight: 800 });
    ui.text(ctx, 'Лучшие забеги игроков', 60, 92, { size: 17, color: COLORS.textDim });

    ui.panel(ctx, 200, 130, 720, 520, { fill: COLORS.panel, stroke: COLORS.border, radius: 24 });

    if (this.leadersLoading) {
      ui.text(ctx, 'Загрузка...', WIDTH / 2, 380, { size: 22, color: COLORS.textDim, align: 'center' });
    } else if (this.leadersError) {
      ui.text(ctx, 'Рекорды пока недоступны', WIDTH / 2, 370, { size: 22, color: COLORS.textDim, align: 'center' });
      ui.text(ctx, 'Лидерборд появится после настройки в Консоли', WIDTH / 2, 404, {
        size: 16, color: COLORS.textDim, align: 'center',
      });
    } else if (!this.leaders.length) {
      ui.text(ctx, 'Пока никто не играл — станьте первым', WIDTH / 2, 380, {
        size: 22, color: COLORS.textDim, align: 'center',
      });
    } else {
      let y = 180;
      for (const entry of this.leaders) {
        const isUser = this.userRank !== null && entry.rank === this.userRank;
        if (isUser) {
          ui.fillRound(ctx, 220, y - 24, 680, 36, 10, 'rgba(255,196,92,0.12)');
        }
        const color = isUser ? COLORS.accent : COLORS.text;
        ui.text(ctx, String(entry.rank), 260, y, { size: 20, weight: 700, color, align: 'right' });
        const name = entry.player?.publicName || 'Игрок';
        ui.text(ctx, name, 290, y, { size: 20, color });
        ui.text(ctx, String(entry.score), 880, y, { size: 20, weight: 700, color, align: 'right' });
        y += 42;
      }
    }

    ui.text(ctx, `Ваш лучший забег: ${this.save.data.bestRun || 0}`, WIDTH / 2, 610, {
      size: 18, color: COLORS.textDim, align: 'center',
    });
    if (this.userRank) {
      ui.text(ctx, `Ваше место: ${this.userRank}`, WIDTH / 2, 638, {
        size: 18, color: COLORS.accent, weight: 700, align: 'center',
      });
    }

    this.button({ x: WIDTH / 2 - 160, y: 690, w: 320, h: 52 }, 'Назад', () => this.setState(SC.MENU));
  }

  // -- оверлеи -------------------------------------------------------
  dim(ctx, alpha = 0.65) {
    ctx.fillStyle = `rgba(8,7,14,${alpha})`;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  drawPause(ctx) {
    this.dim(ctx, 0.6);
    ui.panel(ctx, WIDTH / 2 - 260, 250, 520, 330, { fill: COLORS.panel, stroke: COLORS.border, radius: 24 });
    ui.text(ctx, 'ПАУЗА', WIDTH / 2, 310, { size: 46, weight: 800, align: 'center' });
    this.button({ x: WIDTH / 2 - 220, y: 350, w: 440, h: 58 }, 'Продолжить', () => this.setState(SC.PLAY), { kind: 'primary' });
    this.button({ x: WIDTH / 2 - 220, y: 422, w: 440, h: 54 }, 'Заново', () => this.startRun());
    this.button({ x: WIDTH / 2 - 220, y: 488, w: 440, h: 54 }, 'В меню', () => this.setState(SC.MENU));
  }

  drawWin(ctx) {
    this.dim(ctx, 0.55);
    ui.panel(ctx, WIDTH / 2 - 300, 130, 600, 560, { fill: COLORS.panel, stroke: COLORS.good, radius: 26 });
    ui.text(ctx, 'УРОВЕНЬ ПРОЙДЕН!', WIDTH / 2, 196, { size: 38, weight: 800, color: COLORS.good, align: 'center' });
    ui.text(ctx, `${this.mode.name} · множитель ×${this.mode.scoreMult}`, WIDTH / 2, 228, {
      size: 17, color: this.mode.color, align: 'center',
    });

    const b = this.winBreakdown;
    const bones = this.bones.filter((x) => x.taken).length;
    const rows = [
      ['Собрано косточек', `${bones} / ${this.bones.length}`],
      ['Бонус за уровень', `+${b.level}`],
      ['Бонус за жизни', `+${b.lives}`],
    ];
    if (b.time) rows.push(['Бонус за время', `+${b.time}`]);

    let y = 272;
    for (const [label, value] of rows) {
      ui.text(ctx, label, WIDTH / 2 - 240, y, { size: 20, color: COLORS.textDim });
      ui.text(ctx, value, WIDTH / 2 + 240, y, { size: 20, weight: 700, align: 'right' });
      y += 34;
    }
    y += 8;
    ui.text(ctx, `С множителем: +${b.bonus}`, WIDTH / 2 - 240, y, { size: 20, color: COLORS.accent });
    ui.text(ctx, `×${this.mult()}`, WIDTH / 2 + 240, y, { size: 20, color: COLORS.accent, weight: 700, align: 'right' });

    ui.text(ctx, `Всего за уровень: +${this.levelScore}`, WIDTH / 2, y + 52, {
      size: 26, weight: 700, color: COLORS.accent, align: 'center',
    });
    ui.text(ctx, `Баланс: ${this.save.points}`, WIDTH / 2, y + 86, {
      size: 19, color: COLORS.textDim, align: 'center',
    });

    this.button({ x: WIDTH / 2 - 220, y: 558, w: 440, h: 56 }, 'Следующий уровень', () => this.requestNextLevel(), { kind: 'primary' });
    this.button({ x: WIDTH / 2 - 220, y: 624, w: 440, h: 48 }, 'В меню', () => this.setState(SC.MENU));
  }

  drawLose(ctx) {
    const canRevive = Platform.canShowRewarded();
    const panelH = canRevive ? 470 : 400;
    this.dim(ctx, 0.62);
    ui.panel(ctx, WIDTH / 2 - 300, 190, 600, panelH, { fill: COLORS.panel, stroke: COLORS.bad, radius: 26 });
    ui.text(ctx, 'СОБАКА УСТАЛА...', WIDTH / 2, 250, { size: 40, weight: 800, color: COLORS.bad, align: 'center' });
    ui.text(ctx, 'Жизни закончились, но очки остались с вами', WIDTH / 2, 300, {
      size: 20, color: COLORS.textDim, align: 'center',
    });
    ui.text(ctx, `Заработано за забег: +${this.levelScore}`, WIDTH / 2, 344, {
      size: 24, weight: 700, color: COLORS.accent, align: 'center',
    });
    ui.text(ctx, `Баланс: ${this.save.points}`, WIDTH / 2, 380, { size: 19, color: COLORS.textDim, align: 'center' });

    if (canRevive) {
      this.button({ x: WIDTH / 2 - 220, y: 424, w: 440, h: 58 }, 'Продолжить забег (реклама)',
        () => this.reviveWithAd(), { kind: 'primary' });
      this.button({ x: WIDTH / 2 - 220, y: 494, w: 440, h: 52 }, 'Попробовать снова', () => this.startRun());
      this.button({ x: WIDTH / 2 - 220, y: 556, w: 440, h: 48 }, 'В меню', () => this.setState(SC.MENU));
    } else {
      this.button({ x: WIDTH / 2 - 220, y: 440, w: 440, h: 60 }, 'Попробовать снова', () => this.startRun(), { kind: 'primary' });
      this.button({ x: WIDTH / 2 - 220, y: 512, w: 440, h: 52 }, 'В меню', () => this.setState(SC.MENU));
    }
  }
}

// =====================================================================
//  Вспомогательные функции
// =====================================================================
function dist2(x1, y1, x2, y2) {
  const dx = x1 - x2;
  const dy = y1 - y2;
  return dx * dx + dy * dy;
}

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function lerpAngle(a, b, t) {
  const diff = ((b - a + 540) % 360) - 180;
  return (a + diff * t + 360) % 360;
}

function wrapText(ctx, str, maxWidth, size) {
  ctx.save();
  ctx.font = `400 ${size}px ${FONT_STACK}`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  ctx.restore();
  return lines;
}
