// Ember Clash — particles: hit sparks, block sparks, dust, embers,
// damage numbers, shockwave rings. Pure data: no DOM, no canvas here;
// render.js draws them.

export class Particles {
  constructor(rng) {
    this.rng = rng || Math.random;
    this.list = [];
  }

  get length() {
    return this.list.length;
  }

  hitSparks(x, y, color, rng) {
    const r = rng || this.rng;
    for (let i = 0; i < 10; i += 1) {
      const a = r() * Math.PI * 2;
      const sp = 2 + r() * 5;
      this.list.push({
        kind: 'spark', x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
        life: 14 + Math.floor(r() * 10), maxLife: 24,
        size: 2 + r() * 3, color,
      });
    }
  }

  blockSparks(x, y, rng) {
    const r = rng || this.rng;
    for (let i = 0; i < 8; i += 1) {
      const a = r() * Math.PI * 2;
      const sp = 1.5 + r() * 3.5;
      this.list.push({
        kind: 'spark', x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
        life: 10 + Math.floor(r() * 8), maxLife: 18,
        size: 2 + r() * 2, color: '#7ec8ff',
      });
    }
  }

  dust(x, y, n, rng) {
    const r = rng || this.rng;
    for (let i = 0; i < n; i += 1) {
      this.list.push({
        kind: 'dust', x: x + (r() - 0.5) * 36, y: y - r() * 4,
        vx: (r() - 0.5) * 2.4, vy: -0.4 - r() * 0.8,
        life: 16 + Math.floor(r() * 10), maxLife: 26,
        size: 3 + r() * 4, color: '#c9a98a',
      });
    }
  }

  damageNumber(x, y, amount) {
    this.list.push({
      kind: 'text', x, y, vx: 0, vy: -1.1,
      life: 42, maxLife: 42, size: 22,
      color: '#ffffff', text: `-${amount}`,
    });
  }

  ring(x, y) {
    this.list.push({
      kind: 'ring', x, y, vx: 0, vy: 0,
      life: 12, maxLife: 12, size: 8,
      color: 'rgba(255,255,255,0.85)',
    });
  }

  update() {
    for (let i = this.list.length - 1; i >= 0; i -= 1) {
      const p = this.list[i];
      p.life -= 1;
      p.x += p.vx;
      p.y += p.vy;
      if (p.kind === 'spark') p.vy += 0.25;
      if (p.kind === 'dust') { p.vx *= 0.92; p.vy *= 0.92; }
      if (p.kind === 'ring') p.size += 5;
      if (p.life <= 0) this.list.splice(i, 1);
    }
  }
}
