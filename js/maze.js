// Генерация лабиринта, ловушки, косточки, пистолетики и отрисовка уровня.

import {
  BONES_PER_LEVEL, COLORS, COLS, MAZE_X, MAZE_Y, ROWS, TILE,
} from './config.js';

export function makeRng(seed = Date.now()) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Maze {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.cols = COLS;
    this.rows = ROWS;
    this.grid = this._generate();
    this.start = [1, 1];
    this.exit = [this.cols - 2, this.rows - 2];
    this.floor = [];
    this.walls = [];
    for (let y = 0; y < this.rows; y += 1) {
      for (let x = 0; x < this.cols; x += 1) {
        if (this.grid[y][x] === 0) {
          this.floor.push([x, y]);
        } else {
          this.walls.push({ x: MAZE_X + x * TILE, y: MAZE_Y + y * TILE, w: TILE, h: TILE });
        }
      }
    }
  }

  _generate() {
    const w = this.cols;
    const h = this.rows;
    const grid = Array.from({ length: h }, () => new Array(w).fill(1));
    const cellsX = (w - 1) >> 1;
    const cellsY = (h - 1) >> 1;

    const stack = [[0, 0]];
    grid[1][1] = 0;

    while (stack.length) {
      const [cx, cy] = stack[stack.length - 1];
      const neighbours = [];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx >= 0 && nx < cellsX && ny >= 0 && ny < cellsY && grid[ny * 2 + 1][nx * 2 + 1] === 1) {
          neighbours.push([nx, ny, dx, dy]);
        }
      }
      if (!neighbours.length) {
        stack.pop();
        continue;
      }
      const [nx, ny, dx, dy] = neighbours[Math.floor(this.rng() * neighbours.length)];
      grid[cy * 2 + 1 + dy][cx * 2 + 1 + dx] = 0;
      grid[ny * 2 + 1][nx * 2 + 1] = 0;
      stack.push([nx, ny]);
    }

    // немного петель
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        if (grid[y][x] === 1 && x % 2 !== y % 2 && this.rng() < 0.12) {
          grid[y][x] = 0;
        }
      }
    }
    return grid;
  }

  isWall(x, y) {
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return true;
    return this.grid[y][x] === 1;
  }

  center(cell) {
    return {
      x: MAZE_X + cell[0] * TILE + TILE / 2,
      y: MAZE_Y + cell[1] * TILE + TILE / 2,
    };
  }

  populate(level, difficulty = 'normal', extraTraps = 0) {
    const start = this.start;
    const exit = this.exit;
    const base = { easy: 2, normal: 3, hard: 5 }[difficulty] ?? 3;
    const step = { easy: 1, normal: 1, hard: 2 }[difficulty] ?? 1;

    const pool = this.floor.slice();
    shuffle(pool, this.rng);
    const taken = new Set();

    const farFromStart = (cell, dist = 4) => Math.abs(cell[0] - start[0]) + Math.abs(cell[1] - start[1]) >= dist;
    const isStart = (cell) => cell[0] === start[0] && cell[1] === start[1];
    const isExit = (cell) => cell[0] === exit[0] && cell[1] === exit[1];
    const free = (cell) => !isStart(cell) && !isExit(cell) && farFromStart(cell) && !taken.has(cell.join(','));

    const traps = [];
    const bones = [];
    const want = Math.min(Math.floor(pool.length / 3), base + step * (level - 1) + Math.max(0, extraTraps));

    for (const cell of pool) {
      if (traps.length >= want) break;
      if (free(cell)) {
        taken.add(cell.join(','));
        traps.push({ cell, phase: this.rng() * Math.PI * 2 });
      }
    }

    shuffle(pool, this.rng);
    for (const cell of pool) {
      if (bones.length >= BONES_PER_LEVEL) break;
      if (free(cell)) {
        taken.add(cell.join(','));
        bones.push({ cell, taken: false });
      }
    }

    return { traps, bones };
  }

  placeGuns(count, taken) {
    if (count <= 0) return [];
    const candidates = [];
    for (const cell of this.floor) {
      if (taken.has(cell.join(','))) continue;
      if (cell[0] === this.start[0] && cell[1] === this.start[1]) continue;
      if (cell[0] === this.exit[0] && cell[1] === this.exit[1]) continue;
      if (Math.abs(cell[0] - this.start[0]) + Math.abs(cell[1] - this.start[1]) < 5) continue;

      let bestDir = null;
      let bestLen = 0;
      for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let len = 0;
        let x = cell[0];
        let y = cell[1];
        while (len < 8) {
          x += dir[0];
          y += dir[1];
          if (this.isWall(x, y)) break;
          len += 1;
        }
        if (len > bestLen) {
          bestLen = len;
          bestDir = dir;
        }
      }
      if (bestLen >= 4) candidates.push({ cell, dir: bestDir });
    }

    shuffle(candidates, this.rng);
    return candidates.slice(0, count).map(({ cell, dir }) => {
      const angle = dir[0] === 1 ? 0 : dir[0] === -1 ? 180 : dir[1] < 0 ? 90 : 270;
      return { cell, dir, angle, t: 0.6 + this.rng() * 1.6 };
    });
  }
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Нарисовать лабиринт на отдельном canvas (один раз на уровень). */
export function renderMaze(maze) {
  const canvas = document.createElement('canvas');
  canvas.width = maze.cols * TILE;
  canvas.height = maze.rows * TILE;
  const ctx = canvas.getContext('2d');

  const rnd = makeRng(1234);
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const px = x * TILE;
      const py = y * TILE;
      if (maze.grid[y][x] === 0) {
        ctx.fillStyle = (x + y) % 2 === 0 ? COLORS.floor : COLORS.floor2;
        ctx.fillRect(px, py, TILE, TILE);
        // камешки
        for (let i = 0; i < 2; i += 1) {
          ctx.beginPath();
          ctx.arc(px + 6 + rnd() * (TILE - 12), py + 6 + rnd() * (TILE - 12), 1 + rnd() * 1.4, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(28, 24, 38, 0.55)';
          ctx.fill();
        }
      } else {
        ctx.fillStyle = COLORS.wall;
        ctx.fillRect(px, py, TILE, TILE);
        if (!maze.isWall(x, y - 1)) {
          ctx.fillStyle = COLORS.wallTop;
          ctx.fillRect(px, py, TILE, 6);
        }
        if (!maze.isWall(x, y + 1)) {
          ctx.fillStyle = COLORS.wallShadow;
          ctx.fillRect(px, py + TILE - 6, TILE, 6);
        }
        if (!maze.isWall(x - 1, y)) {
          ctx.fillStyle = COLORS.wallTop;
          ctx.fillRect(px, py, 3, TILE);
        }
        if (!maze.isWall(x + 1, y)) {
          ctx.fillStyle = COLORS.wallShadow;
          ctx.fillRect(px + TILE - 3, py, 3, TILE);
        }
      }
    }
  }
  return canvas;
}
