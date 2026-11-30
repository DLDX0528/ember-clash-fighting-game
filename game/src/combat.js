// Ember Clash — the match: round flow, hit resolution, fireballs, hitstop,
// timer, KO, combos. One Combat is one match (first to 2 rounds).
// Phases: 'intro' (ROUND n, 70f, locked) -> 'fight' (FIGHT! 30f, timer runs)
//       -> 'end' (K.O.! / TIME UP / DRAW, 130f) -> next round or 'over'.

import {
  ARENA, FIGHTERS, GROUND_Y, PUSH_APART_DIST, ROUND_TIME_FRAMES,
  ROUNDS_TO_WIN, SKIP_PUSH_AIR_HEIGHT, seedRand,
} from './config.js';
import { Fighter } from './fighter.js';
import { COMBO_WINDOW, getMove } from './moves.js';
import { Particles } from './particles.js';

export const PHASE = {
  INTRO: 'intro',
  FIGHT: 'fight',
  END: 'end',
  OVER: 'over',
};

const EMPTY_INPUT = { left: false, right: false, jump: false, block: false, tap: {} };

export class Combat {
  constructor(opts = {}) {
    this.rng = opts.rng || seedRand((Math.random() * 4294967296) >>> 0);
    this.mode = opts.mode || 'cpu'; // 'cpu' | 'versus'
    this.onSound = opts.onSound || null; // (name) => void
    this.ai = opts.ai || null; // AI instance driving fighter 2 in cpu mode
    this.particles = new Particles(this.rng);
    this.fighters = [
      new Fighter(FIGHTERS[0], 420, 1),
      new Fighter(FIGHTERS[1], 860, -1),
    ];
    this.fireballs = [];
    this.round = 1;
    this.phase = PHASE.INTRO;
    this.phaseFrame = 0;
    this.timerFrames = ROUND_TIME_FRAMES;
    this.hitstop = 0;
    this.shake = 0;
    this.frame = 0;
    this.combo = { count: 0, frames: 0, side: -1 }; // side = attacker index
    this.endKind = null; // 'ko' | 'time' | 'draw'
    this.winner = -1; // match winner index once phase === 'over'
    this.roundWinner = -1;
    this.embers = [];
    for (let i = 0; i < 40; i += 1) {
      this.embers.push({
        x: this.rng() * 1280, y: this.rng() * 720,
        s: 0.5 + this.rng() * 1.8, v: 0.3 + this.rng() * 0.8,
        ph: this.rng() * Math.PI * 2,
      });
    }
  }

  get p1() { return this.fighters[0]; }
  get p2() { return this.fighters[1]; }

  opponentOf(f) {
    return f.id === 0 ? this.fighters[1] : this.fighters[0];
  }

  sound(name) {
    if (this.onSound) this.onSound(name);
  }

  onJump(f) {
    this.sound('jump');
    this.particles.dust(f.x, GROUND_Y, 4, this.rng);
  }

  onLand(f) {
    this.sound('land');
    this.particles.dust(f.x, GROUND_Y, 6, this.rng);
  }

  spawnFireball(f) {
    const move = getMove('fireball');
    this.fireballs.push({
      x: f.x + f.facing * 70,
      y: f.y - 122,
      vx: f.facing * 7,
      w: 42, h: 30,
      owner: f.id,
      move,
    });
    this.sound('fireball');
  }

  // ---- round flow ----
  startRound() {
    this.fighters[0].reset(420, 1);
    this.fighters[1].reset(860, -1);
    this.fireballs = [];
    this.timerFrames = ROUND_TIME_FRAMES;
    this.phase = PHASE.INTRO;
    this.phaseFrame = 0;
    this.hitstop = 0;
    this.shake = 0;
    this.combo = { count: 0, frames: 0, side: -1 };
    this.endKind = null;
    this.roundWinner = -1;
  }

