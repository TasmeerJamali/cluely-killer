// Neo's face: two glowing eyes, and a small mouth only while Neo talks. The island is Neo's head, so
// the eyes carry everything: they blink at uneven intervals (sometimes twice), glance about and jump
// rather than drift (real eyes jump), widen as you talk and blink just after you pause, look up and
// away to think and tilt the head when the thinking runs long, open a mouth that keeps time with
// Neo's own voice, curve into a smile when something is done, droop when Neo dozes, and turn amber
// when it needs you. Each shape is a spring (spring.js), so a change of mood is a movement, never a
// swap. Idle costs nothing: frames run only while something moves.
import { Motion, Spring } from "./spring.js";

const NS = "http://www.w3.org/2000/svg";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// The look of each mood, in face units (the face is 48 wide, 24 tall, centred on 0,0).
// w, h: each eye; r: its corner; smile: how far a circle cuts up into it from below (1 = a happy arc);
// lid: how far the top lid comes down (sleepy); gap: half the distance between the eyes;
// glow: how much light the eyes throw; spread: how much the voice moves them; mouth: shown or not.
const MOODS = {
  idle:      { w: 6.4, h: 10.2, r: 3.2, smile: 0,    lid: 0,    gap: 7.2, glow: 0.35, spread: 0,   mouth: 0 },
  listening: { w: 7.4, h: 12.4, r: 3.7, smile: 0,    lid: 0,    gap: 7.8, glow: 0.85, spread: 1,   mouth: 0 },
  thinking:  { w: 6.6, h: 7.4,  r: 3.0, smile: 0,    lid: 0.18, gap: 7.0, glow: 0.45, spread: 0,   mouth: 0 },
  working:   { w: 6.6, h: 8.6,  r: 3.1, smile: 0,    lid: 0.08, gap: 7.0, glow: 0.5,  spread: 0,   mouth: 0 },
  talking:   { w: 6.8, h: 8.8,  r: 3.3, smile: 0.3,  lid: 0,    gap: 7.4, glow: 0.6,  spread: 0.7, mouth: 1 },
  happy:     { w: 7.2, h: 8.4,  r: 3.6, smile: 1,    lid: 0,    gap: 7.4, glow: 0.7,  spread: 0,   mouth: 0 },
  needs:     { w: 7.6, h: 12.8, r: 3.8, smile: 0,    lid: 0,    gap: 7.8, glow: 0.8,  spread: 0,   mouth: 0 },
  asking:    { w: 7.2, h: 11.6, r: 3.6, smile: 0.12, lid: 0,    gap: 7.6, glow: 0.6,  spread: 0,   mouth: 0 },
  watching:  { w: 7.0, h: 11.0, r: 3.5, smile: 0,    lid: 0,    gap: 7.4, glow: 0.6,  spread: 0,   mouth: 0 },
  meeting:   { w: 7.0, h: 9.2,  r: 3.4, smile: 0,    lid: 0.2,  gap: 7.4, glow: 0.5,  spread: 0,   mouth: 0 }, // narrowed: taking it in
  focus:     { w: 6.8, h: 9.8,  r: 3.4, smile: 0,    lid: 0.12, gap: 7.3, glow: 0.5,  spread: 0,   mouth: 0 }, // focus mode: calm, keeping an eye on the work
  dozing:    { w: 6.8, h: 9.6,  r: 3.2, smile: 0,    lid: 0.78, gap: 7.2, glow: 0.12, spread: 0,   mouth: 0 },
};
const TINT = { needs: "var(--face-ask, #f2b84b)", asking: "var(--face-calm, #a9c7fa)", watching: "var(--face-rec, #ff8f86)" };
const GLOW = { focus: "var(--face-go, #5fd08f)", listening: "var(--face-go, #5fd08f)", talking: "var(--face-go, #5fd08f)", needs: "var(--face-ask, #f2b84b)", asking: "var(--face-calm, #8ab4f8)", watching: "var(--face-rec, #ff6a5f)", meeting: "var(--face-rec, #ff6a5f)" };
// How the voice is followed (seconds to close most of the gap): a mouth keeps time with syllables,
// eyes that listen respond to the swell of a phrase, not to every syllable.
const FOLLOW = { talking: [0.025, 0.09], listening: [0.12, 0.4] };
let faces = 0;

