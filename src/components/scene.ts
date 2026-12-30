import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { projects } from '../data';
import { frontIndex, picker, ring, STEP, updateRing } from '../lib/ring';

const cardWidth = 2.5;
const cardHeight = cardWidth * 0.625;
const radius = Math.max(6.4, ((cardWidth + 0.9) * projects.length) / (Math.PI * 2));

export interface SceneController {
  setActive(active: boolean): void;
  destroy(): void;
}

interface SceneEvents {
  onReady(): void;
  onUnavailable(): void;
  onFocus(index: number): void;
}

function canvasTexture(paint: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create the scene texture');
  paint(context);
  return new THREE.CanvasTexture(canvas);
}

function glowTexture() {
  const texture = canvasTexture(context => {
    const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, 'rgba(255,255,255,.9)');
    gradient.addColorStop(0.4, 'rgba(255,255,255,.25)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function imageMask() {
  return canvasTexture(context => {
    context.fillStyle = '#fff';
    context.beginPath();
    context.roundRect(0, 0, 256, 256, [{ x: 8, y: 13 }]);
    context.fill();
  });
}

function disposeMeshes(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return;
    geometries.add(object.geometry);
    const list = Array.isArray(object.material) ? object.material : [object.material];
    list.forEach(material => materials.add(material));
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

function studioEnvironment(renderer: THREE.WebGLRenderer) {
  const studio = new THREE.Scene();
  const panels = [
    { color: '#ffffff', intensity: 5, x: 0, y: 6, z: -4, w: 12, h: 3 },
    { color: '#ffb547', intensity: 4, x: -7, y: 1, z: 3, w: 5, h: 6 },
    { color: '#dfe6ff', intensity: 3, x: 7, y: 0, z: 2, w: 4, h: 6 },
    { color: '#ffffff', intensity: 2, x: 0, y: -3, z: 4, w: 6, h: 6 },
  ];
  panels.forEach((panel, index) => {
    const geometry = index === 3 ? new THREE.RingGeometry(2.35, 3, 32) : new THREE.PlaneGeometry(panel.w, panel.h);
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(panel.color).multiplyScalar(panel.intensity) });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(panel.x, panel.y, panel.z);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
  });

  const generator = new THREE.PMREMGenerator(renderer);
  try {
    return generator.fromScene(studio, 0, 0.1, 100, { size: 128 });
  } finally {
    generator.dispose();
    disposeMeshes(studio);
  }
}

function starField(count: number, texture: THREE.Texture) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const point = new THREE.Vector3();
  for (let index = 0; index < count; index++) {
    const start = 3 * index;
    point.setFromSphericalCoords(70 + Math.random() * 46, Math.acos(Math.random() * 2 - 1), Math.random() * 2 * Math.PI);
    point.toArray(positions, start);
    const brightness = 0.35 + Math.random() * 0.5;
    colors.set([brightness * 0.9, brightness * 0.94, brightness], start);
  }
  const geometry = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(positions, 3))
    .setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({
    size: 0.24, map: texture, opacity: 0.65, transparent: true,
    depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending,
  }));
}

interface RingCard {
  group: THREE.Group;
  frame: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  cover: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  hit: THREE.Mesh;
}

