// Восемь собак и отрисовка спрайта на canvas (без картинок).

export const DOGS = [
  {
    id: 'rex', name: 'Рекс', desc: 'Дворянин-первопроходец', perk: 'Без бонусов', price: 0,
    body: '#b07c56', belly: '#d6ac82', ear: '#906244', patch: '#8c6042', collar: '#5ca8dc',
    boneMult: 1, speedMult: 1, livesBonus: 0, scoreMult: 1,
  },
  {
    id: 'corgi', name: 'Бублик', desc: 'Короткие лапы, длинное сердце', perk: 'Косточки +50%', price: 180,
    body: '#eea656', belly: '#fad098', ear: '#ce843c', patch: '#faecd6', collar: '#e86868',
    boneMult: 1.5, speedMult: 1, livesBonus: 0, scoreMult: 1,
  },
  {
    id: 'husky', name: 'Снежок', desc: 'Быстрый, как зимний ветер', perk: 'Скорость +15%', price: 450,
    body: '#e2e5ee', belly: '#f8f9fc', ear: '#babecd', patch: '#969cb0', collar: '#56ccb0',
    boneMult: 1, speedMult: 1.15, livesBonus: 0, scoreMult: 1,
  },
  {
    id: 'baron', name: 'Барон', desc: 'Служебная овчарка, спокойный', perk: '+1 жизнь', price: 800,
    body: '#685e54', belly: '#9a8e7c', ear: '#463e38', patch: '#3a3430', collar: '#d6a848',
    boneMult: 1, speedMult: 1, livesBonus: 1, scoreMult: 1,
  },
  {
    id: 'donut', name: 'Пончик', desc: 'Мопс, который любит цифры', perk: 'Очки +15%', price: 1200,
    body: '#e0bc8e', belly: '#f6debc', ear: '#b28c64', patch: '#cea678', collar: '#c46e96',
    boneMult: 1, speedMult: 1, livesBonus: 0, scoreMult: 1.15,
  },
  {
    id: 'spot', name: 'Пятно', desc: 'Далматин, весь в крапинку', perk: 'Скорость и очки +10%', price: 1700,
    body: '#f4f4f8', belly: '#fcfcfe', ear: '#3a383e', patch: '#2c2c32', collar: '#e85c5c',
    boneMult: 1, speedMult: 1.1, livesBonus: 0, scoreMult: 1.1,
  },
  {
    id: 'whirl', name: 'Вихрь', desc: 'Борзая: сначала бежит, потом думает', perk: 'Скорость +30%', price: 2400,
    body: '#d4c2a6', belly: '#eee2ce', ear: '#a8947a', patch: '#baa68a', collar: '#78be78',
    boneMult: 1, speedMult: 1.3, livesBonus: 0, scoreMult: 1,
  },
  {
    id: 'tank', name: 'Танк', desc: 'Бульдог: медленный, но живучий', perk: '+2 жизни · скорость −10%', price: 3200,
    body: '#aa9886', belly: '#d0c0ae', ear: '#7a6a5e', patch: '#60544c', collar: '#5a6e96',
    boneMult: 1, speedMult: 0.9, livesBonus: 2, scoreMult: 1,
  },
];

export function getDog(id) {
  return DOGS.find((d) => d.id === id) || DOGS[0];
}

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function poly(ctx, points, color) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function shade(color, delta) {
  // затемнить/осветлить hex-цвет
  const n = parseInt(color.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + delta));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + delta));
  const b = Math.max(0, Math.min(255, (n & 255) + delta));
  return `rgb(${r},${g},${b})`;
}

/**
 * Нарисовать собаку.
 * @param angle 0 — вправо, 90 — вверх, 180 — влево, 270 — вниз
 * @param phase фаза шага
 */
export function drawDog(ctx, dog, x, y, angle, phase, scale = 1) {
  const s = 78 * scale;
  const swing = Math.sin(phase);
  const bob = Math.sin(phase * 2) * 0.018 * s;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-angle * Math.PI) / 180);

  // хвост
  const wag = Math.sin(phase * 2) * 0.55;
  const tailBase = [-0.30 * s, -0.04 * s + bob];
  const tailLen = 0.20 * s;
  const tailTip = [
    tailBase[0] - tailLen * Math.cos(wag + 0.5),
    tailBase[1] - tailLen * Math.sin(wag + 0.5) - 0.06 * s,
  ];
  ctx.strokeStyle = dog.body;
  ctx.lineWidth = 0.075 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tailBase[0], tailBase[1]);
  ctx.lineTo(tailTip[0], tailTip[1]);
  ctx.stroke();
  ellipse(ctx, tailTip[0], tailTip[1], 0.042 * s, 0.042 * s, dog.body);

  // лапы
  const legW = 0.11 * s;
  const legH = 0.17 * s;
  const legs = [
    [-0.24 * s, swing * 0.055 * s],
    [-0.10 * s, -swing * 0.055 * s],
    [0.08 * s, -swing * 0.055 * s],
    [0.22 * s, swing * 0.055 * s],
  ];
  for (const [lx, dy] of legs) {
    ellipse(ctx, lx, 0.20 * s + dy + bob * 0.3, legW / 2, legH / 2, dog.ear);
  }

  // тело и брюшко
  ellipse(ctx, -0.02 * s, bob, 0.31 * s, 0.20 * s, dog.body);
  ellipse(ctx, 0, 0.10 * s + bob, 0.26 * s, 0.10 * s, dog.belly);

  // пятно
  if (dog.id === 'rex' || dog.id === 'husky') {
    ellipse(ctx, -0.13 * s, -0.05 * s + bob, 0.10 * s, 0.08 * s, dog.patch);
  }

  // голова
  const hr = 0.19 * s;
  const hx = 0.27 * s;
  const hy = -0.10 * s + bob;

  // дальнее ухо
  poly(ctx, [
    [hx - hr * 1.05, hy - hr * 0.30],
    [hx - hr * 0.60, hy - hr * 1.25],
    [hx - hr * 0.10, hy - hr * 0.25],
  ], shade(dog.ear, -26));

  // ближнее ухо
  poly(ctx, [
    [hx - hr * 0.72, hy - hr * 0.45],
    [hx - hr * 0.18, hy - hr * 1.50],
    [hx + hr * 0.50, hy - hr * 0.50],
  ], dog.ear);

  ellipse(ctx, hx, hy, hr, hr, dog.body);

  // морда
  const mw = hr * 1.35;
  const mh = hr * 0.80;
  ellipse(ctx, hx + hr * 0.62, hy + hr * 0.34, mw / 2, mh / 2, dog.belly);

  // нос
  ellipse(ctx, hx + hr * 0.62 + mw / 2 - 2, hy + hr * 0.34, 0.031 * s, 0.031 * s, '#3a2e2c');

  // глаз
  const ex = hx + hr * 0.26;
  const ey = hy - hr * 0.22;
  ellipse(ctx, ex, ey, 0.042 * s, 0.042 * s, '#2c2428');
  ellipse(ctx, ex + 1, ey - 1, 0.016 * s, 0.016 * s, '#ffffff');

  // медальон
  ellipse(ctx, 0.19 * s, 0.15 * s, 0.045 * s, 0.045 * s, dog.collar);
  ellipse(ctx, 0.19 * s - 1, 0.15 * s - 1, 0.016 * s, 0.016 * s, '#faf6eb');

  ctx.restore();
}

export function drawShadow(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.globalAlpha = 0.28;
  ellipse(ctx, x, y + 16 * scale, 23 * scale, 9 * scale, '#000000');
  ctx.restore();
}
