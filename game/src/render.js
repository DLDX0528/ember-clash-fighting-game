// Ember Clash — rendering: stage, skeletal fighter poses, fireballs, HUD,
// banners, title screen. Pure Canvas 2D, no images.
// Poses: joints relative to the feet (origin), +x = facing, -y = up.
// The fighter is drawn 12% larger than its hit box, scaled about the feet.

import { CANVAS, GROUND_Y } from './config.js';
import { getMove, movePhase } from './moves.js';
import { PHASE } from './combat.js';

// ---- poses ----
function standPose(f) {
  const s = f.def.heightScale;
  const wide = f.id === 1 ? 20 : 16;
  return {
    hip: [0, -88 * s], chest: [2, -128 * s], head: [4, -158 * s],
    frontHand: [26, -118 * s], frontElbow: [14, -122 * s],
    backHand: [-14, -116 * s], backElbow: [-8, -124 * s],
    frontFoot: [wide, 0], frontKnee: [10, -44 * s],
    backFoot: [-wide, 0], backKnee: [-10, -44 * s],
  };
}

const MOVE_POSES = {
  light: {
    frontHand: [80, -120], frontElbow: [48, -122], chest: [6, -126], head: [6, -156],
  },
  heavy: {
    frontFoot: [92, -36], frontKnee: [52, -56], hip: [-4, -84], chest: [-4, -120],
    frontHand: [18, -110], backHand: [-26, -108],
  },
  airLight: {
    frontHand: [54, -142], frontElbow: [30, -130],
    frontFoot: [22, -32], frontKnee: [14, -62], backFoot: [-12, -26], backKnee: [-6, -56],
  },
  fireball: {
    frontHand: [66, -124], frontElbow: [36, -124],
    backHand: [60, -124], backElbow: [32, -124], chest: [6, -126],
  },
  rush: {
    chest: [16, -120], head: [18, -150],
    frontHand: [44, -108], frontElbow: [24, -116],
    backHand: [34, -100], backElbow: [16, -110],
    hip: [6, -84], frontFoot: [32, -6], backFoot: [-30, -4],
  },
};

const BLOCK_POSE = {
  hip: [0, -62], chest: [0, -96], head: [2, -120],
  frontHand: [22, -92], frontElbow: [10, -96],
  backHand: [18, -96], backElbow: [6, -100],
  frontFoot: [18, 0], frontKnee: [12, -30], backFoot: [-18, 0], backKnee: [-10, -30],
};

const HIT_POSE = {
  chest: [-12, -124], head: [-14, -152],
  frontHand: [8, -118], frontElbow: [0, -122], backHand: [-28, -110], hip: [-6, -86],
};

const JUMP_POSE = {
  frontFoot: [18, -34], frontKnee: [12, -62], backFoot: [-14, -28], backKnee: [-8, -58],
  frontHand: [24, -124], backHand: [-16, -120],
};

const WIN_POSE = {
  frontHand: [44, -202], frontElbow: [26, -168],
  chest: [0, -128], head: [4, -158], backHand: [-20, -112],
};

function scalePose(pose, s) {
  const out = {};
  for (const k of Object.keys(pose)) out[k] = [pose[k][0], pose[k][1] * s];
  return out;
}

function blendPose(base, over, t) {
  const out = {};
  for (const k of Object.keys(base)) {
    if (over[k]) {
      out[k] = [
        base[k][0] + (over[k][0] - base[k][0]) * t,
        base[k][1] + (over[k][1] - base[k][1]) * t,
      ];
    } else out[k] = base[k];
  }
  return out;
}

