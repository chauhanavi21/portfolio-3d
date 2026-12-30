import { Injectable, signal } from '@angular/core';
import { projects } from './data';

const valid = (slug: string) => projects.some(project => project.slug === slug);

export interface CardRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function originFor(slug: string): CardRect {
  const card = document.querySelector(`[data-card="${slug}"]`);
  if (card) {
    const rect = card.getBoundingClientRect();
    if (rect.bottom > 0 && rect.top < innerHeight) return rect;
  }

  const width = Math.min(innerWidth * 0.5, 520);
  const height = width * 0.62;
  return { top: innerHeight * 0.55 - height / 2, left: (innerWidth - width) / 2, width, height };
}

@Injectable({ providedIn: 'root' })
export class PortfolioState {
  readonly open = signal<string | null>(null);
  readonly rect = signal<CardRect | null>(null);
  readonly focus = signal(0);
  opener: HTMLElement | null = null;

  openProject(slug: string) {
    if (!valid(slug)) return;
    const first = this.open() === null;
    if (first) {
      this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      this.rect.set(originFor(slug));
    }
    this.open.set(slug);
    const url = `#/p/${slug}`;
    if (first) history.pushState({ p: slug }, '', url);
    else history.replaceState({ p: slug }, '', url);
  }

  closeProject() {
    if (history.state?.p) history.back();
    else {
      this.open.set(null);
      history.replaceState(null, '', location.pathname + location.search);
    }
  }

  syncFromHash() {
    const match = location.hash.match(/^#\/p\/([\w-]+)$/);
    const slug = match && valid(match[1]) ? match[1] : null;
    if (slug === this.open()) return;
    if (slug) this.rect.set(originFor(slug));
    this.open.set(slug);
  }
}