// one eye: a rounded rectangle whose top can be cut by a lid (the smile is a mask, see _draw)
function roundRect(cx, cy, w, h, r, lid = 0) {
  const top = cy - h / 2 + lid * h, bot = cy + h / 2;
  const hh = Math.max(0.6, bot - top);
  const rr = Math.max(0.3, Math.min(r, w / 2, hh / 2));
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const f = (n) => n.toFixed(2);
  return `M${f(x0)} ${f(top + rr)}A${f(rr)} ${f(rr)} 0 0 1 ${f(x0 + rr)} ${f(top)}H${f(x1 - rr)}A${f(rr)} ${f(rr)} 0 0 1 ${f(x1)} ${f(top + rr)}`
    + `V${f(bot - rr)}A${f(rr)} ${f(rr)} 0 0 1 ${f(x1 - rr)} ${f(bot)}H${f(x0 + rr)}`
    + `A${f(rr)} ${f(rr)} 0 0 1 ${f(x0)} ${f(bot - rr)}Z`;
}
const node = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

export class Face {
  // host: an element to draw into (it sets the size); opts.blink / opts.glance: false for photos
  constructor(host, opts = {}) {
    this.host = host;
    this.opts = { blink: true, glance: true, ...opts };
    this.svg = node("svg", { viewBox: "-24 -12 48 24", "aria-hidden": "true" });
    this.svg.classList.add("face");
    this.g = node("g");
    this.g.classList.add("face-eyes");
    this.left = node("path");
    this.right = node("path");
    this.mouth = node("path");
    // the smile: a dark circle in each eye's mask that rises from below and leaves an arc. The mask's
    // region must be given: by default it is a box round the viewport, not the eyes, and clips them.
    const defs = node("defs");
    const id = `face${++faces}`;
    this.cuts = ["l", "r"].map((side) => {
      const mask = node("mask", { id: `${id}${side}`, maskUnits: "userSpaceOnUse", x: -30, y: -20, width: 60, height: 40 });
      const cut = node("circle", { fill: "#000" });
      mask.append(node("rect", { x: -30, y: -20, width: 60, height: 40, fill: "#fff" }), cut);
      defs.append(mask);
      return cut;
    });
    this.left.setAttribute("mask", `url(#${id}l)`);
    this.right.setAttribute("mask", `url(#${id}r)`);
    this.g.append(this.left, this.right, this.mouth);
    this.svg.append(defs, this.g);
    host.append(this.svg);
    this.mood = "idle";
    this.level = 0;      // the voice, smoothed
    this.rawLevel = 0;
    this.lastT = 0;
    this.blinkAt = -1;   // when the current blink started (ms), -1 when not blinking
    this.double = false;
    this.loud = 0;       // listening: how long the voice has been up, to blink once it stops
    this.motion = new Motion({ ...MOODS.idle, gx: 0, gy: 0, tilt: 0 }, () => this._draw(), { duration: 0.42, bounce: 0.2 });
    this.motion.eps = { tilt: 0.05, mouth: 0.002 };
    // gaze jumps (a saccade takes about 40 ms in people; a touch slower reads better at this size)
    this.gaze = { x: new Spring(0, { duration: 0.11, bounce: 0 }), y: new Spring(0, { duration: 0.11, bounce: 0 }) };
    this.raf = 0;
    this._draw();
    this._scheduleBlink();
    this._scheduleGlance();
  }

