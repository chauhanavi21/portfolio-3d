import {
  afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, signal, viewChild,
} from '@angular/core';
import { CaseStudy } from './components/case-study';
import { Hero } from './components/hero';
import { Reveal } from './components/reveal';
import { Tilt } from './components/tilt';
import type { SceneController } from './components/scene';
import { categories, profile, projects, skills, stats } from './data';
import { ring } from './lib/ring';
import { initScroll, scrollToSel } from './lib/scroll';
import { PortfolioState } from './store';

type SceneStatus = 'waiting' | 'loading' | 'ready' | 'unavailable';

function webglAvailable() {
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

function screenshotRows() {
  const images = projects.flatMap(project => [
    { ...project.image.cover, src: project.image.cover.thumb, w: 800, h: 500 },
    ...project.image.shots.filter(image => !image.portrait),
  ].map((image, index) => ({
    ...image, slug: project.slug, title: project.title, accent: project.accent, key: project.slug + index,
  })));
  return [
    images.filter((_, index) => index % 2 === 0),
    images.filter((_, index) => index % 2 === 1),
  ];
}

@Component({
  selector: 'portfolio-app',
  imports: [Hero, CaseStudy, Reveal, Tilt],
  templateUrl: './app.html',
})
export class PortfolioApp {
  protected readonly state = inject(PortfolioState);
  protected readonly projects = projects;
  protected readonly profile = profile;
  protected readonly categories = categories;
  protected readonly stats = stats;
  protected readonly skills = skills;
  protected readonly rows = screenshotRows();
  protected readonly year = new Date().getFullYear();
  protected readonly filter = signal('All');
  protected readonly filtered = computed(() => this.filter() === 'All' ? projects :
    projects.filter(project => project.cats.includes(this.filter())));
  protected readonly accent = computed(() => projects[this.state.focus()].accent);
  protected readonly solid = signal(false);
  protected readonly heroVisible = signal(false);
  protected readonly status = signal<SceneStatus>('waiting');
  protected readonly ready = computed(() => this.status() === 'ready');
  private readonly tabVisible = signal(!document.hidden);
  private readonly sceneActive = computed(() => this.heroVisible() && this.tabVisible() && !this.state.open());
  private readonly stage = viewChild<ElementRef<HTMLDivElement>>('stage');
  private readonly hero = viewChild('hero', { read: ElementRef<HTMLElement> });
  private readonly scene = signal<SceneController | null>(null);
  private readonly destroy = inject(DestroyRef);

  constructor() {
    this.state.syncFromHash();

    afterNextRender(() => this.watchPage());
    effect(cleanup => {
      if (this.status() !== 'waiting' || !this.sceneActive()) return;
      let frame = requestAnimationFrame(() => {
        // Give the HTML fallback a paint before probing WebGL and importing the heavy scene.
        frame = requestAnimationFrame(() => this.status.set(webglAvailable() ? 'loading' : 'unavailable'));
      });
      cleanup(() => cancelAnimationFrame(frame));
    });

    effect(cleanup => {
      const stage = this.stage()?.nativeElement;
      if (!stage) return;
      let canceled = false;
      let controller: SceneController | undefined;
      const unavailable = () => { if (!canceled) this.status.set('unavailable'); };

      void import('./components/scene').then(({ mountScene }) => {
        if (canceled) return;
        controller = mountScene(stage, {
          onReady: () => { if (!canceled && this.status() === 'loading') this.status.set('ready'); },
          onUnavailable: unavailable,
          onFocus: index => this.state.focus.set(index),
        });
        this.scene.set(controller);
      }).catch(unavailable);
      cleanup(() => {
        canceled = true;
        controller?.destroy();
        this.scene.set(null);
      });
    });

    effect(() => this.scene()?.setActive(this.sceneActive()));
  }

  protected scroll(selector: string, event?: MouseEvent) {
    event?.preventDefault();
    scrollToSel(selector);
  }

  private watchPage() {
    const removeScroll = initScroll();
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const height = innerHeight || 800;
        const bounds = this.hero()?.nativeElement.getBoundingClientRect();
        ring.scroll = Math.min(1, Math.max(0, scrollY / height));
        this.solid.set(scrollY > 40);
        this.heroVisible.set(Boolean(bounds && bounds.bottom > 0 && bounds.top < height));
      });
    };
    const sync = () => this.state.syncFromHash();
    const visibility = () => this.tabVisible.set(!document.hidden);

    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
    addEventListener('popstate', sync);
    addEventListener('hashchange', sync);
    document.addEventListener('visibilitychange', visibility);
    update();
    visibility();

    this.destroy.onDestroy(() => {
      removeScroll();
      removeEventListener('scroll', update);
      removeEventListener('resize', update);
      removeEventListener('popstate', sync);
      removeEventListener('hashchange', sync);
      document.removeEventListener('visibilitychange', visibility);
      cancelAnimationFrame(frame);
    });
  }
}
