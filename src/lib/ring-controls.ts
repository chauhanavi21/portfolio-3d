import { projects } from '../data';
import { frontIndex, goto, picker, ring, STEP } from './ring';
import { reduceMotion } from './scroll';

interface Gesture {
  id: number;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  axis: 'x' | 'y' | null;
  dragging: boolean;
  velocity: number;
}

/** Horizontal gestures rotate the scene. Vertical gestures keep their normal page scroll. */
export function bindRingControls(layer: HTMLElement, openProject: (slug: string) => void) {
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let gesture: Gesture | null = null;

  const clearGesture = () => {
    gesture = null;
    ring.dragging = false;
    layer.classList.remove('grabbing');
  };

  const cancel = () => {
    const wasDragging = gesture?.dragging;
    clearGesture();
    if (wasDragging) ring.snap = true;
  };

  layer.addEventListener('pointerdown', event => {
    if (gesture || (event.pointerType === 'mouse' && event.button !== 0)) return;
    gesture = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastTime: performance.now(),
      axis: null,
      dragging: false,
      velocity: 0,
    };
    ring.target = null;
    ring.snap = false;
    ring.vel = 0;
  }, options);

  layer.addEventListener('pointermove', event => {
    if (!gesture) {
      if (event.pointerType !== 'mouse') return;
      ring.hover = picker.pick(event.clientX, event.clientY) !== -1;
      layer.style.cursor = ring.hover ? 'pointer' : '';
      return;
    }
    if (event.pointerId !== gesture.id) return;

    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (!gesture.axis && Math.hypot(dx, dy) > 8) {
      gesture.axis = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'x' : 'y';
    }
    if (gesture.axis !== 'x') return;

    if (!gesture.dragging) {
      gesture.dragging = true;
      ring.dragging = true;
      ring.touched = true;
      layer.setPointerCapture(event.pointerId);
      layer.classList.add('grabbing');
    }
    const now = performance.now();
    const elapsed = Math.max(1, now - gesture.lastTime) / 1000;
    const pixelsPerCard = Math.max(150, Math.min(innerWidth * 0.22, 300));
    const rotation = -(event.clientX - gesture.lastX) * STEP / pixelsPerCard;
    ring.rot += rotation;
    gesture.velocity = gesture.velocity * 0.6 + (rotation / elapsed) * 0.4;
    gesture.lastX = event.clientX;
    gesture.lastTime = now;
  }, options);

  layer.addEventListener('pointerup', event => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const { axis, dragging, velocity } = gesture;
    clearGesture();
    if (dragging) {
      if (reduceMotion()) {
        goto(frontIndex(), { animate: false });
      } else {
        ring.vel = Math.max(-9, Math.min(9, velocity));
        ring.snap = true;
      }
      return;
    }
    if (axis === 'y') return;
    const index = picker.pick(event.clientX, event.clientY);
    if (index === -1) return;
    if (index === frontIndex()) openProject(projects[index].slug);
    else goto(index, { animate: !reduceMotion() });
  }, options);

  layer.addEventListener('pointercancel', event => {
    if (event.pointerId === gesture?.id) cancel();
  }, options);
  layer.addEventListener('lostpointercapture', event => {
    if (event.pointerId === gesture?.id) cancel();
  }, options);
  layer.addEventListener('pointerleave', event => {
    ring.hover = false;
    if (gesture && event.pointerId === gesture.id && !gesture.dragging) cancel();
  }, options);

  layer.addEventListener('wheel', event => {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.4) return;
    event.preventDefault();
    ring.touched = true;
    ring.target = null;
    ring.rot += event.deltaX * 0.0016;
    ring.vel = 0;
    ring.snap = true;
  }, { ...options, passive: false });

  return () => {
    listeners.abort();
    cancel();
    ring.hover = false;
  };
}
