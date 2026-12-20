// Springs: the motion behind Neo's island. A spring is described the way Apple describes them (WWDC23
// "Animate with springs"): how long it takes to settle, and how much it bounces (0 none, 0.3 lively).
// It is solved exactly rather than stepped, so it looks the same at any frame rate, and when its
// target changes mid-flight it keeps its speed, so an interrupted morph bends instead of jumping.
const TAU = Math.PI * 2;

// duration (seconds) and bounce (-1 to 1) to stiffness and damping, mass 1, as SwiftUI defines them
export function springFrom({ duration = 0.45, bounce = 0 } = {}) {
  const k = (TAU / duration) ** 2;
  const c = bounce >= 0 ? (2 * TAU * (1 - bounce)) / duration : (2 * TAU) / (duration * (1 + bounce));
  return { k, c };
}

export class Spring {
  constructor(value = 0, opts) {
    this.target = value;
    this.x0 = 0; // where it started, relative to the target
    this.v0 = 0;
    this.t0 = 0;
    this.configure(opts);
  }
  configure(opts) {
    const { k, c } = springFrom(opts);
    this.w0 = Math.sqrt(k);
    this.zeta = c / (2 * this.w0);
  }
  // displacement from the target and velocity, t seconds after the last change
  _at(t) {
    const { w0, x0: A, v0 } = this;
    // a bounce of 0 lands a hair either side of 1 in floating point; both formulas blow up there
    const zeta = Math.abs(this.zeta - 1) < 1e-6 ? 1 : this.zeta;
    if (zeta < 1) {
      const a = zeta * w0, wd = w0 * Math.sqrt(1 - zeta * zeta), B = (v0 + a * A) / wd;
      const e = Math.exp(-a * t), cos = Math.cos(wd * t), sin = Math.sin(wd * t);
      return [e * (A * cos + B * sin), e * ((B * wd - a * A) * cos - (A * wd + a * B) * sin)];
    }
    if (zeta === 1) {
      const B = v0 + w0 * A, e = Math.exp(-w0 * t);
      return [e * (A + B * t), e * (v0 - w0 * B * t)];
    }
    const s = Math.sqrt(zeta * zeta - 1), r1 = -w0 * (zeta - s), r2 = -w0 * (zeta + s);
    const C2 = (v0 - r1 * A) / (r2 - r1), C1 = A - C2, e1 = Math.exp(r1 * t), e2 = Math.exp(r2 * t);
    return [C1 * e1 + C2 * e2, r1 * C1 * e1 + r2 * C2 * e2];
  }
  value(now) { return this.target + this._at(Math.max(0, now - this.t0))[0]; }
  velocity(now) { return this._at(Math.max(0, now - this.t0))[1]; }
  // aim somewhere new from wherever it is now, keeping its speed; opts may change the feel
  to(target, now, opts) {
    const [x, v] = this._at(Math.max(0, now - this.t0));
    const at = this.target + x;
    if (opts) this.configure(opts);
    this.target = target;
    this.x0 = at - target;
    this.v0 = v;
    this.t0 = now;
  }
  jump(value, now) { this.target = value; this.x0 = 0; this.v0 = 0; this.t0 = now; }
  settled(now, eps = 0.01) {
    const [x, v] = this._at(Math.max(0, now - this.t0));
    return Math.abs(x) < eps && Math.abs(v) < eps * 10;
  }
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// A set of named springs that draw together: motion.to({ w: 300, h: 80 }, { duration: 0.5, bounce: 0.2 })
// and onFrame(values) runs every frame until everything has settled.
export class Motion {
  constructor(values, onFrame, opts = { duration: 0.45, bounce: 0.15 }) {
    this.onFrame = onFrame;
    this.springs = {};
    for (const [k, v] of Object.entries(values)) this.springs[k] = new Spring(v, opts);
    this.raf = 0;
    this.eps = {}; // per key: how close counts as there (px values settle at 0.01, small ratios finer)
  }
  get values() {
    const now = performance.now() / 1000, out = {};
    for (const [k, s] of Object.entries(this.springs)) out[k] = s.value(now);
    return out;
  }
  to(targets, opts) {
    const now = performance.now() / 1000;
    for (const [k, v] of Object.entries(targets)) {
      if (!this.springs[k]) this.springs[k] = new Spring(v, opts);
      if (calm()) this.springs[k].jump(v, now);
      else this.springs[k].to(v, now, opts);
    }
    this._kick();
  }
  set(values) {
    const now = performance.now() / 1000;
    for (const [k, v] of Object.entries(values)) (this.springs[k] ||= new Spring(v)).jump(v, now);
    this._kick();
  }
  _kick() { if (!this.raf) this.raf = requestAnimationFrame(() => this._frame()); }
  _frame() {
    this.raf = 0;
    const now = performance.now() / 1000;
    const out = {};
    let moving = false;
    for (const [k, s] of Object.entries(this.springs)) {
      out[k] = s.value(now);
      if (!s.settled(now, this.eps[k] ?? 0.01)) moving = true;
      else out[k] = s.target;
    }
    this.onFrame(out);
    if (moving) this._kick();
  }
}
