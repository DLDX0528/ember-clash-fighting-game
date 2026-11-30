// Ember Clash — constants: canvas, ground, arena, fighter stats, colours, keys.
// All tuning numbers live here; no other module hard-codes a gameplay number.

export const CANVAS = { width: 1280, height: 720 };
export const GROUND_Y = 600;
export const ARENA = { left: 70, right: 1210 };
export const GRAVITY = 0.75;
export const ROUND_TIME_FRAMES = 60 * 60; // 60 seconds at 60 fps
export const ROUNDS_TO_WIN = 2;
export const PUSH_APART_DIST = 56;
export const SKIP_PUSH_AIR_HEIGHT = 120;

export const FIGHTERS = [
  {
    id: 0,
    name: 'EMBER',
    fullName: 'EMBER · 烈焰拳手',
    title: '烈焰拳手',
    speed: 3.4,
    jumpV: 13.5,
    height: 172,
    halfWidth: 28,
    heightScale: 1.0,
    colors: {
      top: '#8b1e2e', pants: '#3a2a5e', skin: '#f2c9a0', glove: '#7a1f1f',
      hair: '#ff7a1a', scarf: '#d21f2b', belt: '#ffd23f', boot: '#4a1420',
    },
    special: 'fireball',
    specialName: '烈焰弹',
  },
  {
    id: 1,
    name: 'GALE',
    fullName: 'GALE · 疾风重拳',
    title: '疾风重拳',
    speed: 3.0,
    jumpV: 12.8,
    height: 152,
    halfWidth: 30,
    heightScale: 0.88,
    colors: {
      top: '#1f7a5c', pants: '#1e3a6e', skin: '#f2c9a0', glove: '#1e3a8a',
      hair: '#2a2118', headband: '#ffd23f', belt: '#ffd23f', boot: '#12263f',
    },
    special: 'rush',
    specialName: '疾风冲撞',
  },
];

// Keyboard mapping. P1 = Ember (left), P2 = Gale (right).
export const KEYS = {
  p1: {
    left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS',
    light: 'KeyF', heavy: 'KeyG', special: 'KeyR',
  },
  p2: {
    left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown',
    light: 'KeyK', heavy: 'KeyL', special: 'Semicolon',
  },
};

// Seeded RNG (mulberry32) so screenshot scenes are deterministic.
export function seedRand(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}
