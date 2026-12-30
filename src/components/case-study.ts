import type { AnimationCallbackEvent } from '@angular/core';
import { Component, computed, effect, ElementRef, inject, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { projects } from '../data';
import { reduceMotion, startScroll, stopScroll } from '../lib/scroll';
import { PortfolioState } from '../store';
import { Tilt } from './tilt';

const easing = 'cubic-bezier(.22, 1, .36, 1)';
const full = { top: '0px', left: '0px', width: '100vw', height: '100dvh', borderRadius: '0px' };

@Component({
  selector: 'portfolio-case-study',
  imports: [NgTemplateOutlet, Tilt],
  templateUrl: './case-study.html',
  host: { '(window:keydown)': 'key($event)' },
})
export class CaseStudy {
  protected readonly state = inject(PortfolioState);
  protected readonly project = computed(() => projects.find(item => item.slug === this.state.open()));
  protected readonly wide = computed(() => this.project()?.image.shots.filter(image => !image.portrait) ?? []);
  protected readonly tall = computed(() => {
    const images = this.project()?.image;
    return images ? [...images.shots.filter(image => image.portrait), ...(images.phone ? [images.phone] : [])] : [];
  });
  protected readonly previous = computed(() => this.neighbor(-1));
  protected readonly next = computed(() => this.neighbor(1));
  private readonly opened = computed(() => Boolean(this.state.open()));
  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly shell = viewChild<ElementRef<HTMLElement>>('shell');
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  constructor() {
    effect(cleanup => {
      if (!this.opened()) return;
      const opener = this.state.opener;
      document.body.classList.add('locked');
      stopScroll();
      const frame = requestAnimationFrame(() => this.closeButton()?.nativeElement.focus({ preventScroll: true }));

      cleanup(() => {
        cancelAnimationFrame(frame);
        document.body.classList.remove('locked');
        startScroll();
        requestAnimationFrame(() => {
          if (!this.state.open()) opener?.focus({ preventScroll: true });
        });
      });
    });

    effect(() => {
      const project = this.project();
      if (project) this.scroller()?.nativeElement.scrollTo({ top: 0 });
    });
  }

  protected key(event: KeyboardEvent) {
    if (!this.opened()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.state.closeProject();
      return;
    }
    if (event.key !== 'Tab') return;

    const dialog = this.shell()?.nativeElement;
    const focusable = [...(dialog?.querySelectorAll<HTMLElement>('button, a[href]') ?? [])];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    const outside = !dialog?.contains(active);
    if (event.shiftKey && (outside || active === first)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (outside || active === last)) {
      event.preventDefault();
      first.focus();
    }
  }

  protected transition(event: AnimationCallbackEvent, closing: boolean) {
    const origin = this.state.rect();
    if (!origin || reduceMotion()) {
      event.animationComplete();
      return;
    }
    const target = event.target as HTMLElement;
    if (closing) target.inert = true;
    const fromCard = {
      top: origin.top + 'px',
      left: origin.left + 'px',
      width: origin.width + 'px',
      height: origin.height + 'px',
      borderRadius: '22px',
    };
    const animation = target.animate(closing ? [full, fromCard] : [fromCard, full], {
      duration: closing ? 500 : 650,
      easing,
      fill: 'both',
    });
    void animation.finished.then(() => {
      event.animationComplete();
      animation.cancel();
    }, () => event.animationComplete());
  }

  private neighbor(direction: number) {
    const index = this.project()?.index ?? 0;
    return projects[(index + direction + projects.length) % projects.length];
  }
}
