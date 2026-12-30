import * as THREE from 'three';
import LiquidCarouselScene, { PITCH, spring } from './LiquidCarouselScene';
import drawInfo, { measureInfo, TEXT_FONT, TITLE_FONT } from './drawInfo';
import { cardVertex } from './shaders';

const SPRING_OPEN = 5.5;
const REVEAL_AT = 0.3; // ouverture à partir de laquelle les infos montent
const FOOTER = 72; // px réservés au bouton de fermeture

const infoFragment = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv;
void main() {
  gl_FragColor = texture2D(uMap, vUv);
}`;

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/**
 * Version 2 : un clic place la pochette en haut de l'écran et fait monter ses
 * infos à travers le verre.
 * `items` : [{ src, title, subtitle, text, accent, rows: [[libellé, valeur]],
 *   tracks: [{ title, artist, duration }] }]
 */
export default class LiquidCarouselDetailScene extends LiquidCarouselScene {
  constructor(container, items, options, onSelect = () => {}) {
    super(container, items.map(({ src }) => src), options);
    this.items = items;
    this.onSelect = onSelect;
    this.selected = null; // index de carte, conservé pendant la fermeture
    this.pending = null;
    this.open = { value: 0, velocity: 0, target: 0 };
    this.reveal = { value: 0, velocity: 0, target: 0 };
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    this.infoCanvas = document.createElement('canvas');
    this.infoMaterial = new THREE.ShaderMaterial({
      vertexShader: cardVertex,
      fragmentShader: infoFragment,
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      uniforms: { uMap: { value: null } },
    });
    this.info = new THREE.Mesh(this.geometry, this.infoMaterial);
    this.info.renderOrder = 2;
    this.info.visible = false;
    this.scene.add(this.info);
    this.layout();

    // Le canvas a besoin des polices déjà chargées.
    Promise.allSettled([
      document.fonts.load(`400 20px ${TITLE_FONT}`),
      document.fonts.load(`400 20px ${TEXT_FONT}`),
      document.fonts.load(`500 20px ${TEXT_FONT}`),
    ]).then(() => !this.disposed && this.#drawInfo());

    const { signal } = this.listeners;
    container.addEventListener('pointermove', (event) => {
      if (this.drag) return;
      container.style.cursor = this.locked || this.#cardAt(event) !== null ? 'pointer' : '';
    }, { signal });
    container.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (!this.locked) this.select(this.#nearest());
    }, { signal });
  }

  select(index) {
    if (this.selected !== null && this.selected !== index) {
      this.pending = index; // attend que la précédente soit rangée
      return;
    }
    this.pending = null;
    this.selected = index;
    this.target = Math.round(this.position + this.slotOf(index));
    this.wheel = null;
    this.locked = true;
    this.open.target = 1;
    this.#drawInfo();
    this.onSelect(this.items[index % this.items.length]);
  }

  close() {
    if (!this.locked) return;
    this.locked = false;
    this.open.target = 0;
    this.container.style.cursor = '';
    this.onSelect(null);
  }

  dispose() {
    this.infoMaterial.uniforms.uMap.value?.dispose();
    this.infoMaterial.dispose();
    super.dispose();
  }

  onTap(event) {
    if (this.locked) {
      this.close();
      return;
    }
    const index = this.#cardAt(event);
    if (index !== null) this.select(index);
  }

  layout() {
    if (!this.items) return; // appelé une première fois par le constructeur parent
    this.#measureDetail();
    this.#drawInfo();
  }

  // Place de la pochette ouverte et de ses infos. Quand le contenu est long,
  // la pochette rétrécit avant le texte, pour qu'il reste lisible.
  #measureDetail(item) {
    const { width, height } = this;
    const style = getComputedStyle(this.container);
    const safeTop = parseFloat(style.getPropertyValue('--safe-top')) || 0;
    const safeBottom = parseFloat(style.getPropertyValue('--safe-bottom')) || 0;
    const { ratio } = this.options;
    const split = width >= 640 && height < 520;
    const top = safeTop + clamp(height * 0.04, 12, 40);
    const gap = clamp(height * 0.03, 10, 28);
    const smallest = height * 0.24;

    const fit = (size) => {
      const infoTop = Math.round(top + size + gap);
      // Aligné sur la pochette, sauf si elle est trop étroite pour du texte.
      const narrow = Math.min(width - 32, 420);
      let column = size * ratio >= 300 ? size * ratio : narrow;
      if (split) column = Math.min(width - 48, 760);
      return {
        size,
        split,
        column,
        infoTop,
        y: height / 2 - top - size / 2,
        infoHeight: Math.max(1, Math.floor(height - infoTop - safeBottom - FOOTER)),
      };
    };

    this.detail = fit(Math.min(height * 0.46, (width - 32) / ratio));
    while (item && this.detail.size > smallest
      && measureInfo(this.infoCanvas, item, this.detail.column, split) > this.detail.infoHeight) {
      this.detail = fit(Math.max(smallest, this.detail.size - 8));
    }
  }

  #drawInfo() {
    if (this.selected === null) return;
    const item = this.items[this.selected % this.items.length];
    this.#measureDetail(item);
    const { infoHeight: height, column, split } = this.detail;
    drawInfo(this.infoCanvas, item, {
      width: this.width, height, column, split, ratio: this.renderer.getPixelRatio(),
    });
    // La taille peut changer : une texture neuve évite une mise à jour partielle.
    const uniform = this.infoMaterial.uniforms.uMap;
    uniform.value?.dispose();
    uniform.value = new THREE.CanvasTexture(this.infoCanvas);
    uniform.value.premultiplyAlpha = true;
    uniform.value.generateMipmaps = false;
    uniform.value.minFilter = THREE.LinearFilter;
    this.info.scale.set(this.width, height, 1);
    this.dirty = true;
  }

  #nearest() {
    const slots = this.cards.map((_, i) => Math.abs(this.slotOf(i)));
    return slots.indexOf(Math.min(...slots));
  }

  // Carte sous le pointeur, en suivant la même réfraction que le shader.
  #cardAt({ clientX, clientY }) {
    const rect = this.container.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * 2 - 1;
    const py = 1 - ((clientY - rect.top) / rect.height) * 2;
    const { zone, strength, flare } = this.options;
    const e = clamp((Math.abs(py) - 1 + zone) / zone, 0, 1);
    const lens = 1 - Math.sqrt(1 - e * e);
    const x = px * (1 - flare * lens) * (this.width / 2);
    const y = (py - Math.sign(py) * strength * lens) * (this.height / 2);
    const index = this.cards.findIndex(({ visible, position, scale }) => visible
      && Math.abs(x) <= scale.x / 2 && Math.abs(y - position.y) <= scale.y / 2);
    return index < 0 ? null : index;
  }

  #animate(state, dt) {
    if (state.value === state.target) return;
    let [value, velocity] = this.reducedMotion.matches
      ? [state.target, 0]
      : spring(state.value, state.velocity, state.target, SPRING_OPEN, dt);
    if (Math.abs(value - state.target) < 2e-4 && Math.abs(velocity) < 2e-3) {
      [value, velocity] = [state.target, 0];
    }
    Object.assign(state, { value, velocity });
    this.dirty = true;
  }

  update(dt) {
    const { open, reveal } = this;
    this.#animate(open, dt);
    reveal.target = open.target && open.value > REVEAL_AT ? 1 : 0;
    this.#animate(reveal, dt);

    if (this.selected !== null && !open.target) {
      const next = this.pending;
      if (next !== null ? open.value < 0.06 && reveal.value < 0.06 : !open.value && !reveal.value) {
        this.#release();
        if (next !== null) this.select(next);
      }
    }
  }

  #release() {
    const card = this.cards[this.selected];
    card.renderOrder = 0;
    this.setCardSize(card, this.cardHeight * this.options.ratio, this.cardHeight);
    this.selected = null;
    this.pending = null;
    this.dirty = true;
  }

  placeCards() {
    super.placeCards();
    if (!this.items) return;
    const open = this.open.value;
    const reveal = this.reveal.value;
    const { height, detail } = this;

    // Le verre du haut s'efface devant la pochette, celui du bas seulement une
    // fois les infos passées au travers.
    this.glass.uniforms.uAmount.value.set(1 - smoothstep(reveal, 0.7, 1), 1 - smoothstep(open, 0.35, 1));

    this.info.visible = this.selected !== null && reveal > 0;
    if (this.selected === null) return;

    const center = this.slotOf(this.selected);
    this.cards.forEach((card, i) => {
      if (i === this.selected) return;
      card.position.y -= Math.sign(this.slotOf(i) - center) * open * height;
    });

    const card = this.cards[this.selected];
    const size = lerp(this.cardHeight, detail.size, open);
    card.renderOrder = 1;
    card.visible = true;
    card.position.y = lerp(-center * height * PITCH, detail.y, open);
    this.setCardSize(card, size * this.options.ratio, size);

    const settled = height / 2 - detail.infoTop - detail.infoHeight / 2;
    this.info.position.y = lerp(settled - height * 0.75, settled, reveal);
  }
}
