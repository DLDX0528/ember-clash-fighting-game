// Ember Clash — wiring: screens, 60 Hz fixed-step loop, input, shot hooks.
// Screens: title -> fight (Combat) -> over is inside Combat (phase 'over').
// ?seed=N fixes the RNG. ?shot=clash|title|ko|win stages that scene instead
// of running the loop, paints it and sets window.__shotReady.

import { CANVAS, FIGHTERS, GROUND_Y, KEYS, seedRand } from './config.js';
import { Combat } from './combat.js';
import { AI } from './ai.js';
import { Fighter } from './fighter.js';
import { AudioSys } from './audio.js';
import {
  MODE_BOXES, SCREEN_PLAY, SCREEN_TITLE, drawTitle, renderCombat,
} from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS.width;
canvas.height = CANVAS.height;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : (Math.random() * 4294967296) >>> 0;

const audio = new AudioSys();

// ---- title-screen state ----
let screen = SCREEN_TITLE;
let selectedMode = 'cpu';
const titleFighters = [
  new Fighter(FIGHTERS[0], 230, 1),
  new Fighter(FIGHTERS[1], 1050, -1),
];
// Title embers (same look as the fight stage).
const titleEmbers = [];
{
  const r = seedRand(7);
  for (let i = 0; i < 40; i += 1) {
    titleEmbers.push({
      x: r() * 1280, y: r() * 720, s: 0.5 + r() * 1.8,
      v: 0.3 + r() * 0.8, ph: r() * Math.PI * 2,
    });
  }
}

let combat = null;
let mode = 'cpu';

function startGame(selected) {
  mode = selected;
  const rng = seedRand(seed);
  const ai = mode === 'cpu' ? new AI(rng) : null;
  combat = new Combat({ mode, rng, ai, onSound: (name) => audio.play(name) });
  screen = SCREEN_PLAY;
  audio.ui();
}

// ---- input ----
const held = new Set();
const pressed = new Set();

function inputFor(player) {
  const k = KEYS[player];
  return {
    left: held.has(k.left),
    right: held.has(k.right),
    jump: held.has(k.jump),
    block: held.has(k.block),
    tap: {
      light: pressed.has(k.light),
      heavy: pressed.has(k.heavy),
      special: pressed.has(k.special),
    },
  };
}

const PREVENT = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Tab',
]);

window.addEventListener('keydown', (e) => {
  audio.unlockAudio();
  if (PREVENT.has(e.code)) e.preventDefault();
  if (e.repeat) return;
  held.add(e.code);
  pressed.add(e.code);
  handleMenuKey(e.code);
});

window.addEventListener('keyup', (e) => {
  held.delete(e.code);
});

function handleMenuKey(code) {
  if (screen === SCREEN_TITLE) {
    // Number keys select the mode and start at once (the play-test drives
    // the game this way); Enter starts with the currently selected mode.
    if (code === 'Digit1') { selectedMode = 'cpu'; startGame('cpu'); }
    if (code === 'Digit2') { selectedMode = 'versus'; startGame('versus'); }
    if (code === 'Enter') startGame(selectedMode);
    return;
  }
  if (screen === SCREEN_PLAY && combat) {
    if (code === 'Escape') {
      screen = SCREEN_TITLE;
      combat = null;
      return;
    }
    if (combat.over && code === 'KeyR') startGame(mode);
  }
}

canvas.addEventListener('click', (e) => {
  audio.unlockAudio();
  if (screen !== SCREEN_TITLE) return;
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * CANVAS.width;
  const y = ((e.clientY - rect.top) / rect.height) * CANVAS.height;
  for (const box of MODE_BOXES) {
    if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
      selectedMode = box.id;
      startGame(box.id);
      return;
    }
  }
});

// ---- fixed-step loop ----
const STEP_MS = 1000 / 60;
let last = performance.now();
let acc = 0;
let timeMs = 0;

function frame(now) {
  const dt = Math.min(250, now - last);
  last = now;
  acc += dt;
  while (acc >= STEP_MS) {
    acc -= STEP_MS;
    timeMs += STEP_MS;
    step();
  }
  draw();
  requestAnimationFrame(frame);
}

function step() {
  if (screen === SCREEN_TITLE) {
    for (const f of titleFighters) {
      f.walkBob += 0.2;
    }
    // Title embers drift.
    for (const e of titleEmbers) {
      e.y -= e.v;
      e.x += Math.sin(timeMs * 0.00002 + e.ph) * 0.3;
      if (e.y < -10) { e.y = 730; e.x = Math.random() * 1280; }
    }
    return;
  }
  if (screen === SCREEN_PLAY && combat) {
    combat.update(inputFor('p1'), inputFor('p2'));
  }
  pressed.clear();
}

function draw() {
  if (screen === SCREEN_TITLE) {
    drawTitle(ctx, titleFighters[0], titleFighters[1], selectedMode, timeMs, titleEmbers);
    return;
  }
  if (screen === SCREEN_PLAY && combat) {
    renderCombat(ctx, combat, timeMs);
  }
}

// ---- screenshot mode: stage one frozen frame, no loop ----
if (shot) {
  // Title embers need a drawStage embers list; stageShot handles its own.
  stageShot(ctx, shot, seed);
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}
