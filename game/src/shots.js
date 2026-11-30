// Ember Clash — screenshot scenes behind ?shot=<scene>&seed=1.
// Each scene plays the real rules forward from a fresh match with scripted
// inputs and a seeded RNG, freezes on one fixed frame, and stops the loop.
// The frozen frame is what a short real game looks like, and the same seed
// always renders the same frame.

import { seedRand } from './config.js';
import { Combat, PHASE } from './combat.js';
import { Fighter } from './fighter.js';
import { FIGHTERS } from './config.js';
import { drawFighter, drawTitle, renderCombat } from './render.js';

function emptyInput() {
  return { left: false, right: false, jump: false, block: false, tap: {} };
}

// Scripted driver: walk toward the foe; in range, trade light/heavy blows.
function brawlerInput(combat, me, foe, frame) {
  const input = emptyInput();
  if (me.state === 'attack' || me.state === 'hit' || me.state === 'down' || me.state === 'win') {
    return input;
  }
  const dist = Math.abs(foe.x - me.x);
  const toward = foe.x >= me.x ? 1 : -1;
  if (dist > 130) {
    if (toward > 0) input.right = true; else input.left = true;
    return input;
  }
  // In range: alternate heavy and light by frame parity, with a fireball
  // from Ember when the meter is full.
  if (me.def.special === 'fireball' && me.meter >= 50 && frame % 3 === 0) {
    input.tap.special = true;
    return input;
  }
  if (frame % 2 === 0) input.tap.heavy = true;
  else input.tap.light = true;
  return input;
}

function idleInput() {
  return emptyInput();
}

// Step the combat with a driver until `until(combat)` is true (or the cap).
function runUntil(combat, driver1, driver2, until, cap) {
  for (let i = 0; i < cap; i += 1) {
    const in1 = driver1(combat, combat.fighters[0], combat.fighters[1], i);
    const in2 = driver2(combat, combat.fighters[1], combat.fighters[0], i);
    combat.update(in1, in2);
    if (until(combat)) return true;
  }
  return false;
}

// 1-clash: both brawl; freeze the first frame where a hit lands hard
// (hitstop active, >4 particles, both have lost hp), then 2 more frames.
function stageClash(ctx, seed) {
  const combat = new Combat({ mode: 'versus', rng: seedRand(seed) });
  const hit = runUntil(
    combat,
    (c, me, foe, i) => brawlerInput(c, me, foe, i),
    (c, me, foe, i) => brawlerInput(c, me, foe, i + 1),
    (c) => c.phase === PHASE.FIGHT && c.hitstop > 0 && c.particles.length > 4
      && c.fighters[0].hp < 100 && c.fighters[1].hp < 100,
    60 * 60 * 3,
  );
  if (hit) {
    for (let i = 0; i < 2; i += 1) {
      combat.update(
        brawlerInput(combat, combat.fighters[0], combat.fighters[1], 999),
        brawlerInput(combat, combat.fighters[1], combat.fighters[0], 998),
      );
    }
  }
  renderCombat(ctx, combat, combat.frame * 16.7);
  return combat;
}

// 3-ko: P1 brawls, P2 stands still; freeze when the round-end banner is
// at least 42 frames in: "K.O.!" + Gale down with stars + Ember winning.
function stageKo(ctx, seed) {
  const combat = new Combat({ mode: 'versus', rng: seedRand(seed) });
  runUntil(
    combat,
    (c, me, foe, i) => brawlerInput(c, me, foe, i),
    () => idleInput(),
    (c) => c.phase === PHASE.END && c.phaseFrame >= 42,
    60 * 60 * 3,
  );
  renderCombat(ctx, combat, combat.frame * 16.7);
  return combat;
}

// 4-win: same as KO, but play the full two rounds (Ember 2-0); freeze when
// the final banner is at least 30 frames in.
function stageWin(ctx, seed) {
  const combat = new Combat({ mode: 'versus', rng: seedRand(seed) });
  runUntil(
    combat,
    (c, me, foe, i) => brawlerInput(c, me, foe, i),
    () => idleInput(),
    (c) => c.phase === PHASE.OVER && c.phaseFrame >= 30,
    60 * 60 * 10,
  );
  renderCombat(ctx, combat, combat.frame * 16.7);
  return combat;
}

// 2-title: the title screen directly, both fighters idling.
function stageTitle(ctx, seed) {
  const f1 = new Fighter(FIGHTERS[0], 230, 1);
  const f2 = new Fighter(FIGHTERS[1], 1050, -1);
  drawTitle(ctx, f1, f2, 'cpu', 1200);
  return null;
}

export const SHOTS = { clash: stageClash, title: stageTitle, ko: stageKo, win: stageWin };

// Stage one scene onto ctx; returns the combat (or null for title).
export function stageShot(ctx, scene, seed) {
  const fn = SHOTS[scene];
  if (!fn) return null;
  return fn(ctx, seed);
}
