// Простая локализация: русский и английский.
// Перевод применяется в ui.text(), поэтому игровые экраны не нужно переписывать.

let current = 'ru';

export function setLang(lang) {
  current = lang === 'en' ? 'en' : 'ru';
  document.documentElement.lang = current;
}

export function getLang() {
  return current;
}

const DICT = {
  'СОБАКА': 'DOG',
  'В ЛАБИРИНТЕ': 'IN THE MAZE',
  '8 собак · 4 режима · магазин': '8 dogs · 4 modes · shop',
  'Играть': 'Play',
  'Магазин собак': 'Dog shop',
  'Настройки': 'Settings',
  'Ваш напарник': 'Your partner',
  'ВЫБЕРИ РЕЖИМ': 'CHOOSE MODE',
  'Правила и множитель очков у каждого режима свои': 'Each mode has its own rules and score multiplier',
  'ВЫБРАН': 'SELECTED',
  'МАГАЗИН СОБАК': 'DOG SHOP',
  'ВЫБРАНО': 'SELECTED',
  'КУПЛЕНО': 'OWNED',
  'МОЖНО КУПИТЬ': 'AFFORDABLE',
  'НЕ ХВАТАЕТ': 'NOT ENOUGH',
  'Играю с ним': 'Playing',
  'Выбрать': 'Select',
  'Назад': 'Back',
  'НАСТРОЙКИ': 'SETTINGS',
  'Звук': 'Sound',
  'ВКЛ': 'ON',
  'ВЫКЛ': 'OFF',
  'Сложность': 'Difficulty',
  'Легко': 'Easy',
  'Норма': 'Normal',
  'Сложно': 'Hard',
  'Сбросить прогресс': 'Reset progress',
  'Точно? Нажмите ещё раз': 'Sure? Tap again',
  'ПАУЗА': 'PAUSED',
  'Продолжить': 'Resume',
  'Заново': 'Restart',
  'В меню': 'Menu',
  'УРОВЕНЬ ПРОЙДЕН!': 'LEVEL COMPLETE!',
  'Собрано косточек': 'Bones collected',
  'Бонус за уровень': 'Level bonus',
  'Бонус за жизни': 'Lives bonus',
  'Бонус за время': 'Time bonus',
  'Следующий уровень': 'Next level',
  'СОБАКА УСТАЛА...': 'THE DOG IS TIRED...',
  'Жизни закончились, но очки остались с вами': 'No lives left, but the points stay with you',
  'Попробовать снова': 'Try again',
  'Продолжить забег (реклама)': 'Continue run (ad)',
  '-1 жизнь': '-1 life',
  'попадание!': 'hit!',
  '-10 сек': '-10s',
  'Время вышло!': "Time's up!",
  'Стрелки / WASD — движение    ·    Esc — пауза': 'Arrows / WASD — move    ·    Esc — pause',
  'Стрелки / WASD — движение    ·    пистолетики стреляют по коридору    ·    Esc — пауза':
    'Arrows / WASD — move    ·    toy guns shoot down corridors    ·    Esc — pause',
  'Стрелки / WASD — движение    ·    шипы и пули крадут время    ·    Esc — пауза':
    'Arrows / WASD — move    ·    spikes and bullets steal time    ·    Esc — pause',
  'Ведите пальцем — движение': 'Drag to move',

  // покупки и рекорды
  'Рекорды': 'Leaders',
  'Покупки': 'Store',
  'Поддержка': 'Support',
  'Напишите нам, если что-то пошло не так:': 'Write to us if something goes wrong:',
  'Открыть почту': 'Open mail',
  'Закрыть': 'Close',
  'Собери косточку — за неё дают очки': 'Collect a bone — it gives points',
  'Шипы прячутся. Иди, когда они внизу': 'Spikes hide. Move while they are down',
  'Дойди до зелёного флажка': 'Reach the green flag',
  'ПОКУПКИ': 'STORE',
  'Покупки за голоса ВКонтакте': 'Purchases for VK votes',
  'Покупки пока недоступны': 'Purchases are not available yet',
  'Магазин включится после настройки товаров в приложении': 'The store turns on after products are set up in the app settings',
  'Сундук с собакой': 'Dog chest',
  'Открывает случайную собаку, которой у вас ещё нет. Если все открыты — 500 очков.':
    'Unlocks a random dog you do not own yet. If all are unlocked — 500 points.',
  'Отключить рекламу': 'Remove ads',
  'Убирает межстраничную рекламу между уровнями. Реклама за награду остаётся по желанию.':
    'Removes interstitial ads between levels. Optional rewarded ads stay.',
  'Уже куплено': 'Already owned',
  'Покупка не завершена': 'Purchase not completed',
  'Реклама отключена': 'Ads disabled',
  'Все собаки открыты: +500 очков': 'All dogs unlocked: +500 points',
  'РЕКОРДЫ': 'LEADERS',
  'Лучшие забеги игроков': 'Best runs of all players',
  'Загрузка...': 'Loading...',
  'Рекорды пока недоступны': 'Leaderboards are not available yet',
  'Лидерборд появится после настройки в Консоли': 'The leaderboard appears after Console setup',
  'Пока никто не играл — станьте первым': 'Nobody has played yet — be the first',
  'Игрок': 'Player',
  'Ваше место: ': 'Your rank: ',

  // собаки
  'Рекс': 'Rex',
  'Дворянин-первопроходец': 'A pioneer mongrel',
  'Без бонусов': 'No bonuses',
  'Бублик': 'Bublik',
  'Короткие лапы, длинное сердце': 'Short legs, long heart',
  'Косточки +50%': 'Bones +50%',
  'Снежок': 'Snowy',
  'Быстрый, как зимний ветер': 'Fast as the winter wind',
  'Скорость +15%': 'Speed +15%',
  'Барон': 'Baron',
  'Служебная овчарка, спокойный': 'Calm service shepherd',
  '+1 жизнь': '+1 life',
  'Пончик': 'Donut',
  'Мопс, который любит цифры': 'A pug who loves numbers',
  'Очки +15%': 'Points +15%',
  'Пятно': 'Spot',
  'Далматин, весь в крапинку': 'Dalmatian, covered in spots',
  'Скорость и очки +10%': 'Speed and points +10%',
  'Вихрь': 'Whirl',
  'Борзая: сначала бежит, потом думает': 'Greyhound: runs first, thinks later',
  'Скорость +30%': 'Speed +30%',
  'Танк': 'Tank',
  'Бульдог: медленный, но живучий': 'Bulldog: slow but tough',
  '+2 жизни · скорость −10%': '+2 lives · speed −10%',

  // режимы
  'Классика': 'Classic',
  'Спокойный лабиринт': 'Calm maze',
  '3 жизни': '3 lives',
  'шипы по таймеру': 'timed spikes',
  'очки ×1': 'score ×1',
  'Три жизни, шипы по таймеру. Спокойный способ познакомиться с игрой.':
    'Three lives, timed spikes. A calm way to learn the game.',
  'Спринт': 'Sprint',
  'Успей до флажка': 'Beat the clock',
  '45 сек на уровень': '45s per level',
  'шип −10 сек': 'spike −10s',
  'очки ×1.5': 'score ×1.5',
  'На каждый уровень даётся время. Шипы и пули отнимают секунды, а не жизнь.':
    'Every level has a time limit. Spikes and bullets take seconds, not lives.',
  'Хардкор': 'Hardcore',
  'Одна жизнь': 'One life',
  '1 жизнь': '1 life',
  '+3 ловушки': '+3 traps',
  'очки ×2': 'score ×2',
  'Один шип — и забег окончен. Ловушек больше, зато и очков вдвое.':
    'One spike ends the run. More traps, double points.',
  'Ночная охота': 'Night hunt',
  'Только фонарик': 'Flashlight only',
  'видно ~4 клетки': '~4 tiles of light',
  '2 жизни': '2 lives',
  'очки ×1.7': 'score ×1.7',
  'Видно лишь то, что рядом. Флажок слабо светится в темноте — идите на него.':
    'You only see what is close. The flag glows faintly in the dark — head for it.',
};

