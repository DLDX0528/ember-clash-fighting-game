// Ember Clash — the CPU opponent (spec section 5).
// Thinks every 8 frames, picks a plan by distance, runs it for 14-26 frames.
// The goal is an opponent that fights but makes mistakes, not a frame-perfect bot.

export class AI {
  constructor(rng) {
    this.rng = rng;
    this.thinkIn = 0;
    this.plan = { action: 'idle', frames: 0 };
    this.blockAfterHit = 0;
  }

  decide(combat, me, foe) {
    const dist = Math.abs(foe.x - me.x);
    const r = this.rng;
    let action;
    if (dist > 300) {
      const roll = r();
      if (roll < 0.62) action = 'approach';
      else if (roll < 0.78) action = 'jumpIn';
      else if (roll < 0.88 && me.meter >= 50) action = 'special';
      else action = 'approach';
    } else if (dist >= 130) {
      const roll = r();
      if (roll < 0.45) action = 'approach';
      else if (roll < 0.65) action = 'block';
      else if (roll < 0.85 && me.meter >= 50) action = 'special';
      else action = 'approach';
    } else {
      const roll = r();
      if (roll < 0.42) action = 'light';
      else if (roll < 0.62) action = 'heavy';
      else if (roll < 0.78) action = 'block';
      else action = 'retreat';
    }
    this.plan = { action, frames: 14 + Math.floor(r() * 13) }; // 14-26 frames
  }

  // Returns this frame's input for the CPU fighter.
  update(combat, me, foe) {
    // After being hit, 35% of the time raise guard for the next 22 frames.
    // (Checked every frame: stateFrame === 1 happens exactly once per hit.)
    if (me.state === 'hit' && me.stateFrame === 1 && this.rng() < 0.35) {
      this.blockAfterHit = 22;
    }
    if (this.blockAfterHit > 0) {
      this.blockAfterHit -= 1;
      if (me.state !== 'attack' && me.state !== 'down' && me.state !== 'win') {
        return { left: false, right: false, jump: false, block: true, tap: {} };
      }
    }
    this.thinkIn -= 1;
    if (this.thinkIn <= 0) {
      this.thinkIn = 8;
      this.decide(combat, me, foe);
    }
    if (this.plan.frames > 0) this.plan.frames -= 1;
    const toward = foe.x >= me.x ? 1 : -1;
    const input = { left: false, right: false, jump: false, block: false, tap: {} };
    // Don't interrupt an attack / hitstun / blockstun with a new plan.
    if (me.state === 'attack' || me.state === 'hit' || me.state === 'down' || me.state === 'win') {
      return input;
    }
    if (this.plan.frames <= 0) return input;
    switch (this.plan.action) {
      case 'approach':
        if (toward > 0) input.right = true; else input.left = true;
        break;
      case 'retreat':
        if (toward > 0) input.left = true; else input.right = true;
        break;
      case 'jumpIn':
        input.jump = true;
        if (toward > 0) input.right = true; else input.left = true;
        break;
      case 'block':
        input.block = true;
        break;
      case 'light':
        if (me.grounded) input.tap.light = true;
        else if (toward > 0) input.right = true; else input.left = true;
        break;
      case 'heavy':
        if (me.grounded) input.tap.heavy = true;
        else if (toward > 0) input.right = true; else input.left = true;
        break;
      case 'special':
        if (me.grounded) input.tap.special = true;
        else if (toward > 0) input.right = true; else input.left = true;
        break;
      default:
        break;
    }
    return input;
  }
}
