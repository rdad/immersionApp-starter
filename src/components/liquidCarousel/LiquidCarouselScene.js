import * as THREE from 'three';
import { cardFragment, cardVertex, glassFragment, glassVertex } from './shaders';

// Proportions relevées sur la vidéo de référence, relatives à la hauteur.
const CARD_HEIGHT = 0.355;
export const PITCH = 0.402;
const SPRING_WHEEL = 14; // suit la molette en lissant les crans
const SPRING_DRAG = 24; // colle au doigt
const WHEEL_END = 140; // ms sans événement : le scroll est relâché
const SNAP_THRESHOLD = 0.12; // au-delà, un petit scroll change de carte
const MIN_SLOTS = 5;

const DEFAULTS = {
  background: '#fefdff',
  ratio: 1, // largeur / hauteur d'une carte
  radius: 0.1, // fraction du petit côté, 0.5 = gélule
  zone: 0.42,
  strength: 0.38,
  flare: 0.24,
  dispersion: 0.8,
  snap: 4.5, // vitesse du recentrage
  damping: 1, // amortissement du recentrage, < 1 pour un léger rebond
};

const TAP_DISTANCE = 6; // px : en deçà, un appui est un clic

const mod = (a, n) => ((a % n) + n) % n;

/** Ressort amorti (solution exacte, stable à tout framerate). `damping` <= 1. */
export function spring(value, velocity, target, omega, dt, damping = 1) {
  const offset = value - target;
  if (damping < 1) {
    const wave = omega * Math.sqrt(1 - damping * damping);
    const drop = omega * damping;
    const b = (velocity + drop * offset) / wave;
    const fade = Math.exp(-drop * dt);
    const cos = Math.cos(wave * dt);
    const sin = Math.sin(wave * dt);
    return [
      target + fade * (offset * cos + b * sin),
      fade * ((b * wave - drop * offset) * cos - (offset * wave + drop * b) * sin),
    ];
  }
  const k = velocity + omega * offset;
  const decay = Math.exp(-omega * dt);
  return [target + (offset + k * dt) * decay, (velocity - omega * k * dt) * decay];
}

/**
 * Carrousel vertical infini, vu à travers des bords en verre liquide.
 * `sources` : URL d'images ou canvas.
 */
export default class LiquidCarouselScene {
  constructor(container, sources, options = {}) {
    this.container = container;
    this.options = { ...DEFAULTS, ...options };
    this.position = 0;
    this.velocity = 0;
    this.target = 0;
    this.lastTime = 0;
    this.wheel = null;
    this.drag = null;
    this.dirty = true;
    this.disposed = false;
    this.locked = false; // le défilement ignore les gestes

    // Tout reste en sRGB de bout en bout : pas de conversion ni de tone mapping.
    this.renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.canvas = this.renderer.domElement;
    this.canvas.style.cssText = 'display:block;width:100%;height:100%';
    container.appendChild(this.canvas);

    this.renderTarget = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color().setStyle(
      this.options.background,
      THREE.LinearSRGBColorSpace, // garde la valeur telle quelle
    );

    this.geometry = new THREE.PlaneGeometry(1, 1);
    this.textures = sources.map((source) => this.#loadTexture(source));
    this.cards = this.#createCards();

    this.glass = new THREE.ShaderMaterial({
      vertexShader: glassVertex,
      fragmentShader: glassFragment,
      depthTest: false,
      uniforms: {
        uScene: { value: this.renderTarget.texture },
        uZone: { value: this.options.zone },
        uStrength: { value: this.options.strength },
        uFlare: { value: this.options.flare },
        uDispersion: { value: this.options.dispersion },
        uAmount: { value: new THREE.Vector2(1, 1) },
      },
    });
    this.screenGeometry = new THREE.PlaneGeometry(2, 2);
    const screen = new THREE.Mesh(this.screenGeometry, this.glass);
    screen.frustumCulled = false;
    this.screenScene = new THREE.Scene().add(screen);

    this.resizeObserver = new ResizeObserver(() => this.#resize());
    this.resizeObserver.observe(container);
    this.#resize();
    this.#listen();
    this.renderer.setAnimationLoop((time) => this.#tick(time));
  }

  /** Avance (ou recule) de `step` cartes. */
  go(step) {
    if (this.locked) return;
    this.#endWheel();
    this.target = Math.round(this.target) + step;
  }

  // Points d'extension, sans effet ici.
  layout() {}
  onTap() {}
  onLockedDrag() {}
  onLockedRelease() {}
  update() {}

  /** Position d'une carte par rapport au centre, en nombre de cartes. */
  slotOf(index) {
    const count = this.cards.length;
    return mod(index - this.position + count / 2, count) - count / 2;
  }

  placeCards() {
    this.cards.forEach((card, i) => {
      const slot = this.slotOf(i);
      card.position.y = -slot * this.height * PITCH;
      card.visible = Math.abs(slot) < 2 && this.textures[i % this.textures.length].ready;
    });
  }

  setCardSize(card, width, height) {
    const ratio = this.renderer.getPixelRatio();
    card.scale.set(width, height, 1);
    card.material.uniforms.uSize.value.set(width * ratio, height * ratio);
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.wheel?.timer);
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.listeners.abort();
    this.cards.forEach((card) => card.material.dispose());
    this.textures.forEach(({ texture }) => texture.dispose());
    this.geometry.dispose();
    this.screenGeometry.dispose();
    this.glass.dispose();
    this.renderTarget.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  #loadTexture(source) {
    const entry = { texture: null, aspect: { value: 1 }, ready: false };
    if (typeof source === 'string') {
      entry.texture = new THREE.TextureLoader().load(source, ({ image }) => {
        if (this.disposed) return;
        entry.aspect.value = image.width / image.height;
        entry.ready = true;
        this.dirty = true;
      });
    } else {
      entry.texture = new THREE.CanvasTexture(source);
      entry.aspect.value = source.width / source.height;
      entry.ready = true;
    }
    entry.texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    return entry;
  }

  #createCards() {
    if (!this.textures.length) return [];
    // Répète la liste si elle est trop courte pour boucler sans trou.
    const slots = this.textures.length * Math.ceil(MIN_SLOTS / this.textures.length);
    return Array.from({ length: slots }, (_, i) => {
      const { texture, aspect } = this.textures[i % this.textures.length];
      const material = new THREE.ShaderMaterial({
        vertexShader: cardVertex,
        fragmentShader: cardFragment,
        transparent: true,
        depthTest: false,
        uniforms: {
          uMap: { value: texture },
          uMapAspect: aspect,
          uRadius: { value: this.options.radius },
          uSize: { value: new THREE.Vector2(1, 1) },
        },
      });
      const card = new THREE.Mesh(this.geometry, material);
      this.scene.add(card);
      return card;
    });
  }

  #resize() {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (!width || !height) return;
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    const buffer = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.renderTarget.setSize(buffer.x, buffer.y);

    Object.assign(this.camera, {
      left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2,
    });
    this.camera.updateProjectionMatrix();

    const { ratio: cardRatio } = this.options;
    this.cardHeight = Math.min(height * CARD_HEIGHT, (width * 0.8) / cardRatio);
    this.cards.forEach((card) => this.setCardSize(card, this.cardHeight * cardRatio, this.cardHeight));
    this.layout();
    this.dirty = true;
    // Redessine tout de suite : changer la taille du canvas l'efface.
    this.render();
  }

