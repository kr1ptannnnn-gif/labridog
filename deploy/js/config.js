// Константы и палитра веб-версии «Собака в лабиринте».

export const WIDTH = 1120;
export const HEIGHT = 800;

export const TILE = 42;
export const COLS = 15;
export const ROWS = 13;
export const MAZE_W = COLS * TILE;
export const MAZE_H = ROWS * TILE;
export const MAZE_X = (WIDTH - MAZE_W) / 2;
export const MAZE_Y = 172;

export const START_LIVES = 3;
export const BONE_SCORE = 15;
export const BONES_PER_LEVEL = 5;
export const LEVEL_BONUS = 40;
export const LIFE_BONUS = 25;
export const INVULNERABLE_TIME = 1.4;
export const PLAYER_SPEED = 196;
export const PLAYER_HALF = 11;

export const FONT_STACK = 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

// Контакт для модерации (пункт «канал связи с поддержкой»).
export const SUPPORT_EMAIL = 'kr1ptannnnn@gmail.com';
export const SUPPORT_URL = `mailto:${SUPPORT_EMAIL}`;

// Покупки за голоса выключены, пока не подключён кабинет выплат и сервер
// для платёжных уведомлений (URL уведомлений в «Платежи → Подключение»).
// Когда сервер появится — поставьте true и залейте файлы заново.
export const IAP_ENABLED = false;

export const COLORS = {
  bgTop: '#1a1826',
  bgBottom: '#12111b',
  panel: '#262232',
  panelLight: '#343048',
  border: '#48406a',
  floor: '#443e5a',
  floor2: '#494363',
  wall: '#221e2e',
  wallTop: '#363046',
  wallShadow: '#14121c',
  text: '#eeeef5',
  textDim: '#9892b2',
  accent: '#ffc45c',
  accentDark: '#d69428',
  good: '#6ecd91',
  bad: '#eb6060',
  blue: '#6eaaea',
};
