import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

@Directive({
  selector: '[portfolioReveal]',
  host: { class: 'rv', '[style.--d]': "delay() + 's'" },
})
export class Reveal {
  readonly delay = input(0, { alias: 'portfolioReveal' });

  constructor() {
    const element = inject(ElementRef<HTMLElement>).nativeElement;
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      if (!('IntersectionObserver' in window)) {
        element.classList.add('in');
        return;
      }

      const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        element.classList.add('in');
        observer.disconnect();
      }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
      observer.observe(element);
      destroy.onDestroy(() => observer.disconnect());
    });
  }
}
