import { DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';
import { reduceMotion } from '../lib/scroll';

@Directive({
  selector: '[portfolioTilt]',
  host: { '(pointermove)': 'move($event)', '(pointerleave)': 'reset()' },
})
export class Tilt {
  readonly kind = input<'card' | 'image'>('image', { alias: 'portfolioTilt' });
  private readonly element = inject(ElementRef<HTMLElement>).nativeElement;
  private frame = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  move(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || reduceMotion()) return;
    const rect = this.element.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      this.element.style.transform = this.kind() === 'card'
        ? `perspective(1000px) rotateY(${x * 11}deg) rotateX(${-y * 9}deg) translateY(-6px)`
        : `perspective(900px) rotateY(${x * 5}deg) rotateX(${-y * 5}deg)`;
    });
  }

  reset() {
    cancelAnimationFrame(this.frame);
    this.element.style.transform = '';
  }
}
