// Ember Clash — the fighter: state machine, physics, body box and attack box.
// States: idle | walk | jump | block | attack | hit | down | win.
// x is the centre, y is the feet (bottom). Facing: 1 = right, -1 = left.
// Hard rules honoured here:
// - hitstun / blockstun are stored ON the fighter the moment a hit lands
//   (never read from an unassigned field in the state machine).
// - airLight's active frames last until landing; the state clears on the
//   landing frame, never from a fixed total frame count.
// - rush's hit box is the body box extended forward, not a distance interval.

import { ARENA, GRAVITY, GROUND_Y, clamp } from './config.js';
import { getMove, movePhase, moveTotalFrames, SPECIAL_COST } from './moves.js';

export class Fighter {
  constructor(def, x, facing) {
    this.def = def;
    this.id = def.id;
    this.x = x;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.state = 'idle';
    this.stateFrame = 0;
    this.hp = 100;
    this.meter = 0;
    this.roundsWon = 0;
    this.attack = null;      // move id while state === 'attack'
    this.attackHasHit = false;
    this.fireballSpawned = false;
    this.stun = 0;           // frames of hitstun / blockstun remaining
    this.flash = 0;          // frames of white hit-flash remaining
    this.onGround = true;
    this.walkBob = 0;
  }

  get grounded() {
    return this.y >= GROUND_Y;
  }

  get height() {
    return this.def.height;
  }

  get halfWidth() {
    return this.def.halfWidth;
  }

  // Body box: { left, right, top, bottom } in world coordinates.
  bodyBox() {
    return {
      left: this.x - this.halfWidth,
      right: this.x + this.halfWidth,
      top: this.y - this.height,
      bottom: this.y,
    };
  }

  // Attack box for the current attack, or null when not in active frames.
  // Rush: the body box extended 42 px forward.
  attackBox() {
    if (this.state !== 'attack' || !this.attack) return null;
    const move = getMove(this.attack);
    const { phase } = movePhase(move, this.stateFrame);
    if (phase !== 'active') return null;
    if (this.attack === 'rush') {
      const b = this.bodyBox();
      if (this.facing > 0) return { left: b.left, right: b.right + 42, top: b.top, bottom: b.bottom };
      return { left: b.left - 42, right: b.right, top: b.top, bottom: b.bottom };
    }
    if (this.attack === 'fireball') return null; // fireball is a projectile, not a box
    const [r0, r1] = move.range;
    const [h0, h1] = move.height;
    const near = this.x + this.facing * r0;
    const far = this.x + this.facing * r1;
    return {
      left: Math.min(near, far),
      right: Math.max(near, far),
      top: this.y + h0,
      bottom: this.y + h1,
    };
  }

  // Is this fighter currently in an attack's active frames?
  get inActiveFrames() {
    return this.attackBox() !== null;
  }

  startAttack(moveId) {
    const move = getMove(moveId);
    if (!move) return false;
    this.state = 'attack';
    this.stateFrame = 0;
    this.attack = moveId;
    this.attackHasHit = false;
    this.fireballSpawned = false;
    if (moveId === 'airLight') this.vx = this.facing * 1.2;
    return true;
  }

  startSpecial() {
    const moveId = this.def.special;
    const move = getMove(moveId);
    if (!move || this.meter < SPECIAL_COST) return false;
    this.meter -= SPECIAL_COST;
    return this.startAttack(moveId);
  }

  takeHit(move, blocked) {
    if (blocked) {
      this.hp = Math.max(0, this.hp - move.chip);
      this.stun = move.blockstun;
      this.state = 'block';
      this.stateFrame = 0;
      this.vx = -this.facing * move.knockback * 0.5;
      this.meter = Math.min(100, this.meter + 3);
    } else {
      this.hp = Math.max(0, this.hp - move.damage);
      this.stun = move.hitstun;
      this.state = 'hit';
      this.stateFrame = 0;
      this.flash = 6;
      this.vx = -this.facing * move.knockback;
      this.meter = Math.min(100, this.meter + 4);
    }
    this.attack = null;
    this.attackHasHit = false;
  }

