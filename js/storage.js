// Сохранение прогресса: localStorage + VK Storage (если приложение открыто во ВКонтакте).

import { Platform } from './platform.js';

const KEY = 'maze_dog_save_v1';

const DEFAULTS = {
  points: 0,
  owned: ['rex'],
  selected: 'rex',
  bestLevel: 1,
  totalBones: 0,
  runs: 0,
  sound: true,
  difficulty: 'normal',
  mode: 'classic',
  noAds: false,
  bestRun: 0,
  tutorialDone: false,
  updatedAt: 0,
};

export class Save {
  constructor() {
    this.data = { ...DEFAULTS, owned: [...DEFAULTS.owned] };
    this.load();
  }

  load() {
    let raw = null;
    try {
      raw = window.localStorage.getItem(KEY);
    } catch (e) {
      raw = null;
    }
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        for (const key of Object.keys(DEFAULTS)) {
          if (key in parsed) this.data[key] = parsed[key];
        }
      }
    } catch (e) {
      // битый JSON — начинаем заново
    }
    if (!Array.isArray(this.data.owned) || !this.data.owned.length) this.data.owned = ['rex'];
    if (!this.data.owned.includes('rex')) this.data.owned.unshift('rex');
    if (!this.data.owned.includes(this.data.selected)) this.data.selected = this.data.owned[0];
    if (!['easy', 'normal', 'hard'].includes(this.data.difficulty)) this.data.difficulty = 'normal';
    if (!['classic', 'sprint', 'hardcore', 'night'].includes(this.data.mode)) this.data.mode = 'classic';
    this.data.points = Math.max(0, Math.floor(Number(this.data.points) || 0));
  }

  save() {
    this.data.updatedAt = Date.now();
    try {
      window.localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch (e) {
      // приватный режим — просто не сохраняем локально
    }
    Platform.saveCloud(this.data);
  }

  /** Подтянуть облачное сохранение, если оно новее локального. */
  async syncFromCloud() {
    const cloud = await Platform.loadCloud();
    if (!cloud || typeof cloud !== 'object') return false;
    const cloudTime = Number(cloud.updatedAt) || 0;
    const localTime = Number(this.data.updatedAt) || 0;
    // если локально ещё ничего не сохраняли (0) — берём облако даже без метки времени
    if (cloudTime <= localTime && localTime > 0) return false;

    for (const key of Object.keys(DEFAULTS)) {
      if (key in cloud) this.data[key] = cloud[key];
    }
    if (!Array.isArray(this.data.owned) || !this.data.owned.length) this.data.owned = ['rex'];
    if (!this.data.owned.includes('rex')) this.data.owned.unshift('rex');
    if (!this.data.owned.includes(this.data.selected)) this.data.selected = this.data.owned[0];
    this.data.points = Math.max(0, Math.floor(Number(this.data.points) || 0));
    try {
      window.localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch (e) { /* ignore */ }
    return true;
  }

  get points() { return this.data.points; }
  set points(v) { this.data.points = Math.max(0, Math.floor(v)); }

  get sound() { return !!this.data.sound; }
  set sound(v) { this.data.sound = !!v; }

  get difficulty() { return this.data.difficulty; }
  set difficulty(v) { if (['easy', 'normal', 'hard'].includes(v)) this.data.difficulty = v; }

  get mode() { return this.data.mode; }
  set mode(v) { if (['classic', 'sprint', 'hardcore', 'night'].includes(v)) this.data.mode = v; }

  get selected() { return this.data.selected; }
  set selected(id) {
    if (this.data.owned.includes(id)) this.data.selected = id;
  }

  get owned() { return this.data.owned; }

  addPoints(n) { this.points = this.points + n; }

  owns(id) { return this.data.owned.includes(id); }

  buy(id, price) {
    if (this.owns(id) || this.points < price) return false;
    this.points = this.points - price;
    this.data.owned.push(id);
    this.data.selected = id;
    this.save();
    return true;
  }

  reset() {
    this.data = { ...DEFAULTS, owned: [...DEFAULTS.owned] };
    this.save();
  }
}