export function poseFor(f, time) {
  const s = f.def.heightScale;
  let pose = standPose(f);
  // Idle breathing.
  if (f.state === 'idle') {
    const bob = Math.sin(time * 0.004 + f.id * 2) * 1.6;
    pose.chest[1] += bob;
    pose.head[1] += bob;
    pose.frontHand[1] += bob * 0.6;
    pose.backHand[1] += bob * 0.6;
  }
  // Walk cycle: legs swing.
  if (f.state === 'walk') {
    const sw = Math.sin(f.walkBob * 0.35) * 12;
    pose.frontFoot[0] += sw;
    pose.backFoot[0] -= sw;
    pose.frontKnee[1] -= Math.max(0, Math.sin(f.walkBob * 0.35)) * 8;
    pose.backKnee[1] -= Math.max(0, -Math.sin(f.walkBob * 0.35)) * 8;
  }
  if (f.state === 'attack' && f.attack) {
    const move = getMove(f.attack);
    const { t } = movePhase(move, f.stateFrame);
    const over = scalePose(MOVE_POSES[f.attack] || {}, s);
    pose = blendPose(pose, over, t);
  } else if (f.state === 'block') {
    pose = blendPose(pose, scalePose(BLOCK_POSE, s), 1);
  } else if (f.state === 'hit') {
    pose = blendPose(pose, scalePose(HIT_POSE, s), 1);
  } else if (f.state === 'jump') {
    pose = blendPose(pose, scalePose(JUMP_POSE, s), 1);
  } else if (f.state === 'win') {
    pose = blendPose(pose, scalePose(WIN_POSE, s), 1);
  }
  return pose;
}

