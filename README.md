# Avi Chauhan: 3D portfolio

An interactive portfolio where the projects live on a rotating 3D ring. Drag it, flick it, or use the arrow keys; click the front card and a case study grows out of it with the story, what it does, how it is built, measured numbers and screenshots.

Nineteen projects: SaaS, clinic and compliance back-ends in .NET and Java, relief and repair systems, three storefronts, a Three.js product page, an AI-agent workspace, a from-scratch agent, a browser handwriting model, three reliability labs and a sourcing optimiser in Python, an OCaml trading-engine lab and the earlier 2D portfolio.

## Run it

Supported Node.js versions: `^22.22.3 || ^24.15.0 || >=26.0.0`.

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run preview    # serve the build
```

Deep links work: `/#/p/halo` opens the HALO case study directly.

Run `npm run test:browser` to build the site and check it in Chrome. Set `CHROME_PATH` when using a custom browser executable.

## How it works

| Piece | What it does |
| --- | --- |
| `src/components/scene.ts` | Lazy Three.js scene: ring of image cards (its radius grows with the number of projects so spacing stays even), floor glow, torus knot and wireframe, stars, offline studio lighting. |
| `src/lib/ring.ts` | Ring physics shared between the DOM and WebGL: drag, flick momentum, snap to the nearest card, idle spin. Mutable ring physics run outside Angular; the selected project updates an Angular signal. |
| `src/components/hero.ts` and `src/lib/ring-controls.ts` | Pointer, touch, wheel and keyboard controls. A horizontal swipe spins the ring; a vertical swipe still scrolls the page. Taps are resolved with a raycast. |
| `src/components/case-study.ts` | Shared-element transition: the dialog grows from the card's screen rectangle and shrinks back. Escape, the browser Back button and focus return all work. |
| `src/app.html` | All projects as tilting 3D cards with an animated category filter. |
| `src/data.ts` | Every word of project copy. Add or edit a project here. |
| `scripts/prepare-images.mjs` | Turns screenshots into optimised WebP and writes `src/images.json`. It reads from my local project folders, so it only runs on my machine; the generated images are committed, so you do not need it to run the site. |

## Adding or changing a project

1. Add an entry to `raw` in `src/data.ts` (slug, title, summary, story, does, built, stack, proof).
2. Put its images in `public/projects/<slug>/` (`cover.webp`, `thumb.webp`, optional `shot-N.webp` and `phone.webp`) and list them in `src/images.json`.
3. Run `npm run dev`.

`proof` should only hold numbers that are measured or counted, such as tests passing or items in a seed file.

## Accessibility and devices

- Layouts checked from 320 px to 1920 px, in portrait and landscape.
- `prefers-reduced-motion` stops the idle spin, floating shapes, parallax, smooth scrolling and page transitions.
- Previous and next buttons and the arrow keys do everything dragging does.
- The case study is a modal dialog: focus moves in, is trapped while open, and returns to the card on close. The page behind it is inert.
- The project grid, case studies and carousel buttons work from the first render. A project thumbnail fills the hero while WebGL starts and stays available if the scene cannot load.
- The 3D scene starts when the hero is visible. It pauses while the hero is offscreen, the tab is hidden, or a case study is open, then resumes at the same selection.
- 3D rendering lowers its pixel ratio automatically on slow devices.

## Honest notes about the images

Most images are the screenshots already stored in each project. Some projects had none, so I captured them from the running apps: the Company Map, Compliance Tracker, HALO, InkComplete and SaasPlatform. Each was captured against a throwaway database with fictional demo data, never the real one. Clinic Management and AgentForge have no UI, so their covers are real terminal output (a passing test run and a real company run), rendered as images and labelled as such on the page.

## Left out on purpose

Anything submitted to IBM, and plan-only or scaffold-only folders (`repostr`, `database-engine`, `fleet-dispatch`, `learning-platform`).

## Stack

Angular 22 standalone components and signals, Three.js, Lenis smooth scroll, and CSS and Web Animations.
