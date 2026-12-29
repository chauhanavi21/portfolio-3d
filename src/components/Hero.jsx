import { useEffect, useRef, useState } from 'react';
import { profile, projects } from '../data';
import { ring, picker, nudge, goto, N, frontIndex } from '../lib/ring';
import { useStore, openProject } from '../store';
import { scrollToSel } from '../lib/scroll';

const Arrow = ({ d = 'right' }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d === 'right' ? <path d="M5 12h14M13 6l6 6-6 6" /> : <path d="M19 12H5M11 6l-6 6 6 6" />}
  </svg>
);

function stepProject(direction, interactive) {
  nudge(direction, { animate: interactive });
  if (!interactive) useStore.setState({ focus: frontIndex() });
}

/** Drag, flick and scroll the actual 3D cards when they are available. */
function useRingControls(layer, interactive, visible) {
  useEffect(() => {
    if (!visible) return;
    const key = (e) => {
      if (useStore.getState().open) return;
      if (e.target.closest('input,textarea,select')) return;
      if (e.key === 'ArrowRight') stepProject(1, interactive);
      else if (e.key === 'ArrowLeft') stepProject(-1, interactive);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [interactive, visible]);

  useEffect(() => {
    const el = layer.current;
    if (!interactive || !el) return;
    let id = null, startX = 0, startY = 0, lastX = 0, lastT = 0, moved = false, vx = 0, axis = null;
    const sens = () => (Math.PI * 2) / N / Math.max(150, Math.min(innerWidth * 0.22, 300)); // radians per pixel: ~one card per swipe

    const down = (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      id = e.pointerId; startX = lastX = e.clientX; startY = e.clientY; lastT = performance.now(); moved = false; vx = 0; axis = null;
      ring.target = null; ring.snap = false; ring.vel = 0;
    };
    const move = (e) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      if (!axis && Math.hypot(dx, dy) > 8) axis = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'x' : 'y';
      if (axis === 'y') return; // let the page scroll
      if (axis === 'x') {
        if (!moved) { moved = true; ring.dragging = true; ring.moved = true; ring.touched = true; el.setPointerCapture(id); el.classList.add('grabbing'); }
        const now = performance.now(), dt = Math.max(1, now - lastT) / 1000;
        const d = -(e.clientX - lastX) * sens();
        ring.rot += d;
        vx = vx * 0.6 + (d / dt) * 0.4;
        lastX = e.clientX; lastT = now;
      }
    };
    const up = (e) => {
      if (e.pointerId !== id) return;
      const wasMoved = moved;
      id = null;
      el.classList.remove('grabbing');
      ring.dragging = false;
      if (wasMoved) {
        ring.vel = Math.max(-9, Math.min(9, vx));
        ring.snap = true;
        setTimeout(() => { ring.moved = false; }, 60);
      } else if (axis !== 'y') { // a tap: pick whichever card is under the finger
        const hit = picker.pick(e.clientX, e.clientY);
        if (hit === -1) return;
        if (hit === frontIndex()) openProject(projects[hit].slug); else goto(hit);
      }
    };
    const cancel = () => { id = null; ring.dragging = false; ring.snap = true; el.classList.remove('grabbing'); };
    const hover = (e) => { if (e.pointerType === 'mouse' && id == null) { const h = picker.pick(e.clientX, e.clientY); ring.hover = h !== -1; el.style.cursor = h !== -1 ? 'pointer' : ''; } };
    const leave = () => { ring.hover = false; };
    const wheel = (e) => { // sideways trackpad swipes spin the ring; vertical wheel still scrolls the page
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.4) { e.preventDefault(); ring.touched = true; ring.target = null; ring.rot += e.deltaX * 0.0016; ring.vel = 0; ring.snap = true; }
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointermove', hover);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointermove', hover);
      el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', cancel); el.removeEventListener('pointerleave', leave);
      el.removeEventListener('wheel', wheel);
      if (id !== null) cancel();
      ring.hover = false;
    };
  }, [layer, interactive]);
}

export default function Hero({ heroRef, interactive, visible }) {
  const layer = useRef();
  const focus = useStore((s) => s.focus);
  const p = projects[focus];
  const [hint, setHint] = useState(true);
  useRingControls(layer, interactive, visible);

  useEffect(() => {
    const el = layer.current;
    if (!interactive || !el) return;
    const off = () => setHint(false);
    const t = setTimeout(off, 9000);
    el.addEventListener('pointerdown', off, { once: true });
    return () => { clearTimeout(t); el.removeEventListener('pointerdown', off); };
  }, [interactive]);
  useEffect(() => { if (focus !== 0) setHint(false); }, [focus]);

  return (
    <header ref={heroRef} className="hero" id="top" style={{ '--a': p.accent }}>
      <div className="hero-top">
        <p className="eyebrow">{profile.role} · {profile.location}</p>
        <h1>
          <span>Things I’ve</span>{' '}
          <span className="grad">built.</span>
        </h1>
        <p className="tag">{profile.tagline}</p>
      </div>
      <div className={`hero-preview${interactive ? ' is-hidden' : ''}`} aria-hidden="true">
        <img src={p.image.cover.thumb} alt="" width="800" height="500" fetchPriority={interactive ? 'low' : 'high'} decoding="async" />
      </div>

      {interactive && (
        <>
          <div ref={layer} className="drag-layer" aria-hidden="true" />
          <div className={`hint ${hint ? '' : 'gone'}`} aria-hidden="true">
            <Arrow d="left" /> drag to spin · tap a card <Arrow />
          </div>
        </>
      )}

      <div className="hero-bottom">
        <div className="focus-card glass">
          <div aria-live="polite" aria-atomic="true">
            <div className="lead-num"><b>{p.proof[0].v}</b><span>{p.proof[0].l}</span></div>
            <h2>{p.title}</h2>
          </div>
          <p>{p.summary}</p>
          <div className="hero-actions">
            <button className="cta" onClick={() => openProject(p.slug)}>Open case study <Arrow /></button>
            <a href="#work" className="cta ghost" onClick={(e) => { e.preventDefault(); scrollToSel('#work'); }}>Browse projects</a>
          </div>
        </div>
        <div className="ring-ctl" role="group" aria-label="Project carousel">
          <button className="round" onClick={() => stepProject(-1, interactive)} aria-label="Previous project"><Arrow d="left" /></button>
          <div className="count"><b>{String(focus + 1).padStart(2, '0')}</b> / {String(N).padStart(2, '0')}</div>
          <button className="round" onClick={() => stepProject(1, interactive)} aria-label="Next project"><Arrow /></button>
        </div>
      </div>
    </header>
  );
}