// ---- low-level drawing helpers ----
function limb(ctx, x1, y1, x2, y2, w, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawShadow(ctx, f) {
  const airH = GROUND_Y - f.y;
  const k = Math.max(0.35, 1 - airH / 500);
  ctx.fillStyle = `rgba(0,0,0,${0.35 * k})`;
  ctx.beginPath();
  ctx.ellipse(f.x, GROUND_Y + 8, 46 * k, 8 * k, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawFighterBody(ctx, f, pose, white) {
  const c = f.def.colors;
  const col = (key) => (white ? '#ffffff' : c[key]);
  const P = pose;
  // Back leg, front leg.
  limb(ctx, P.hip[0], P.hip[1], P.backKnee[0], P.backKnee[1], 13, col('pants'));
  limb(ctx, P.backKnee[0], P.backKnee[1], P.backFoot[0], P.backFoot[1], 13, col('pants'));
  limb(ctx, P.hip[0], P.hip[1], P.frontKnee[0], P.frontKnee[1], 13, col('pants'));
  limb(ctx, P.frontKnee[0], P.frontKnee[1], P.frontFoot[0], P.frontFoot[1], 13, col('pants'));
  // Boots.
  ctx.fillStyle = col('boot');
  ctx.beginPath(); ctx.ellipse(P.frontFoot[0] + 5, P.frontFoot[1] - 4, 13, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(P.backFoot[0] - 2, P.backFoot[1] - 4, 12, 7, 0, 0, Math.PI * 2); ctx.fill();
  // Torso (jacket) + belt band across the waist.
  limb(ctx, P.hip[0], P.hip[1], P.chest[0], P.chest[1], 36, col('top'));
  limb(ctx, P.hip[0] - 18, P.hip[1], P.hip[0] + 18, P.hip[1], 10, col('belt'));
  // Back arm, front arm.
  limb(ctx, P.chest[0], P.chest[1], P.backElbow[0], P.backElbow[1], 11, col('top'));
  limb(ctx, P.backElbow[0], P.backElbow[1], P.backHand[0], P.backHand[1], 11, col('skin'));
  limb(ctx, P.chest[0], P.chest[1], P.frontElbow[0], P.frontElbow[1], 11, col('top'));
  limb(ctx, P.frontElbow[0], P.frontElbow[1], P.frontHand[0], P.frontHand[1], 11, col('skin'));
  // Gloves.
  ctx.fillStyle = col('glove');
  ctx.beginPath(); ctx.arc(P.frontHand[0], P.frontHand[1], 10, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(P.backHand[0], P.backHand[1], 10, 0, Math.PI * 2); ctx.fill();
  // Head.
  ctx.fillStyle = col('skin');
  ctx.beginPath(); ctx.arc(P.head[0], P.head[1], 15, 0, Math.PI * 2); ctx.fill();
  // Eyes + brow (facing +x).
  ctx.fillStyle = white ? '#ffffff' : '#1a1a1a';
  ctx.beginPath(); ctx.arc(P.head[0] + 6, P.head[1] - 2, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(P.head[0] + 11, P.head[1] - 2, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = white ? '#ffffff' : '#1a1a1a';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(P.head[0] + 3, P.head[1] - 8); ctx.lineTo(P.head[0] + 13, P.head[1] - 7); ctx.stroke();
  return P;
}

function drawHair(ctx, f, pose, time, white) {
  const c = f.def.colors;
  const hx = pose.head[0];
  const hy = pose.head[1];
  if (f.id === 0) {
    // Ember: three flame tufts + red scarf trailing behind (-x).
    ctx.fillStyle = white ? '#ffffff' : c.hair;
    for (let i = -1; i <= 1; i += 1) {
      const bx = hx + i * 9;
      const h = 20 - Math.abs(i) * 5 + Math.sin(time * 0.006 + i) * 2;
      ctx.beginPath();
      ctx.moveTo(bx - 7, hy - 8);
      ctx.quadraticCurveTo(bx - 4, hy - 8 - h, bx + 2, hy - 10 - h * 0.7);
      ctx.quadraticCurveTo(bx + 8, hy - 8 - h * 0.4, bx + 7, hy - 8);
      ctx.closePath();
      ctx.fill();
    }
    // Scarf: band + waving tail.
    ctx.strokeStyle = white ? '#ffffff' : c.scarf;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx - 12, hy + 10);
    const wave = Math.sin(time * 0.005) * 6;
    ctx.quadraticCurveTo(hx - 34, hy + 16 + wave, hx - 52, hy + 30 + wave * 1.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx - 14, hy + 12);
    ctx.lineTo(hx + 12, hy + 12);
    ctx.stroke();
  } else {
    // Gale: topknot + yellow headband + tail.
    ctx.fillStyle = white ? '#ffffff' : c.hair;
    ctx.beginPath(); ctx.arc(hx - 2, hy - 15, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = white ? '#ffffff' : c.headband;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(hx - 14, hy - 10); ctx.lineTo(hx + 14, hy - 10); ctx.stroke();
    const wave = Math.sin(time * 0.005 + 1) * 5;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hx - 14, hy - 10);
    ctx.quadraticCurveTo(hx - 28, hy - 4 + wave, hx - 42, hy + 8 + wave);
    ctx.stroke();
  }
}

function drawDown(ctx, f, time, white) {
  const c = f.def.colors;
  const col = (key) => (white ? '#ffffff' : c[key]);
  const gy = GROUND_Y - 14;
  const dir = f.facing;
  ctx.save();
  ctx.translate(f.x, gy);
  ctx.scale(dir, 1);
  // Body lying flat, head on the ground at the facing side.
  limb(ctx, -44, 0, 30, -2, 34, col('top'));
  limb(ctx, -44, 0, -62, -4, 13, col('pants'));
  limb(ctx, -44, 0, -70, -16, 13, col('pants'));
  limb(ctx, 30, -2, 52, -14, 11, col('top'));
  limb(ctx, 30, -2, 56, 10, 11, col('skin'));
  ctx.fillStyle = col('skin');
  ctx.beginPath(); ctx.arc(64, -4, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = white ? '#ffffff' : '#1a1a1a';
  ctx.beginPath(); ctx.arc(68, -6, 2, 0, Math.PI * 2); ctx.fill();
  // Three little stars circling above the head.
  ctx.fillStyle = '#ffd23f';
  for (let i = 0; i < 3; i += 1) {
    const a = time * 0.004 + (i * Math.PI * 2) / 3;
    const sx = 64 + Math.cos(a) * 26;
    const sy = -26 + Math.sin(a) * 8;
    drawStar(ctx, sx, sy, 5);
  }
  ctx.restore();
}

function drawStar(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI * 4) / 5;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export function drawFighter(ctx, f, time) {
  drawShadow(ctx, f);
  if (f.state === 'down') {
    drawDown(ctx, f, time, false);
    if (f.flash > 0) {
      ctx.save();
      ctx.globalAlpha = 0.3;
      drawDown(ctx, f, time, true);
      ctx.restore();
    }
    return;
  }
  const pose = poseFor(f, time);
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(f.facing * 1.12, 1.12);
  drawFighterBody(ctx, f, pose, false);
  drawHair(ctx, f, pose, time, false);
  if (f.flash > 0) {
    ctx.save();
    ctx.globalAlpha = 0.3;
    drawFighterBody(ctx, f, pose, true);
    drawHair(ctx, f, pose, time, true);
    ctx.restore();
  }
  ctx.restore();
}

// ---- stage: dusk dojo ----
export function drawStage(ctx, time, embers) {
  const W = CANVAS.width;
  const H = CANVAS.height;
  // Sunset sky: purple -> red -> orange.
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, '#2a1a4a');
  sky.addColorStop(0.45, '#7a2a4a');
  sky.addColorStop(0.8, '#c85a2a');
  sky.addColorStop(1, '#e88a3a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, GROUND_Y);
  // Low sun with halo.
  const glow = ctx.createRadialGradient(640, 470, 20, 640, 470, 260);
  glow.addColorStop(0, 'rgba(255,190,90,0.85)');
  glow.addColorStop(0.5, 'rgba(255,120,50,0.35)');
  glow.addColorStop(1, 'rgba(255,120,50,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(340, 170, 600, 600);
  const sun = ctx.createRadialGradient(640, 470, 10, 640, 470, 110);
  sun.addColorStop(0, '#ffe9a8');
  sun.addColorStop(0.7, '#ffb347');
  sun.addColorStop(1, '#ff7a2a');
  ctx.fillStyle = sun;
  ctx.beginPath(); ctx.arc(640, 470, 110, 0, Math.PI * 2); ctx.fill();
  // Two mountain silhouettes.
  ctx.fillStyle = '#4a2a5e';
  ctx.beginPath();
  ctx.moveTo(0, 600);
  ctx.lineTo(0, 500); ctx.lineTo(180, 420); ctx.lineTo(340, 510); ctx.lineTo(520, 430);
  ctx.lineTo(700, 520); ctx.lineTo(900, 440); ctx.lineTo(1080, 520); ctx.lineTo(1280, 450);
  ctx.lineTo(1280, 600);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#33204a';
  ctx.beginPath();
  ctx.moveTo(0, 600);
  ctx.lineTo(0, 545); ctx.lineTo(240, 490); ctx.lineTo(470, 560); ctx.lineTo(760, 500);
  ctx.lineTo(1000, 565); ctx.lineTo(1280, 510); ctx.lineTo(1280, 600);
  ctx.closePath(); ctx.fill();
  // Torii gate (left silhouette).
  ctx.fillStyle = '#241633';
  ctx.fillRect(96, 400, 16, 200);
  ctx.fillRect(188, 400, 16, 200);
  ctx.fillRect(76, 384, 148, 14);
  ctx.fillRect(88, 414, 124, 10);
  ctx.fillRect(142, 368, 16, 18);
  // Pine tree (right silhouette).
  ctx.fillStyle = '#241633';
  ctx.fillRect(1148, 470, 14, 130);
  ctx.beginPath();
  ctx.moveTo(1155, 380); ctx.lineTo(1105, 480); ctx.lineTo(1205, 480); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1155, 420); ctx.lineTo(1115, 500); ctx.lineTo(1195, 500); ctx.closePath(); ctx.fill();
  // Wooden floor with grain lines.
  ctx.fillStyle = '#6a4a2a';
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  for (let y = GROUND_Y + 18; y < H; y += 26) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  for (let x = 90; x < W; x += 170) {
    ctx.beginPath(); ctx.moveTo(x, GROUND_Y); ctx.lineTo(x - 30, H); ctx.stroke();
  }
  // Green fighting mat.
  ctx.fillStyle = '#2a6e4a';
  ctx.fillRect(300, 566, 680, 34);
  ctx.strokeStyle = '#e8dcc0';
  ctx.lineWidth = 3;
  ctx.strokeRect(300, 566, 680, 34);
  ctx.beginPath(); ctx.moveTo(640, 566); ctx.lineTo(640, 600); ctx.stroke();
  // Paper lanterns, swaying gently.
  drawLantern(ctx, 150, 430, time);
  drawLantern(ctx, 1130, 430, time + 900);
  // Drifting embers.
  for (const e of embers) {
    const a = 0.35 + 0.4 * Math.abs(Math.sin(time * 0.002 + e.ph));
    ctx.fillStyle = `rgba(255,150,60,${a.toFixed(2)})`;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.s, 0, Math.PI * 2); ctx.fill();
  }
  // Vignette.
  const vg = ctx.createRadialGradient(640, 360, 260, 640, 360, 760);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

function drawLantern(ctx, x, y, time) {
  const sway = Math.sin(time * 0.0012) * 0.06;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway);
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 70);
  glow.addColorStop(0, 'rgba(255,190,110,0.5)');
  glow.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 70, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3a2415';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(0, -34); ctx.stroke();
  ctx.fillStyle = '#ffca7a';
  ctx.beginPath(); ctx.ellipse(0, 0, 26, 34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(180,90,30,0.7)';
  ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath(); ctx.ellipse(0, i * 12, 24 - Math.abs(i) * 3, 34, 0, 0.3, Math.PI - 0.3); ctx.stroke();
  }
  ctx.fillStyle = '#3a2415';
  ctx.fillRect(-14, -38, 28, 6);
  ctx.fillRect(-14, 32, 28, 6);
  ctx.restore();
}

// ---- fireball & particles ----
export function drawFireball(ctx, fb, time) {
  ctx.save();
  ctx.translate(fb.x, fb.y);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 46);
  glow.addColorStop(0, 'rgba(255,200,80,0.9)');
  glow.addColorStop(0.5, 'rgba(255,110,30,0.45)');
  glow.addColorStop(1, 'rgba(255,110,30,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
  // Flame tail trailing behind the direction of travel.
  const dir = fb.vx >= 0 ? -1 : 1;
  ctx.fillStyle = '#ff7a1a';
  for (let i = 0; i < 3; i += 1) {
    const wob = Math.sin(time * 0.02 + i * 2) * 4;
    ctx.beginPath();
    ctx.ellipse(dir * (14 + i * 10), wob, 12 - i * 3, 8 - i * 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.ellipse(0, 0, 21, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3c0';
  ctx.beginPath(); ctx.ellipse(0, 0, 12, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawParticles(ctx, particles) {
  for (const p of particles.list) {
    const a = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'spark') {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a + 0.5, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'dust') {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a * 0.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = a;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.stroke();
    } else if (p.kind === 'text') {
      ctx.globalAlpha = Math.min(1, a * 1.6);
      ctx.fillStyle = p.color;
      ctx.font = `900 ${p.size}px "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 4;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillText(p.text, p.x, p.y);
    }
  }
  ctx.globalAlpha = 1;
}

// ---- HUD ----
function healthBarPath(ctx, x, y, w, h, mirror) {
  ctx.beginPath();
  if (!mirror) {
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + 14, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - 14, y + h);
  } else {
    ctx.moveTo(x + 14, y + h);
    ctx.lineTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - 14, y + h);
  }
  ctx.closePath();
}

function hpColor(hp) {
  if (hp > 50) return ['#8be36a', '#3fae4a'];
  if (hp >= 25) return ['#ffd94a', '#e8a91c'];
  return ['#ff7a5a', '#d21f2b'];
}

function drawHealthBar(ctx, f, x, mirror) {
  if (f.ghostHp === undefined) f.ghostHp = f.hp;
  if (f.ghostHp > f.hp) f.ghostHp = Math.max(f.hp, f.ghostHp - 0.35);
  else f.ghostHp = f.hp;
  const y = 24;
  const w = 500;
  const h = 26;
  // Base.
  ctx.fillStyle = '#1c1226';
  healthBarPath(ctx, x, y, w, h, mirror);
  ctx.fill();
  // Damage ghost (off-white, recovers toward real hp).
  const ghostW = (w - 8) * (f.ghostHp / 100);
  ctx.save();
  healthBarPath(ctx, x, y, w, h, mirror);
  ctx.clip();
  ctx.fillStyle = '#f5eeda';
  if (!mirror) ctx.fillRect(x + 4, y + 4, ghostW, h - 8);
  else ctx.fillRect(x + w - 4 - ghostW, y + 4, ghostW, h - 8);
  // Real hp gradient.
  const [c1, c2] = hpColor(f.hp);
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  const hpW = (w - 8) * (f.hp / 100);
  if (!mirror) ctx.fillRect(x + 4, y + 4, hpW, h - 8);
  else ctx.fillRect(x + w - 4 - hpW, y + 4, hpW, h - 8);
  ctx.restore();
  // White outline.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  healthBarPath(ctx, x, y, w, h, mirror);
  ctx.stroke();
}

export function drawHUD(ctx, combat) {
  const [f1, f2] = combat.fighters;
  drawHealthBar(ctx, f1, 40, false);
  drawHealthBar(ctx, f2, 740, true);
  // Names + round pips.
  ctx.font = '700 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(f1.def.fullName, 44, 76);
  ctx.textAlign = 'right';
  ctx.fillText(f2.def.fullName, 1236, 76);
  for (let i = 0; i < 2; i += 1) {
    ctx.fillStyle = f1.roundsWon > i ? '#ffd23f' : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(52 + i * 26, 92, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = f2.roundsWon > i ? '#ffd23f' : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(1228 - i * 26, 92, 8, 0, Math.PI * 2); ctx.fill();
    ctx.stroke();
  }
  // Timer circle.
  const secs = combat.timerSeconds;
  ctx.fillStyle = secs <= 10 ? '#d21f2b' : '#1c1226';
  ctx.beginPath(); ctx.arc(640, 40, 32, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(secs), 640, 42);
  ctx.textBaseline = 'alphabetic';
  // Meter bars.
  drawMeter(ctx, f1, 40, false, combat.frame);
  drawMeter(ctx, f2, 940, true, combat.frame);
  // Combo counter.
  if (combat.combo.frames > 0 && combat.combo.count >= 2) {
    const side = combat.combo.side;
    ctx.font = '900 30px "Arial Black", sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 5;
    const label = `${combat.combo.count} HITS!`;
    if (side === 0) {
      ctx.textAlign = 'left';
      ctx.strokeText(label, 60, 170);
      ctx.fillText(label, 60, 170);
    } else {
      ctx.textAlign = 'right';
      ctx.strokeText(label, 1220, 170);
      ctx.fillText(label, 1220, 170);
    }
  }
  // First-round controls hint (first 240 frames of round 1).
  if (combat.round === 1 && combat.phase === PHASE.FIGHT && combat.phaseFrame < 240) {
    ctx.font = '700 17px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.textAlign = 'center';
    ctx.fillText('P1: A/D 移动 · W 跳 · S 防 · F 轻拳 · G 重踢 · R 必杀      P2: 方向键移动 · K 轻拳 · L 重踢 · ; 必杀', 640, 660);
  }
}

function drawMeter(ctx, f, x, mirror, frame) {
  const y = 688;
  const w = 300;
  const h = 12;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x, y, w, h);
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, '#ff9a3c');
  grad.addColorStop(1, '#ffd23f');
  ctx.fillStyle = grad;
  const mw = w * (f.meter / 100);
  if (!mirror) ctx.fillRect(x, y, mw, h);
  else ctx.fillRect(x + w - mw, y, mw, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
  if (f.meter >= 50 && frame % 30 < 18) {
    ctx.font = '900 15px sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.textAlign = mirror ? 'right' : 'left';
    ctx.fillText('必杀 READY', mirror ? x + w : x, y - 6);
  }
}

// ---- banners ----
function bannerText(ctx, text, sub, scale, y) {
  ctx.save();
  ctx.translate(640, y);
  ctx.scale(scale, scale);
  ctx.font = '900 84px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  const grad = ctx.createLinearGradient(0, -50, 0, 30);
  grad.addColorStop(0, '#ffe9a8');
  grad.addColorStop(0.55, '#ffb347');
  grad.addColorStop(1, '#ff5a1a');
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(20,8,20,0.9)';
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = grad;
  ctx.fillText(text, 0, 0);
  if (sub) {
    ctx.font = '700 22px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(20,8,20,0.9)';
    ctx.strokeText(sub, 0, 46);
    ctx.fillText(sub, 0, 46);
  }
  ctx.restore();
}

function bannerScale(phaseFrame) {
  const t = Math.min(1, phaseFrame / 12);
  return 0.6 + 0.4 * t;
}

export function drawBanner(ctx, combat) {
  const f = combat.phaseFrame;
  if (combat.phase === PHASE.INTRO) {
    bannerText(ctx, `ROUND ${combat.round}`, '先胜两局者赢 · FIRST TO 2 ROUNDS', bannerScale(f), 300);
  } else if (combat.phase === PHASE.FIGHT && f < 30) {
    bannerText(ctx, 'FIGHT!', null, bannerScale(f), 300);
  } else if (combat.phase === PHASE.END) {
    if (combat.endKind === 'ko') bannerText(ctx, 'K.O.!', null, bannerScale(f), 300);
    else if (combat.endKind === 'time') bannerText(ctx, 'TIME UP', null, bannerScale(f), 300);
    else bannerText(ctx, 'DRAW', null, bannerScale(f), 300);
  } else if (combat.phase === PHASE.OVER) {
    const w = combat.fighters[combat.winner];
    bannerText(ctx, `${w.def.name} WINS`, '按 R 再战一局 · 按 ESC 回标题', bannerScale(f), 300);
  }
}

// ---- full combat frame ----
export function renderCombat(ctx, combat, time) {
  ctx.save();
  if (combat.shake > 0) {
    const s = combat.shake;
    const dx = (combat.rng() - 0.5) * s;
    const dy = (combat.rng() - 0.5) * s;
    ctx.translate(dx, dy);
  }
  drawStage(ctx, time, combat.embers);
  for (const fb of combat.fireballs) drawFireball(ctx, fb, time);
  drawFighter(ctx, combat.fighters[0], time);
  drawFighter(ctx, combat.fighters[1], time);
  drawParticles(ctx, combat.particles);
  ctx.restore();
  drawHUD(ctx, combat);
  drawBanner(ctx, combat);
}

// ---- title screen ----
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

export const MODE_BOXES = [
  { id: 'cpu', x: 340, y: 420, w: 240, h: 84, label: '1 — VS CPU', sub: '电脑对战' },
  { id: 'versus', x: 700, y: 420, w: 240, h: 84, label: '2 — 2 PLAYERS', sub: '双人对战' },
];

export function drawTitle(ctx, f1, f2, selectedMode, time, embers = []) {
  drawStage(ctx, time, embers);
  // Dim the upper half so the title reads.
  ctx.fillStyle = 'rgba(10,6,24,0.45)';
  ctx.fillRect(0, 0, 1280, 420);
  // Fighters idle at the sides (x ~230 and ~1050), facing each other.
  drawFighter(ctx, f1, time);
  drawFighter(ctx, f2, time);
  // Big title.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '900 96px "Arial Black", sans-serif';
  const grad = ctx.createLinearGradient(0, 90, 0, 190);
  grad.addColorStop(0, '#ffe9a8');
  grad.addColorStop(0.55, '#ffb347');
  grad.addColorStop(1, '#ff5a1a');
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(20,8,20,0.9)';
  ctx.strokeText('EMBER CLASH', 640, 180);
  ctx.fillStyle = grad;
  ctx.fillText('EMBER CLASH', 640, 180);
  ctx.font = '700 26px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('烈焰对决 · 双人对战格斗 · TWO-PLAYER FIGHTING', 640, 232);
  ctx.restore();
  // Mode boxes.
  for (const box of MODE_BOXES) {
    const sel = selectedMode === box.id;
    ctx.fillStyle = sel ? 'rgba(255,150,50,0.9)' : 'rgba(20,10,30,0.75)';
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeStyle = sel ? '#ffd23f' : '#ffffff';
    ctx.lineWidth = sel ? 4 : 2;
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 26px "Arial Black", sans-serif';
    ctx.fillText(box.label, box.x + box.w / 2, box.y + 38);
    ctx.font = '700 18px sans-serif';
    ctx.fillText(box.sub, box.x + box.w / 2, box.y + 66);
  }
  // Instructions + footnote.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '700 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('P1 Ember：A/D 移动 · W 跳 · S 防 · F 轻拳 · G 重踢 · R 必杀', 640, 556);
  ctx.fillText('P2 Gale：←/→ 移动 · ↑ 跳 · ↓ 防 · K 轻拳 · L 重踢 · ; 必杀', 640, 586);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '400 16px sans-serif';
  ctx.fillText('鼠标点击或按 1/2 选择模式 · 回车开始 · 本地双人 · 无需联网', 640, 624);
}
