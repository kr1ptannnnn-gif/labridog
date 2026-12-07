// Платформа VK Mini Apps: VK Bridge, реклама, сохранения, покупки за голоса.
// Вне ВКонтакте (локально) всё мягко отключается — игра работает на localStorage.

// Покупки за голоса выключены: для них нужен кабинет выплат и сервер
// платёжных уведомлений. Включите true, когда появится сервер.
const IAP_ENABLED = false;

const INTERSTITIAL_COOLDOWN = 60; // секунд между межстраничными роликами
const CLOUD_FLUSH_DELAY = 1200; // склейка частых сохранений

const bridge = window.vkBridge || null;

/** VK Bridge в обычном браузере не отвечает — не даём игре зависнуть. */
function withTimeout(promise, ms, fallback = null) {
  return Promise.race([
    Promise.resolve(promise).catch(() => fallback),
    new Promise((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

// Виртуальные ценности. Названия item должны совпадать с товарами в настройках приложения.
const CATALOG = [
  {
    id: 'chest',
    title: 'Сундук с собакой',
    description: 'Открывает случайную собаку, которой у вас ещё нет. Если все открыты — 500 очков.',
    votes: 15,
  },
  {
    id: 'no_ads',
    title: 'Отключить рекламу',
    description: 'Убирает рекламу между уровнями. Реклама за награду остаётся по желанию.',
    votes: 25,
  },
];

export const Platform = {
  isVK: false,
  lang: 'ru',
  player: null,
  catalog: [],
  lb: null,
  onPause: null,
  onResume: null,
  rewardAvailable: null,
  _lastInterstitial: 0,
  _startedAt: 0,
  _cloudTimer: null,
  _cloudQueue: null,
  _saveFailed: false,

  // ------------------------------------------------------------------
  //  Инициализация
  // ------------------------------------------------------------------
  async init() {
    this._startedAt = Date.now();
    this.lang = (navigator.language || 'ru').slice(0, 2);

    if (!bridge) return false;

    try {
      // обязательное событие: не позже 30 секунд после запуска
      const res = await withTimeout(bridge.send('VKWebAppInit', {}), 2500, null);
      if (res === null) return false; // открыли в обычном браузере
      this.isVK = true;
    } catch (e) {
      return false;
    }

    try {
      const params = await withTimeout(bridge.send('VKWebAppGetLaunchParams'), 1500, null);
      const lang = params?.vk_language || params?.language;
      if (lang) this.lang = String(lang).slice(0, 2);
    } catch (e) {
      // на части платформ метод недоступен — остаётся язык браузера
    }

    try {
      bridge.subscribe((event) => {
        const type = event?.detail?.type;
        if (type === 'VKWebAppViewHide') this.onPause?.();
        else if (type === 'VKWebAppViewRestore') this.onResume?.();
      });
    } catch (e) { /* ignore */ }

    this.catalog = IAP_ENABLED ? CATALOG.map((item) => ({ ...item })) : [];
    this.prepareRewarded();

    return true;
  },

  /** VK не требует отдельного «ready», но метод оставлен ради общего интерфейса. */
  ready() {},

  gameplayStart() {},
  gameplayStop() {},

  isMobile() {
    return window.matchMedia('(pointer: coarse)').matches;
  },

  /** Открыть ссылку: во ВКонтакте — через мост, mailto — напрямую, иначе новой вкладкой. */
  async openUrl(url) {
    const isMail = url.startsWith('mailto:');
    if (this.isVK && !isMail) {
      try {
        await withTimeout(bridge.send('VKWebAppOpenURL', { url }), 3000, null);
        return true;
      } catch (e) { /* переходим к запасному варианту */ }
    }
    if (isMail) {
      window.location.href = url;
      return true;
    }
    window.open(url, '_blank', 'noopener');
    return true;
  },

  // ------------------------------------------------------------------
  //  Реклама
  // ------------------------------------------------------------------
  async prepareRewarded() {
    if (!this.isVK) {
      this.rewardAvailable = false;
      return false;
    }
    try {
      const res = await withTimeout(
        bridge.send('VKWebAppCheckNativeAds', { ad_format: 'reward' }), 2000, null,
      );
      this.rewardAvailable = !!res?.result;
    } catch (e) {
      this.rewardAvailable = false;
    }
    return this.rewardAvailable;
  },

  canShowInterstitial() {
    if (!this.isVK) return false;
    if ((Date.now() - this._startedAt) / 1000 < 30) return false;
    return (Date.now() - this._lastInterstitial) / 1000 > INTERSTITIAL_COOLDOWN;
  },

  async showInterstitial() {
    if (!this.canShowInterstitial()) return false;
    this._lastInterstitial = Date.now();
    try {
      const res = await withTimeout(bridge.send('VKWebAppShowNativeAds', {
        ad_format: 'interstitial',
        use_waterfall: true,
      }), 60000, null);
      return !!res?.result;
    } catch (e) {
      return false;
    }
  },

  canShowRewarded() {
    return this.isVK && this.rewardAvailable !== false;
  },

  async showRewarded() {
    if (!this.isVK) return false;
    try {
      const res = await withTimeout(bridge.send('VKWebAppShowNativeAds', {
        ad_format: 'reward',
        use_waterfall: true,
      }), 60000, null);
      const ok = !!res?.result;
      // после показа материалы расходуются — готовим следующую порцию
      this.prepareRewarded();
      return ok;
    } catch (e) {
      return false;
    }
  },

  // ------------------------------------------------------------------
  //  Сохранения в VK Storage
  // ------------------------------------------------------------------
  async loadCloud() {
    if (!this.isVK) return null;
    try {
      const res = await withTimeout(bridge.send('VKWebAppStorageGet', { keys: ['save'] }), 2500, null);
      const item = (res?.keys || []).find((k) => k.key === 'save');
      if (!item || !item.value) return null;
      return JSON.parse(item.value);
    } catch (e) {
      return null;
    }
  },

  saveCloud(data) {
    if (!this.isVK) return;
    this._cloudQueue = data;
    if (this._cloudTimer) return;
    this._cloudTimer = setTimeout(() => {
      this._cloudTimer = null;
      const payload = this._cloudQueue;
      this._cloudQueue = null;
      if (!payload) return;
      bridge.send('VKWebAppStorageSet', {
        key: 'save',
        value: JSON.stringify(payload),
      }).catch(() => { this._saveFailed = true; });
    }, CLOUD_FLUSH_DELAY);
  },

  // ------------------------------------------------------------------
  //  Покупки за голоса
  // ------------------------------------------------------------------
  async initPayments() {
    this.catalog = IAP_ENABLED ? CATALOG.map((item) => ({ ...item })) : [];
    return this.catalog.length > 0;
  },

  hasProduct(id) {
    return this.catalog.some((p) => p.id === id);
  },

  getProduct(id) {
    return this.catalog.find((p) => p.id === id) || null;
  },

  formatPrice(product) {
    if (!product) return '';
    const votes = product.votes ?? 0;
    return votes === 1 ? '1 голос' : `${votes} голосов`;
  },

  async purchase(id) {
    if (!this.isVK) return null;
    try {
      const res = await withTimeout(
        bridge.send('VKWebAppShowOrderBox', { type: 'item', item: id }), 180000, null,
      );
      if (!res?.success) return null;
      return { purchaseToken: `vk-${id}`, productId: id, orderId: res.order_id };
    } catch (e) {
      return null;
    }
  },

  // ------------------------------------------------------------------
  //  Лидерборды
  // ------------------------------------------------------------------
  /** В VK топ игроков читается только через сервер — клиентская игра его не показывает. */
  initLeaderboards() {
    this.lb = null;
    return false;
  },

  async submitScore() {
    return false;
  },

  async getTop() {
    return { ok: false, entries: [], userRank: null };
  },
};