export function mountScene(stage: HTMLElement, events: SceneEvents): SceneController {
  const mobile = matchMedia('(max-width: 760px)').matches;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new THREE.WebGLRenderer({ antialias: !mobile, alpha: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  const textures = new Set<THREE.Texture>();
  let environment: THREE.WebGLRenderTarget | undefined;
  let disposed = false;

  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 120);
  camera.position.set(0, 1.5, 9.5);

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    renderer.setAnimationLoop(null);
    canvas.removeEventListener('webglcontextlost', unavailable);
    removeEventListener('resize', resize);
    removeEventListener('pointermove', pointerMove);
    picker.pick = () => -1;
    textures.forEach(texture => texture.dispose());
    environment?.dispose();
    disposeMeshes(scene);
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  };

  let width = 1;
  let height = 1;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  function resize() {
    width = Math.max(stage.clientWidth, 1);
    height = Math.max(stage.clientHeight, 1);
    camera.aspect = width / height;
    if (camera.aspect < 0.85) camera.setViewOffset(width, height, 0, Math.round(height * 0.11), width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
  }

  const pointer = new THREE.Vector2();
  function pointerMove(event: PointerEvent) {
    pointer.set((event.clientX / width) * 2 - 1, (event.clientY / height) * 2 - 1);
  }

  let active = false;
  let pending = projects.length;
  let previousTime = 0;
  let frameTime = 0;
  let samples = 0;
  let ready = false;
  let focus = -1;
  function unavailable() {
    if (!disposed) events.onUnavailable();
  }

  try {
    stage.append(canvas);
    resize();
    canvas.addEventListener('webglcontextlost', unavailable);
    addEventListener('resize', resize);
    addEventListener('pointermove', pointerMove, { passive: true });

    const glow = glowTexture();
    const mask = imageMask();
    textures.add(glow);
    textures.add(mask);
    environment = studioEnvironment(renderer);
    scene.environment = environment.texture;
    scene.add(new THREE.AmbientLight('#ffffff', 0.6));
    const topLight = new THREE.PointLight('#ffffff', 60);
    topLight.position.set(0, 4, 3);
    const warmLight = new THREE.PointLight('#ffb547', 40);
    warmLight.position.set(-6, 1, -8);
    scene.add(topLight, warmLight);

    const stars = starField(mobile ? 1400 : 3600, glow);
    scene.add(stars);

    const floor = new THREE.Group();
    floor.position.set(0, -1.35, -radius);
    const track = new THREE.Mesh(new THREE.RingGeometry(radius - 0.04, radius + 0.04, 128),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22 }));
    const floorMaterial = new THREE.MeshBasicMaterial({
      map: glow, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.6, radius * 2.6), floorMaterial);
    track.rotation.x = pool.rotation.x = -Math.PI / 2;
    floor.add(track, pool);
    scene.add(floor);

    const shapes = new THREE.Group();
    shapes.position.set(0, 0.2, -radius);
    const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(1, 0.3, 200, 28),
      new THREE.MeshStandardMaterial({ color: '#e8e8e8', metalness: 1, roughness: 0.12, envMapIntensity: 1.4 }));
    knot.position.set(0, 0.5, -0.5);
    knot.scale.setScalar(0.78);
    const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: 0.1 }));
    wire.position.y = 0.4;
    wire.scale.setScalar(2.1);
    shapes.add(knot, wire);
    scene.add(shapes);

    const frameGeometry = new RoundedBoxGeometry(cardWidth + 0.14, cardHeight + 0.14, 0.06, 3, 0.07);
    const coverGeometry = new THREE.PlaneGeometry(cardWidth, cardHeight);
    const hitGeometry = new THREE.PlaneGeometry(cardWidth + 0.2, cardHeight + 0.2);
    const hitMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    const loader = new THREE.TextureLoader();

    const cards: RingCard[] = projects.map((project, index) => {
      const group = new THREE.Group();
      const frame = new THREE.Mesh(frameGeometry, new THREE.MeshStandardMaterial({
        color: '#0a0a0a', emissive: project.accent, emissiveIntensity: 0.1, metalness: 0.6, roughness: 0.35,
      }));
      frame.position.z = -0.01;
      const texture = loader.load(project.image.cover.thumb, () => {
        if (disposed) return;
        pending--;
        if (pending === 0 && active) renderer.setAnimationLoop(render);
      }, undefined, unavailable);
      texture.colorSpace = THREE.SRGBColorSpace;
      textures.add(texture);
      const cover = new THREE.Mesh(coverGeometry, new THREE.MeshBasicMaterial({
        map: texture, alphaMap: mask, toneMapped: false, transparent: true,
      }));
      cover.position.z = 0.026;
      const hit = new THREE.Mesh(hitGeometry, hitMaterial);
      hit.position.z = 0.05;
      hit.userData['index'] = index;
      group.add(frame, cover, hit);
      scene.add(group);
      return { group, frame, cover, hit };
    });

    const ray = new THREE.Raycaster();
    const click = new THREE.Vector2();
    const hits = cards.map(card => card.hit);
    picker.pick = (x, y) => {
      click.set((x / width) * 2 - 1, -(y / height) * 2 + 1);
      ray.setFromCamera(click, camera);
      return ray.intersectObjects(hits, false)[0]?.object.userData['index'] as number | undefined ?? -1;
    };

    const white = new THREE.Color('#ffffff');
    const dim = new THREE.Color('#5b6073');
    const accents = projects.map(project => new THREE.Color(project.accent));
    const tint = new THREE.Color();
    const fovY = THREE.MathUtils.degToRad(camera.fov);

    function render(time: number) {
      if (disposed || !active || pending) return;
      const elapsed = previousTime ? time - previousTime : 1000 / 60;
      previousTime = time;
      const delta = Math.min(elapsed / 1000, 0.05);
      const still = reduced.matches;
      updateRing(delta, still);

      const index = frontIndex();
      if (focus !== index) {
        focus = index;
        events.onFocus(index);
      }
      floorMaterial.color.lerp(accents[index], 0.06);

      cards.forEach(({ group, frame, cover }, index) => {
        const angle = index * STEP - ring.rot;
        const front = (Math.cos(angle) + 1) / 2;
        const weight = Math.pow(front, 6);
        const bob = still ? 0 : Math.sin(time / 1400 + index) * 0.04 * (1 - weight);
        group.position.set(Math.sin(angle) * radius, bob + weight * 0.06, Math.cos(angle) * radius - radius);
        group.rotation.y = angle;
        group.scale.setScalar(THREE.MathUtils.damp(group.scale.x, 1 + weight * 0.16, 8, delta));
        cover.material.color.copy(tint.copy(dim).lerp(white, Math.min(1, 0.25 + front * 0.9)));
        frame.material.emissiveIntensity = 0.1 + weight * 1.1;
      });

      if (!still) {
        knot.rotation.x += delta * 0.25;
        knot.rotation.y += delta * 0.32;
        knot.position.y = 0.5 + Math.sin(time / 1400) * 0.15;
        wire.rotation.y -= delta * 0.18;
        wire.rotation.z += delta * 0.1;
        stars.rotation.y += delta * 0.008;
      }

      const distance = Math.max(8.6, (cardWidth * 1.18) / (2 * Math.tan(fovY / 2) * camera.aspect) + 0.4);
      const parallaxX = still ? 0 : pointer.x * 0.55;
      const parallaxY = still ? 0 : pointer.y * 0.25;
      const scroll = ring.scroll;
      camera.position.set(
        THREE.MathUtils.damp(camera.position.x, parallaxX, 3, delta),
        THREE.MathUtils.damp(camera.position.y, 1.5 - parallaxY + scroll * 1.4, 3, delta),
        THREE.MathUtils.damp(camera.position.z, distance + scroll * 3, 3, delta),
      );
      camera.lookAt(0, 0.1 + scroll * 0.6, -1.8);

      try {
        renderer.render(scene, camera);
      } catch {
        unavailable();
        return;
      }
      if (!ready) {
        ready = true;
        events.onReady();
      }

      if (dpr > 1) {
        frameTime += elapsed;
        samples++;
        if (samples === 90) {
          if (frameTime / samples > 1000 / 42) {
            dpr = 1;
            resize();
          }
          frameTime = samples = 0;
        }
      }
    }

    return {
      setActive(next) {
        if (disposed || active === next) return;
        active = next;
        previousTime = frameTime = samples = 0;
        renderer.setAnimationLoop(active && pending === 0 ? render : null);
      },
      destroy: dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