  setMood(mood) {
    if (!MOODS[mood] || mood === this.mood) return;
    const was = this.mood;
    this.mood = mood;
    clearTimeout(this.ponderTimer);
    this.motion.to({ ...MOODS[mood], tilt: 0 }, mood === "happy" || mood === "needs" ? { duration: 0.5, bounce: 0.35 } : { duration: 0.42, bounce: 0.2 });
    this.svg.style.setProperty("--eye", TINT[mood] || "var(--face-eye, #f4f1ea)");
    this.svg.style.setProperty("--glow", GLOW[mood] || "var(--face-eye, #f4f1ea)");
    if (mood === "thinking" || mood === "working") {
      this._glance(true);
      // a long think tilts the head, so the wait looks like pondering rather than a hang
      this.ponderTimer = setTimeout(() => {
        if (this.mood === "thinking" || this.mood === "working") this.motion.to({ tilt: Math.random() < 0.5 ? -9 : 9 }, { duration: 0.6, bounce: 0.1 });
      }, 4000);
    } else if (was === "thinking" || was === "working" || mood === "talking" || mood === "listening") this.look(0, 0);
    this._kick();
  }

  // 0 to 1: how loud the voice is right now (yours while listening, Neo's while talking)
  setLevel(level) {
    this.rawLevel = Math.max(0, Math.min(1, Number(level) || 0));
    this._kick();
  }

  // where to look, -1 to 1 each way (the eyes move a little, not the whole face)
  look(x, y) {
    const now = performance.now() / 1000;
    this.gaze.x.to(Math.max(-1, Math.min(1, x)), now);
    this.gaze.y.to(Math.max(-1, Math.min(1, y)), now);
    this._kick();
  }

  blink(double = false) {
    if (calm() || this.mood === "dozing" || this.blinkAt >= 0) return;
    this.blinkAt = performance.now();
    this.double = double;
    this._kick();
  }

  destroy() {
    clearTimeout(this.blinkTimer);
    clearTimeout(this.glanceTimer);
    clearTimeout(this.ponderTimer);
    cancelAnimationFrame(this.raf);
    this.svg.remove();
  }

  // ---------- life ----------
  // People blink every few seconds, unevenly; about one in eight is a double.
  _scheduleBlink() {
    if (!this.opts.blink) return;
    clearTimeout(this.blinkTimer);
    const wait = this.mood === "listening" ? 4000 + Math.random() * 4000 : 2500 + Math.random() * 4500;
    this.blinkTimer = setTimeout(() => { this.blink(Math.random() < 0.12); this._scheduleBlink(); }, wait);
  }
  // Eyes at rest still move: a small jump somewhere every few seconds. Thinking looks up and away,
  // more often, and dwells there.
  _scheduleGlance() {
    if (!this.opts.glance) return;
    clearTimeout(this.glanceTimer);
    const thinking = this.mood === "thinking" || this.mood === "working";
    const wait = thinking ? 700 + Math.random() * 800 : this.mood === "meeting" || this.mood === "focus" ? 2500 + Math.random() * 3500 : 1500 + Math.random() * 2500;
    this.glanceTimer = setTimeout(() => { this._glance(thinking); this._scheduleGlance(); }, wait);
  }
  _glance(thinking) {
    if (calm() || this.mood === "dozing") return;
    if (thinking) this.look((Math.random() < 0.6 ? -1 : 1) * (0.45 + Math.random() * 0.5), -0.5 - Math.random() * 0.45);
    else if (this.mood === "meeting" || this.mood === "focus") this.look((Math.random() * 2 - 1) * 0.45, 0.35 + Math.random() * 0.3); // down, at the meeting under the island
    else if (this.mood === "listening" || this.mood === "talking" || this.mood === "needs" || this.mood === "asking") this.look(0, 0);
    else this.look(Math.random() < 0.45 ? 0 : (Math.random() * 2 - 1) * 0.7, (Math.random() * 2 - 1) * 0.25);
  }

