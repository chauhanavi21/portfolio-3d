import { projects } from '../data';

export const N = projects.length;
export const STEP = (Math.PI * 2) / N;
const TAU = Math.PI * 2;
export const mod = (a: number, n: number) => ((a % n) + n) % n;

/*
 * The DOM controls and WebGL loop share the ring position. Angular receives a new focus index only when the front card changes.
 */
export const ring = {
  rot: 0,        // current angle in radians
  vel: 0,        // radians per second, from a flick
  target: null as number | null,  // angle we are easing towards (a button press or a settle)
  dragging: false,
  snap: false,   // settle on the nearest card once a flick slows down
  touched: false,// the visitor has interacted: stop the idle spin for good
  hover: false,
  scroll: 0,     // 0..1 progress through the hero, drives the camera
};

// Raycast helper, installed by the scene once it exists. Returns the card index under a screen point, or -1.
export const picker: { pick(x: number, y: number): number } = { pick: () => -1 };

export function goto(i: number, { animate = true } = {}) {
  const d = mod(i * STEP - ring.rot + Math.PI, TAU) - Math.PI; // the short way round
  if (!animate) ring.rot += d;
  ring.target = animate ? ring.rot + d : null;
  ring.vel = 0;
  ring.snap = false;
  ring.touched = true;
}
export const frontIndex = () => mod(Math.round(ring.rot / STEP), N);
export const nudge = (dir: number, options?: { animate?: boolean }) => goto(mod(frontIndex() + dir, N), options);

export function updateRing(dt: number, reduced: boolean) {
  if (ring.dragging) return;

  if (ring.target != null) {
    ring.rot += (ring.target - ring.rot) * (1 - Math.exp(-7 * dt));
    if (Math.abs(ring.target - ring.rot) < 0.0005) { ring.rot = ring.target; ring.target = null; }
    return;
  }

  if (Math.abs(ring.vel) > 0.9) { // coast after a flick
    ring.rot += ring.vel * dt;
    ring.vel *= Math.exp(-3 * dt);
    return;
  }

  if (ring.snap) { // slowed down (or released without a flick): ease onto the nearest card
    ring.target = Math.round((ring.rot + ring.vel * 0.3) / STEP) * STEP;
    ring.vel = 0;
    ring.snap = false;
    return;
  }

  if (!reduced && !ring.touched && !ring.hover && ring.scroll < 0.3) ring.rot += 0.085 * dt; // gentle idle spin until the first touch
}
