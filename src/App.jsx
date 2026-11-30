import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { profile, projects, stats, skills } from './data';
import { useStore, syncFromHash } from './store';
import { ring } from './lib/ring';
import { initScroll, scrollToSel } from './lib/scroll';
import Hero from './components/Hero';
import Grid from './components/Grid';
import Reel from './components/Reel';
import CaseStudy from './components/CaseStudy';
import Reveal from './components/Reveal';
import SceneBoundary from './components/SceneBoundary';

const Scene = lazy(() => import('./components/Scene'));

function webglOK() {
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch { return false; }
}

function Nav({ solid }) {
  return (
    <nav className={`nav ${solid ? 'solid' : ''}`} aria-label="Main">
      <a className="logo" href="#top" onClick={(e) => { e.preventDefault(); scrollToSel('#top'); }}><i>AC</i> Avi Chauhan</a>
      <div className="links">
        <button className="hide-s" onClick={() => scrollToSel('#work')}>Work</button>
        <button className="hide-s" onClick={() => scrollToSel('#about')}>About</button>
        <a className="hide-s" href={profile.github} target="_blank" rel="noopener noreferrer">GitHub</a>
        <button className="cta" onClick={() => scrollToSel('#contact')}>Contact</button>
      </div>
    </nav>
  );
}

function About() {
  return (
    <section className="wrap" id="about" aria-labelledby="about-h">
      <div className="about">
        <Reveal>
          <h2 id="about-h">Software engineer, building across the stack.</h2>
          <p>I like finishing things. Each project here runs for real: it has data, sign-in, permissions and tests, and I have checked it on phone, tablet and desktop widths. I work in Java, .NET, TypeScript and Python, and I enjoy the moments where the interface, the server and the database agree with each other.</p>
          <div className="stats">
            {stats.map((s) => <div className="stat" key={s.l}><b>{s.v.toLocaleString()}</b><span>{s.l}</span></div>)}
          </div>
        </Reveal>
        <Reveal delay={0.12}>
          <h3 className="skill-title">Tools I reach for</h3>
          <div className="skill-cloud">{skills.map((s) => <span key={s}>{s}</span>)}</div>
        </Reveal>
      </div>
    </section>
  );
}

function Contact() {
  return (
    <section className="wrap contact" id="contact" aria-labelledby="contact-h">
      <Reveal>
        <h2 id="contact-h">Let’s build something good.</h2>
        <p>Open to software engineering roles and interesting projects. Email is the fastest way to reach me.</p>
        <div className="row">
          <a className="cta" href={`mailto:${profile.email}`}>{profile.email}</a>
          <a className="cta ghost" href={profile.resume} target="_blank" rel="noopener noreferrer">Resume</a>
          <a className="cta ghost" href={profile.github} target="_blank" rel="noopener noreferrer">GitHub</a>
          <a className="cta ghost" href={profile.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>
        </div>
      </Reveal>
    </section>
  );
}

export default function App() {
  const [scene, setScene] = useState('waiting');
  const [solid, setSolid] = useState(false);
  const [heroVisible, setHeroVisible] = useState(false);
  const [tabVisible, setTabVisible] = useState(() => !document.hidden);
  const hero = useRef(null);
  const open = useStore((s) => s.open);
  const focus = useStore((s) => s.focus);
  const sceneReady = scene === 'ready';
  const sceneActive = heroVisible && tabVisible && !open;
  const onSceneReady = useCallback(() => setScene((state) => state === 'loading' ? 'ready' : state), []);
  const onSceneUnavailable = useCallback(() => setScene('unavailable'), []);

  useEffect(() => {
    initScroll();
    syncFromHash();
    addEventListener('popstate', syncFromHash);
    addEventListener('hashchange', syncFromHash);
    return () => { removeEventListener('popstate', syncFromHash); removeEventListener('hashchange', syncFromHash); };
  }, []);

  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const h = innerHeight || 800;
        const bounds = hero.current?.getBoundingClientRect();
        ring.scroll = Math.min(1, Math.max(0, scrollY / h));
        setSolid(scrollY > 40);
        setHeroVisible(Boolean(bounds && bounds.bottom > 0 && bounds.top < h));
      });
    };
    const visibility = () => setTabVisible(!document.hidden);
    on();
    visibility();
    addEventListener('scroll', on, { passive: true });
    addEventListener('resize', on);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      removeEventListener('scroll', on);
      removeEventListener('resize', on);
      document.removeEventListener('visibilitychange', visibility);
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    if (!sceneActive || scene !== 'waiting') return;
    // Leave a paint for the HTML before probing the GPU and importing the scene.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setScene(webglOK() ? 'loading' : 'unavailable'));
    });
    return () => cancelAnimationFrame(frame);
  }, [scene, sceneActive]);

  const accent = projects[focus].accent;

  return (
    <div style={{ '--a': accent }}>
      <div className="aurora" aria-hidden="true" />
      {(scene === 'loading' || sceneReady) && (
        <div className={`stage${sceneReady && heroVisible ? ' is-ready' : ''}`} aria-hidden="true">
          <SceneBoundary onUnavailable={onSceneUnavailable}>
            <Suspense fallback={null}>
              <Scene onReady={onSceneReady} onUnavailable={onSceneUnavailable} active={sceneActive} />
            </Suspense>
          </SceneBoundary>
        </div>
      )}
      <div className="grain" aria-hidden="true" />

      <Nav solid={solid} />
      <main inert={open ? '' : undefined}>
        <Hero heroRef={hero} interactive={sceneReady} visible={heroVisible} />
        <div className="panel">
          <Grid />
          <Reel />
          <About />
          <Contact />
          <footer className="foot">© {new Date().getFullYear()} Avi Chauhan · Built with React, Three.js and Motion</footer>
        </div>
      </main>
      <CaseStudy />
    </div>
  );
}