  endRound(kind, winnerIdx) {
    this.phase = PHASE.END;
    this.phaseFrame = 0;
    this.endKind = kind;
    this.roundWinner = winnerIdx;
    if (kind === 'ko' || kind === 'time') {
      const loser = this.fighters[1 - winnerIdx];
      const winner = this.fighters[winnerIdx];
      winner.roundsWon += 1;
      winner.state = 'win';
      winner.stateFrame = 0;
      winner.attack = null;
      winner.vx = 0;
      loser.state = 'down';
      loser.stateFrame = 0;
      loser.attack = null;
      loser.vx = 0;
      loser.vy = 0;
      if (kind === 'ko') {
        this.hitstop = Math.max(this.hitstop, 26);
        this.shake = Math.max(this.shake, 14);
        this.sound('ko');
      } else {
        this.sound('bell');
      }
    } else {
      // Draw: nobody scores, both stand.
      this.sound('bell');
    }
    if (winnerIdx >= 0 && this.fighters[winnerIdx].roundsWon >= ROUNDS_TO_WIN) {
      this.winner = winnerIdx;
    }
  }

  // ---- hit resolution ----
  boxesOverlap(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }

  resolveAttack(att, def) {
    if (att.attackHasHit) return;
    const box = att.attackBox();
    if (!box) return;
    const body = def.bodyBox();
    if (!this.boxesOverlap(box, body)) return;
    att.attackHasHit = true;
    const move = getMove(att.attack);
    const blocked = def.state === 'block' && def.grounded;
    const hx = (box.left + box.right) / 2;
    const hy = (box.top + box.bottom) / 2;
    if (blocked) {
      def.takeHit(move, true);
      this.particles.blockSparks(hx, hy, this.rng);
      this.sound('block');
      return;
    }
    def.takeHit(move, false);
    this.particles.hitSparks(hx, hy, move.damage >= 9 ? '#ffb347' : '#ff5a3c', this.rng);
    this.particles.damageNumber(hx, hy - 20, move.damage);
    this.particles.ring(hx, hy);
    this.hitstop = Math.max(this.hitstop, move.hitstop);
    if (move.shake > 0) this.shake = Math.max(this.shake, move.shake);
    att.meter = Math.min(100, att.meter + move.meter);
    this.sound(move.id === 'heavy' ? 'kick' : 'punch');
    // Combo: hits within 75 frames of the previous hit on the same opponent.
    if (this.combo.frames > 0 && this.combo.side === att.id) {
      this.combo.count += 1;
    } else {
      this.combo.count = 1;
    }
    this.combo.frames = COMBO_WINDOW;
    this.combo.side = att.id;
    if (def.hp <= 0) {
      this.endRound('ko', att.id);
    }
  }

  resolveFireball(fb) {
    const def = this.fighters[1 - fb.owner];
    const box = { left: fb.x - fb.w / 2, right: fb.x + fb.w / 2, top: fb.y - fb.h / 2, bottom: fb.y + fb.h / 2 };
    if (!this.boxesOverlap(box, def.bodyBox())) return false;
    const move = fb.move;
    const blocked = def.state === 'block' && def.grounded;
    if (blocked) {
      def.takeHit(move, true);
      this.particles.blockSparks(fb.x, fb.y, this.rng);
      this.sound('block');
    } else {
      def.takeHit(move, false);
      this.particles.hitSparks(fb.x, fb.y, '#ff7a1a', this.rng);
      this.particles.damageNumber(fb.x, fb.y - 20, move.damage);
      this.hitstop = Math.max(this.hitstop, move.hitstop);
      this.sound('punch');
      if (this.combo.frames > 0 && this.combo.side === fb.owner) {
        this.combo.count += 1;
      } else {
        this.combo.count = 1;
      }
      this.combo.frames = COMBO_WINDOW;
      this.combo.side = fb.owner;
      if (def.hp <= 0) this.endRound('ko', fb.owner);
    }
    return true;
  }

