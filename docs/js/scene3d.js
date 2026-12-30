// Three.js scenes: the hero ring and the interactive 3D BWT matrix.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';

const textureCache = new Map();

function charTexture(char, bg) {
  const key = char + bg;
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 74px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, 64, 70);
  const tex = new THREE.CanvasTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

function charColor(code) {
  const hue = (code * 47) % 360;
  return `hsl(${hue}, 55%, 42%)`;
}

function makeTile(char, size = 1) {
  const code = char.charCodeAt(0) || 32;
  const mat = new THREE.MeshStandardMaterial({
    map: charTexture(char, charColor(code)),
    roughness: 0.55,
    metalness: 0.15,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size * 0.22), mat);
  return mesh;
}

function baseScene(container) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070b14);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);
  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const dir = new THREE.DirectionalLight(0xffffff, 1.1);
  dir.position.set(4, 8, 6);
  scene.add(dir);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  return { scene, camera, renderer, controls };
}

function fitRenderer(renderable, container) {
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = container;
    if (!w || !h) return;
    renderable.renderer.setSize(w, h);
    renderable.camera.aspect = w / h;
    renderable.camera.updateProjectionMatrix();
  };
  resize();
  requestAnimationFrame(resize);
  new ResizeObserver(resize).observe(container);
  return resize;
}

// ---------------- hero ring ----------------

export class HeroRing {
  constructor(canvas, text) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
    this.camera.position.set(0, 2.5, 16);
    this.camera.lookAt(0, 0, 0);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const dir = new THREE.DirectionalLight(0xffffff, 1.2);
    dir.position.set(3, 6, 4);
    this.scene.add(dir);

    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.spin = 0.0025;
    this.targetSpin = this.spin;

    const chars = text.replace(/\s+/g, ' ').slice(0, 48).split('');
    const radius = 7;
    chars.forEach((char, i) => {
      const angle = (i / chars.length) * Math.PI * 2;
      const tile = makeTile(char === ' ' ? '·' : char, 1.15);
      tile.position.set(Math.cos(angle) * radius, Math.sin(i * 1.7) * 0.9, Math.sin(angle) * radius);
      tile.lookAt(0, tile.position.y, 0);
      this.group.add(tile);
    });

    let dragging = false;
    let lastX = 0;
    canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; });
    window.addEventListener('pointerup', () => { dragging = false; });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      this.targetSpin = (e.clientX - lastX) * 0.0004;
      lastX = e.clientX;
    });

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.animate();
  }

  resize() {
    const w = this.renderer.domElement.clientWidth;
    const h = this.renderer.domElement.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    this.spin += (this.targetSpin - this.spin) * 0.05;
    this.targetSpin *= 0.96;
    this.group.rotation.y += this.spin;
    this.renderer.render(this.scene, this.camera);
  }
}

// ---------------- BWT matrix ----------------

export class BwtScene {
  // chars: array of single-character strings (the block to visualize, <= 14)
  // order: rotation_order from Rust — order[rank] = rotation index at that rank
  constructor(container, chars, order) {
    this.chars = chars;
    this.n = chars.length;
    this.order = order; // sorted rank -> rotation start
    const r = baseScene(container);
    Object.assign(this, r);
    this.container = container;

    const n = this.n;
    this.spacing = 1.25;
    this.camera.position.set(n * 0.55, n * 0.4 + 2, n * 1.1 + 4);
    this.controls.target.set(0, (n - 1) * this.spacing / 2, 0);

    // one group per rotation; group k holds rotation starting at k
    this.rows = [];
    for (let start = 0; start < n; start++) {
      const row = new THREE.Group();
      for (let k = 0; k < n; k++) {
        const char = chars[(start + k) % n];
        const tile = makeTile(char === ' ' ? '·' : char);
        tile.position.x = (k - (n - 1) / 2) * this.spacing;
        row.add(tile);
      }
      row.userData.start = start;
      this.rows.push(row);
      this.scene.add(row);
    }
    this.layoutRows(false);
    fitRenderer(this, container);
    this.animate();
  }

  slotY(slot) {
    return (this.n - 1 - slot) * this.spacing;
  }

  // rankOf[start] = slot the rotation begins in after sorting
  rankMap() {
    const rankOf = new Array(this.n);
    this.order.forEach((start, rank) => { rankOf[start] = rank; });
    return rankOf;
  }

  layoutRows(animate) {
    const rankOf = this.rankMap();
    const targets = [];
    for (const row of this.rows) {
      const slot = animate ? rankOf[row.userData.start] : row.userData.start;
      targets.push({ row, y: this.slotY(slot) });
    }
    if (!animate) {
      for (const t of targets) t.row.position.y = t.y;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const startTime = performance.now();
      const from = this.rows.map((row) => row.position.y);
      const duration = 1800;
      const step = (now) => {
        const t = Math.min(1, (now - startTime) / duration);
        const ease = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
        targets.forEach((target, i) => {
          target.row.position.y = from[i] + (target.y - from[i]) * ease;
        });
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  async sort() {
    await this.layoutRows(true);
    // highlight the last column: it IS the BWT output
    for (const row of this.rows) {
      const last = row.children[this.n - 1];
      last.material.emissive = new THREE.Color(0x4cc9f0);
      last.material.emissiveIntensity = 0.9;
    }
  }

  animate() {
    if (this.disposed) return;
    requestAnimationFrame(() => this.animate());
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
