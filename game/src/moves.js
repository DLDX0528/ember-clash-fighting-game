// Ember Clash — the move table (spec section 3). All frames at 60 fps.
// range: horizontal distance interval from the attacker's centre, along facing.
// height: vertical interval relative to the attacker's feet (negative = up).
// airLight's active frames last until landing, so active is Infinity here.

export const MOVES = {
  light: {
    id: 'light', name: '轻拳',
    startup: 5, active: 3, recovery: 9,
    range: [34, 108], height: [-150, -70],
    damage: 4, chip: 1, hitstun: 10, blockstun: 6,
    knockback: 3, hitstop: 4, meter: 6, shake: 0,
  },
  heavy: {
    id: 'heavy', name: '重踢',
    startup: 11, active: 4, recovery: 16,
    range: [34, 148], height: [-130, -40],
    damage: 9, chip: 1, hitstun: 16, blockstun: 10,
    knockback: 8, hitstop: 8, meter: 9, shake: 7,
  },
  airLight: {
    id: 'airLight', name: '跳跃轻拳',
    startup: 4, active: Infinity, recovery: 0,
    range: [30, 100], height: [-160, -60],
    damage: 5, chip: 1, hitstun: 12, blockstun: 7,
    knockback: 4, hitstop: 5, meter: 6, shake: 0,
  },
  fireball: {
    id: 'fireball', name: '烈焰弹',
    startup: 14, active: 2, recovery: 20,
    range: null, height: null,
    damage: 8, chip: 2, hitstun: 14, blockstun: 10,
    knockback: 5, hitstop: 6, meter: 0, shake: 0,
    cost: 50,
  },
  rush: {
    id: 'rush', name: '疾风冲撞',
    startup: 10, active: 14, recovery: 14,
    range: null, height: null,
    damage: 10, chip: 2, hitstun: 18, blockstun: 12,
    knockback: 10, hitstop: 8, meter: 0, shake: 7,
    cost: 50,
  },
};

export function getMove(id) {
  return MOVES[id] ?? null;
}

// Total frames of a grounded move (airLight has no fixed total: it ends on landing).
export function moveTotalFrames(move) {
  if (!Number.isFinite(move.active)) return Infinity;
  return move.startup + move.active + move.recovery;
}

// Which phase of a move a frame count is in: 'startup' | 'active' | 'recovery' | 'done'.
// Returns the blend factor t (0..1) toward the move pose as well.
export function movePhase(move, frame) {
  if (frame < move.startup) {
    return { phase: 'startup', t: move.startup === 0 ? 1 : frame / move.startup };
  }
  if (frame < move.startup + move.active) {
    return { phase: 'active', t: 1 };
  }
  if (frame < move.startup + move.active + move.recovery) {
    const r = move.recovery === 0 ? 1 : (frame - move.startup - move.active) / move.recovery;
    return { phase: 'recovery', t: 1 - r };
  }
  return { phase: 'done', t: 0 };
}

export const METER_MAX = 100;
export const SPECIAL_COST = 50;
export const METER_ON_BEING_HIT = 4;
export const METER_ON_BLOCK = 3;
export const COMBO_WINDOW = 75;