const RULES = [
  [/^Уровень (\d+)$/, (m) => `Level ${m[1]}`],
  [/^за уровень \+(\d+)$/, (m) => `level +${m[1]}`],
  [/^Лучший уровень: (\d+)$/, (m) => `Best level: ${m[1]}`],
  [/^Режим: (.+)$/, (m) => `Mode: ${translate(m[1])}`],
  [/^Собрано косточек: (\d+)$/, (m) => `Bones collected: ${m[1]}`],
  [/^Открыто (\d+) из (\d+) — заходите за новыми напарниками$/,
    (m) => `Unlocked ${m[1]} of ${m[2]} — come back for new partners`],
  [/^Лучший уровень: (\d+)\s+·\s+Косточек: (\d+)\s+·\s+Запусков: (\d+)$/,
    (m) => `Best level: ${m[1]} · Bones: ${m[2]} · Runs: ${m[3]}`],
  [/^(.+)\s·\sмножитель ×([\d.]+)$/, (m) => `${translate(m[1])} · multiplier ×${m[2]}`],
  [/^С множителем: \+(\d+)$/, (m) => `With multiplier: +${m[1]}`],
  [/^Всего за уровень: \+(\d+)$/, (m) => `Level total: +${m[1]}`],
  [/^Баланс: (\d+)$/, (m) => `Balance: ${m[1]}`],
  [/^Заработано за забег: \+(\d+)$/, (m) => `Earned this run: +${m[1]}`],
  [/^Купить · (.+)$/, (m) => `Buy · ${translate(m[1])}`],
  [/^(\d+) голосов$/, (m) => `${m[1]} votes`],
  [/^(\d+) голос$/, (m) => `${m[1]} vote`],
  [/^Ваш лучший забег: (\d+)$/, (m) => `Your best run: ${m[1]}`],
  [/^Ваше место: (\d+)$/, (m) => `Your rank: ${m[1]}`],
  [/^Открыт (.+)!$/, (m) => `Unlocked ${translate(m[1])}!`],
];

function translate(str) {
  if (!str) return str;
  if (!/[\u0400-\u04FF]/.test(str)) return str;

  if (DICT[str]) return DICT[str];

  for (const [re, fn] of RULES) {
    const m = str.match(re);
    if (m) return fn(m);
  }

  if (str.includes('  ·  ')) return str.split('  ·  ').map(translate).join('  ·  ');
  if (str.includes(' · ')) return str.split(' · ').map(translate).join(' · ');

  return str;
}

export function tr(str) {
  return current === 'en' ? translate(str) : str;
}