  pushApart() {
    const [a, b] = this.fighters;
    // A fighter high in the air can jump over the other: no push.
    if (GROUND_Y - a.y > SKIP_PUSH_AIR_HEIGHT || GROUND_Y - b.y > SKIP_PUSH_AIR_HEIGHT) return;
    const dx = b.x - a.x;
    const adx = Math.abs(dx);
    if (adx >= PUSH_APART_DIST || adx === 0) return;
    const overlap = PUSH_APART_DIST - adx;
    const dir = dx >= 0 ? 1 : -1;
    const aRoom = dir > 0
      ? (a.x - a.halfWidth) - ARENA.left
      : ARENA.right - (a.x + a.halfWidth);
    const bRoom = dir > 0
      ? ARENA.right - (b.x + b.halfWidth)
      : (b.x - b.halfWidth) - ARENA.left;
    // The fighter against the wall stays; the other takes the whole overlap.
    if (aRoom <= 0.5) {
      b.x += dir * overlap;
    } else if (bRoom <= 0.5) {
      a.x -= dir * overlap;
    } else {
      a.x -= dir * (overlap / 2);
      b.x += dir * (overlap / 2);
    }
    a.x = Math.max(ARENA.left + a.halfWidth, Math.min(ARENA.right - a.halfWidth, a.x));
    b.x = Math.max(ARENA.left + b.halfWidth, Math.min(ARENA.right - b.halfWidth, b.x));
  }

  // ---- main step ----
  update(input1, input2) {
    this.frame += 1;
    this.particles.update();
    // Ambient embers drift up (visual only, always alive).
    for (const e of this.embers) {
      e.y -= e.v;
      e.x += Math.sin(this.frame * 0.02 + e.ph) * 0.3;
      if (e.y < -10) { e.y = 730; e.x = this.rng() * 1280; }
    }
    if (this.combo.frames > 0) this.combo.frames -= 1;
    if (this.shake > 0) this.shake -= 1;

    // Hitstop freezes both fighters (particles keep moving).
    if (this.hitstop > 0) {
      this.hitstop -= 1;
      return;
    }

    switch (this.phase) {
      case PHASE.INTRO: {
        this.phaseFrame += 1;
        this.fighters[0].update(EMPTY_INPUT, this);
        this.fighters[1].update(EMPTY_INPUT, this);
        if (this.phaseFrame >= 70) {
          this.phase = PHASE.FIGHT;
          this.phaseFrame = 0;
          this.sound('bell');
        }
        break;
      }
      case PHASE.FIGHT: {
        this.phaseFrame += 1;
        let i2 = input2;
        if (this.mode === 'cpu' && this.ai) {
          i2 = this.ai.update(this, this.fighters[1], this.fighters[0]);
        }
        this.fighters[0].update(input1 || EMPTY_INPUT, this);
        this.fighters[1].update(i2 || EMPTY_INPUT, this);
        this.pushApart();
        // Melee hits (either fighter may be the attacker).
        this.resolveAttack(this.fighters[0], this.fighters[1]);
        if (this.phase !== PHASE.FIGHT) break;
        this.resolveAttack(this.fighters[1], this.fighters[0]);
        if (this.phase !== PHASE.FIGHT) break;
        // Fireballs.
        for (let i = this.fireballs.length - 1; i >= 0; i -= 1) {
          const fb = this.fireballs[i];
          fb.x += fb.vx;
          if (fb.x < ARENA.left - 20 || fb.x > ARENA.right + 20) {
            this.particles.hitSparks(fb.x, fb.y, '#ff7a1a', this.rng);
            this.fireballs.splice(i, 1);
            continue;
          }
          if (this.resolveFireball(fb)) this.fireballs.splice(i, 1);
          if (this.phase !== PHASE.FIGHT) break;
        }
        if (this.phase !== PHASE.FIGHT) break;
        // Countdown.
        if (this.timerFrames > 0) this.timerFrames -= 1;
        if (this.timerFrames <= 0) {
          const [a, b] = this.fighters;
          if (a.hp === b.hp) this.endRound('draw', -1);
          else this.endRound('time', a.hp > b.hp ? 0 : 1);
        }
        break;
      }
      case PHASE.END: {
        this.phaseFrame += 1;
        this.fighters[0].update(EMPTY_INPUT, this);
        this.fighters[1].update(EMPTY_INPUT, this);
        if (this.phaseFrame >= 130) {
          if (this.winner >= 0) {
            this.phase = PHASE.OVER;
            this.phaseFrame = 0;
          } else {
            this.round += 1;
            this.startRound();
          }
        }
        break;
      }
      case PHASE.OVER: {
        this.phaseFrame += 1;
        // Winner holds the victory pose; loser stays down.
        break;
      }
      default:
        break;
    }
  }

  get timerSeconds() {
    return Math.ceil(this.timerFrames / 60);
  }

  get over() {
    return this.phase === PHASE.OVER;
  }
}
