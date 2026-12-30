import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { profile, projects } from '../data';
import { bindRingControls } from '../lib/ring-controls';
import { frontIndex, nudge, N } from '../lib/ring';
import { reduceMotion, scrollToSel } from '../lib/scroll';
import { PortfolioState } from '../store';

@Component({
  selector: 'header[portfolioHero]',
  imports: [NgTemplateOutlet],
  templateUrl: './hero.html',
  host: { class: 'hero', id: 'top', '[style.--a]': 'project().accent', '(window:keydown)': 'key($event)' },
})
export class Hero {
  readonly interactive = input(false);
  readonly visible = input(false);
  protected readonly state = inject(PortfolioState);
  protected readonly project = computed(() => projects[this.state.focus()]);
  protected readonly profile = profile;
  protected readonly total = String(N).padStart(2, '0');
  protected readonly current = computed(() => String(this.state.focus() + 1).padStart(2, '0'));
  protected readonly hint = signal(true);
  private readonly layer = viewChild<ElementRef<HTMLDivElement>>('layer');

  constructor() {
    effect(cleanup => {
      const layer = this.layer()?.nativeElement;
      if (!layer || !this.interactive()) return;
      const removeControls = bindRingControls(layer, slug => this.state.openProject(slug));
      const hideHint = () => this.hint.set(false);
      const timer = setTimeout(hideHint, 9000);
      layer.addEventListener('pointerdown', hideHint, { once: true });
      cleanup(() => {
        removeControls();
        clearTimeout(timer);
        layer.removeEventListener('pointerdown', hideHint);
      });
    });
  }

  protected step(direction: number) {
    this.hint.set(false);
    const animate = this.interactive() && !reduceMotion();
    nudge(direction, { animate });
    if (!animate) this.state.focus.set(frontIndex());
  }

  protected key(event: KeyboardEvent) {
    if (!this.visible() || this.state.open()) return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return;
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    this.step(event.key === 'ArrowRight' ? 1 : -1);
  }

  protected browse(event: MouseEvent) {
    event.preventDefault();
    scrollToSel('#work');
  }
}