  // One fixed step. input: { left, right, jump, block, tap: { light, heavy, special } }
  // combat is passed for the fireball spawn callback (combat.spawnFireball).
  update(input, combat) {
    this.stateFrame += 1;
    if (this.flash > 0) this.flash -= 1;

    switch (this.state) {
      case 'idle':
      case 'walk': {
        // Auto-face the opponent while standing / walking / blocking.
        if (combat) this.facing = combat.opponentOf(this).x >= this.x ? 1 : -1;
        if (input.block) {
          this.state = 'block';
          this.stateFrame = 0;
          this.vx = 0;
          break;
        }
        if (input.tap.light) { this.startAttack('light'); break; }
        if (input.tap.heavy) { this.startAttack('heavy'); break; }
        if (input.tap.special) { this.startSpecial(); break; }
        if (input.jump && this.grounded) {
          this.vy = -this.def.jumpV;
          this.state = 'jump';
          this.stateFrame = 0;
          combat?.onJump?.(this);
          break;
        }
        const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (dir !== 0) {
          this.state = 'walk';
          this.vx = dir * this.def.speed;
          this.walkBob += 1;
        } else {
          this.state = 'idle';
          this.vx = 0;
        }
        break;
      }
      case 'block': {
        if (combat) this.facing = combat.opponentOf(this).x >= this.x ? 1 : -1;
        if (this.stun > 0) {
          this.stun -= 1;
          if (this.stun === 0 && !input.block) { this.state = 'idle'; this.stateFrame = 0; }
          break;
        }
        if (!input.block) { this.state = 'idle'; this.stateFrame = 0; }
        this.vx = 0;
        break;
      }
      case 'jump': {
        const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (dir !== 0) this.vx = dir * this.def.speed * 0.8;
        if (input.tap.light && this.attack !== 'airLight') this.startAttack('airLight');
        break;
      }
      case 'attack': {
        const move = getMove(this.attack);
        const { phase } = movePhase(move, this.stateFrame);
        // Fireball spawns on the frame the startup ends.
        if (this.attack === 'fireball' && !this.fireballSpawned && this.stateFrame >= move.startup) {
          this.fireballSpawned = true;
          combat?.spawnFireball?.(this);
        }
        // Rush dashes forward through its active frames.
        if (this.attack === 'rush' && phase === 'active') {
          this.vx = this.facing * 13;
        } else if (this.attack !== 'airLight') {
          this.vx = 0;
        }
        if (this.attack === 'airLight') {
          // Active until landing: the state clears on the landing frame below.
          break;
        }
        if (phase === 'done' || this.stateFrame >= moveTotalFrames(move)) {
          this.state = this.grounded ? 'idle' : 'jump';
          this.stateFrame = 0;
          this.attack = null;
          this.vx = 0;
        }
        break;
      }
      case 'hit': {
        if (this.stun > 0) this.stun -= 1;
        if (this.stun <= 0) {
          this.state = this.grounded ? 'idle' : 'jump';
          this.stateFrame = 0;
        }
        break;
      }
      case 'down':
      case 'win':
        this.vx = 0;
        break;
      default:
        break;
    }

    // Physics: gravity, ground friction, arena clamp.
    if (!this.grounded || this.vy < 0) {
      this.vy += GRAVITY;
    }
    if (this.state !== 'walk' && this.state !== 'attack') {
      this.vx *= 0.6;
      if (Math.abs(this.vx) < 0.2) this.vx = 0;
    }
    const wasAirborne = !this.grounded;
    this.x += this.vx;
    this.y += this.vy;
    this.x = clamp(this.x, ARENA.left + this.halfWidth, ARENA.right - this.halfWidth);
    if (this.y >= GROUND_Y) {
      this.y = GROUND_Y;
      if (this.vy > 0) {
        if (wasAirborne) combat?.onLand?.(this);
        this.vy = 0;
        // Air light ends on the landing frame.
        if (this.state === 'attack' && this.attack === 'airLight') {
          this.state = 'idle';
          this.stateFrame = 0;
          this.attack = null;
          this.vx = 0;
        } else if (this.state === 'jump') {
          this.state = 'idle';
          this.stateFrame = 0;
        }
      }
    }
    if (this.hp <= 0 && this.state !== 'down' && this.state !== 'win') {
      this.state = 'down';
      this.stateFrame = 0;
      this.attack = null;
      this.vx = 0;
      this.vy = 0;
    }
  }

  reset(x, facing) {
    this.x = x;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.state = 'idle';
    this.stateFrame = 0;
    this.hp = 100;
    this.meter = 0;
    this.attack = null;
    this.attackHasHit = false;
    this.fireballSpawned = false;
    this.stun = 0;
    this.flash = 0;
  }
}