  // ---------- drawing ----------
  _kick() { if (!this.raf) this.raf = requestAnimationFrame((t) => this._frame(t)); }
  _frame(t) {
    this.raf = 0;
    const dt = Math.min(0.1, this.lastT ? (t - this.lastT) / 1000 : 1 / 60);
    this.lastT = t;
    // follow the voice by time, not by frames, so it feels the same at 30 or 144 frames a second
    const [up, down] = FOLLOW[this.mood] || FOLLOW.talking;
    const tau = this.rawLevel > this.level ? up : down;
    this.level += (this.rawLevel - this.level) * (1 - Math.exp(-dt / tau));
    if (this.level < 0.002 && this.rawLevel === 0) this.level = 0;
    // listening: a blink a moment after you stop talking, the way a listener does
    if (this.mood === "listening") {
      if (this.level > 0.25) this.loud += dt;
      else if (this.loud > 0.5 && this.level < 0.08) { this.loud = 0; setTimeout(() => this.blink(), 150 + Math.random() * 250); }
    }
    this._draw(t);
    const now = t / 1000;
    const moving = this.level > 0 || this.rawLevel > 0 || this.blinkAt >= 0 || !this.gaze.x.settled(now, 0.002) || !this.gaze.y.settled(now, 0.002);
    if (moving) this._kick();
    else this.lastT = 0;
  }
  // how open the eyes are during a blink: shut in 60 ms, open in 90 ms; a double blink does it twice
  _openness(t) {
    if (this.blinkAt < 0) return 1;
    const dt = t - this.blinkAt, one = 150;
    const total = this.double ? one * 2 + 40 : one;
    if (dt >= total) { this.blinkAt = -1; return 1; }
    const d = this.double && dt > one + 40 ? dt - one - 40 : this.double && dt > one ? -1 : dt;
    if (d < 0) return 1;
    if (d < 60) return 1 - (d / 60) ** 2 * 0.92;
    return 0.08 + 0.92 * (1 - (1 - (d - 60) / 90) ** 3);
  }
  _draw(t = performance.now()) {
    const v = this.motion.values;
    const now = t / 1000;
    const open = this._openness(t);
    const lv = this.level * (MOODS[this.mood]?.spread || 0);
    // listening: the eyes widen with your voice; talking: they lift a little on Neo's own stresses
    const grow = this.mood === "listening" ? lv * 0.2 : lv * 0.08;
    const h = v.h * open * (1 + grow);
    const w = v.w * (1 + grow * 0.35);
    const gx = this.gaze.x.value(now) * 2.4, gy = this.gaze.y.value(now) * 1.6 - (this.mood === "talking" ? lv * 0.8 + 1.6 * v.mouth : 0);
    // when the eyes look sideways, the far eye is a touch smaller: a hint of a turning head
    const near = 1 + this.gaze.x.value(now) * 0.05;
    [[-v.gap + gx, 2 - near], [v.gap + gx, near]].forEach(([cx, k], i) => {
      const ew = w * k, eh = h * k;
      (i ? this.right : this.left).setAttribute("d", roundRect(cx, gy, ew, eh, v.r, v.lid));
      // the cutting circle: wider than the eye, its top rising to 30% below the eye's top at a full smile
      const cr = ew * 1.05, top = gy - eh / 2;
      const cy = top + eh + cr - Math.max(0, v.smile) * eh * 0.7;
      this.cuts[i].setAttribute("cx", cx.toFixed(2));
      this.cuts[i].setAttribute("cy", cy.toFixed(2));
      this.cuts[i].setAttribute("r", cr.toFixed(2));
    });
    // the mouth: only while talking; a short rounded line that opens with the voice
    if (v.mouth > 0.01) {
      const say = this.mood === "talking" ? this.level : 0;
      const mw = (4.6 + say * 1.8) * v.mouth, mh = (0.9 + say * 3.6) * v.mouth;
      this.mouth.setAttribute("d", roundRect(gx * 0.6, gy + 7.6 + mh / 2, mw, mh, mh / 2));
    } else this.mouth.setAttribute("d", "");
    this.g.setAttribute("transform", Math.abs(v.tilt) > 0.05 ? `rotate(${v.tilt.toFixed(2)})` : "");
    this.svg.style.setProperty("--glow-amount", String(Math.min(1, v.glow + lv * 0.5)));
  }
}
