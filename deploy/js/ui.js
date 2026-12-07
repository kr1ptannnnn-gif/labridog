// Отрисовка интерфейса: панели, текст, кнопки, сердечки, иконки.

import { COLORS, FONT_STACK } from './config.js';
import { tr } from './i18n.js';

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function fillRound(ctx, x, y, w, h, r, color) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
}

export function panel(ctx, x, y, w, h, {
  fill = COLORS.panel, stroke = COLORS.border, radius = 20, shadow = true, lineWidth = 2,
} = {}) {
  if (shadow) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    fillRound(ctx, x - 4, y - 2, w + 8, h + 12, radius + 4, '#05040a');
    ctx.restore();
  }
  fillRound(ctx, x, y, w, h, radius, fill);
  if (stroke) {
    roundRect(ctx, x + 1, y + 1, w - 2, h - 2, radius);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export function text(ctx, str, x, y, {
  size = 20, color = COLORS.text, weight = 400, align = 'left', baseline = 'alphabetic', alpha = 1,
} = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(tr(String(str)), x, y);
  ctx.restore();
}

export function button(ctx, rect, label, {
  kind = 'ghost', hover = false, enabled = true, size = 22, pressed = false,
} = {}) {
  const { x, y, w, h } = rect;
  let fill = COLORS.panelLight;
  let stroke = COLORS.border;
  let color = COLORS.text;

  if (!enabled) {
    fill = '#282436';
    stroke = '#3c3650';
    color = '#6e6884';
  } else if (kind === 'primary') {
    fill = hover ? '#ffd27a' : COLORS.accentDark;
    stroke = '#ffe0a0';
    color = '#2c2008';
  } else if (kind === 'danger') {
    fill = hover ? '#8e3c46' : '#80363e';
    stroke = '#c86e74';
    color = '#fff0f0';
  } else if (hover) {
    fill = '#3f3a56';
    stroke = '#5f5790';
  }

  const dy = pressed ? 1 : 0;
  panel(ctx, x, y + dy, w, h, { fill, stroke, radius: 14, shadow: false });
  text(ctx, label, x + w / 2, y + h / 2 + dy + size * 0.35, {
    size, color, weight: 700, align: 'center',
  });
}

export function heart(ctx, x, y, size, filled, color = COLORS.bad) {
  const r = size * 0.3;
  ctx.save();
  ctx.fillStyle = filled ? color : '#463e54';
  ctx.beginPath();
  ctx.moveTo(x, y + r * 1.7);
  ctx.bezierCurveTo(x - r * 2.1, y - r * 0.2, x - r * 0.9, y - r * 1.5, x, y - r * 0.5);
  ctx.bezierCurveTo(x + r * 0.9, y - r * 1.5, x + r * 2.1, y - r * 0.2, x, y + r * 1.7);
  ctx.fill();
  if (filled) {
    ctx.fillStyle = 'rgba(255,190,190,0.85)';
    ctx.beginPath();
    ctx.arc(x - r * 0.85, y - r * 0.5, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function hearts(ctx, x, y, lives, total, size = 22) {
  for (let i = 0; i < total; i += 1) {
    heart(ctx, x + i * (size + 12), y, size, i < lives);
  }
}

export function coin(ctx, x, y, size = 16) {
  ctx.beginPath();
  ctx.arc(x, y, size, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.accentDark;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, size * 0.78, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.accent;
  ctx.fill();
  // звёздочка
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? size * 0.45 : size * 0.19;
    const px = x + Math.cos(ang) * r;
    const py = y + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#96641a';
  ctx.fill();
}

export function bone(ctx, x, y, size = 15, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.fillStyle = '#f0ead8';
  const w = size * 1.15;
  const h = size * 0.42;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, h / 2);
  ctx.fill();
  const r = h * 0.62;
  for (const dx of [-w / 2, w / 2]) {
    ctx.beginPath();
    ctx.arc(dx, -h * 0.32, r, 0, Math.PI * 2);
    ctx.arc(dx, h * 0.32, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function modeIcon(ctx, kind, x, y, r, color) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#1c1929';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();

  if (kind === 'heart') {
    heart(ctx, x, y + r * 0.1, r * 0.85, true, color);
  } else if (kind === 'clock') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - r * 0.32);
    ctx.moveTo(x, y);
    ctx.lineTo(x + r * 0.24, y + r * 0.14);
    ctx.stroke();
  } else if (kind === 'bolt') {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + r * 0.12, y - r * 0.55);
    ctx.lineTo(x - r * 0.3, y + r * 0.08);
    ctx.lineTo(x - r * 0.02, y + r * 0.08);
    ctx.lineTo(x - r * 0.12, y + r * 0.55);
    ctx.lineTo(x + r * 0.32, y - r * 0.12);
    ctx.lineTo(x + r * 0.04, y - r * 0.12);
    ctx.closePath();
    ctx.fill();
  } else {
    // луна
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x - r * 0.08, y, r * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c1929';
    ctx.beginPath();
    ctx.arc(x + r * 0.18, y - r * 0.16, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function inRect(rect, px, py) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}
