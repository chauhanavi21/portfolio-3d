import Lenis from 'lenis';

let lenis: Lenis | null = null;
let frame = 0;

export function reduceMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function initScroll() {
  if (reduceMotion()) return () => {};
  const instance = new Lenis({ lerp: 0.09, wheelMultiplier: 0.95 });
  lenis = instance;
  const render = (time: number) => {
    instance.raf(time);
    frame = requestAnimationFrame(render);
  };
  frame = requestAnimationFrame(render);
  return () => {
    cancelAnimationFrame(frame);
    instance.destroy();
    lenis = null;
  };
}

export function scrollToSel(selector: string) {
  const target = document.querySelector<HTMLElement>(selector);
  if (!target) return;
  if (lenis) lenis.scrollTo(target, { offset: -56, duration: 1.4 });
  else target.scrollIntoView();
}

export const stopScroll = () => lenis?.stop();
export const startScroll = () => lenis?.start();