  #listen() {
    this.listeners = new AbortController();
    const { signal } = this.listeners;
    const el = this.container;

    el.addEventListener('wheel', (event) => {
      if (event.ctrlKey) return; // zoom
      event.preventDefault();
      if (this.locked || this.drag || !event.deltaY) return;
      const unit = [1, 16, this.height][event.deltaMode];
      this.wheel ??= { from: Math.round(this.target) };
      this.target += (event.deltaY * unit) / (this.height * PITCH);
      clearTimeout(this.wheel.timer);
      this.wheel.timer = setTimeout(() => this.#endWheel(), WHEEL_END);
    }, { signal, passive: false });

    el.addEventListener('keydown', (event) => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      this.go(step);
    }, { signal });

    el.addEventListener('pointerdown', (event) => {
      if (this.drag || event.button !== 0) return;
      if (!this.locked) {
        clearTimeout(this.wheel?.timer);
        this.wheel = null;
        this.target = this.position;
      }
      this.drag = { id: event.pointerId, tap: true, locked: this.locked, x: event.clientX, y: event.clientY, from: this.position, speed: 0, time: event.timeStamp, last: event.clientY };
      el.setPointerCapture(event.pointerId);
    }, { signal });

    el.addEventListener('pointermove', (event) => {
      const { drag } = this;
      if (drag?.id !== event.pointerId) return;
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > TAP_DISTANCE) drag.tap = false;
      const pitch = this.height * PITCH;
      const dt = Math.max(event.timeStamp - drag.time, 1);
      drag.speed = (drag.last - event.clientY) / pitch / dt;
      drag.time = event.timeStamp;
      drag.last = event.clientY;
      if (drag.locked) {
        if (!drag.tap) this.onLockedDrag(event.clientY - drag.y);
        return;
      }
      this.target = drag.from + (drag.y - event.clientY) / pitch;
    }, { signal });

    const release = (event) => {
      const { drag } = this;
      if (drag?.id !== event.pointerId) return;
      this.drag = null;
      const speed = event.timeStamp - drag.time < 80 ? drag.speed : 0;
      if (drag.locked) {
        // Vitesse en px/s, positive vers le bas.
        this.onLockedRelease(-speed * this.height * PITCH * 1000, event.type === 'pointercancel');
      } else {
        const flick = speed * 180;
        this.target = Math.round(this.target + THREE.MathUtils.clamp(flick, -1, 1));
      }
      if (drag.tap && event.type === 'pointerup') this.onTap(event);
    };
    el.addEventListener('pointerup', release, { signal });
    el.addEventListener('pointercancel', release, { signal });
  }

  // Fin du scroll : la capsule la plus proche se centre. Un cran de molette
  // seul ne couvre pas une demi-carte, il doit pourtant faire avancer.
  #endWheel() {
    if (!this.wheel) return;
    const { from, timer } = this.wheel;
    clearTimeout(timer);
    this.wheel = null;
    const moved = this.target - from;
    const steps = Math.abs(moved) < SNAP_THRESHOLD ? 0 : Math.max(1, Math.round(Math.abs(moved)));
    this.target = from + Math.sign(moved) * steps;
  }

  #tick(time) {
    const dt = Math.min((time - this.lastTime) / 1000, 0.05);
    this.lastTime = time;

    const { snap, damping } = this.options;
    let omega = snap;
    if (this.drag) omega = SPRING_DRAG;
    else if (this.wheel) omega = SPRING_WHEEL;
    const [next, velocity] = spring(this.position, this.velocity, this.target, omega, dt, omega === snap ? damping : 1);
    this.velocity = velocity;

    if (Math.abs(next - this.position) > 1e-6) this.dirty = true;
    this.position = next;
    this.update(dt);
    this.render();
  }

  render() {
    if (!this.dirty || !this.height) return;
    this.dirty = false;
    this.placeCards();
    this.renderer.setRenderTarget(this.renderTarget);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.screenScene, this.camera);
  }
}
