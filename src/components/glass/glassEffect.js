import {
  LinearFilter, Mesh, NoColorSpace, OrthographicCamera, PlaneGeometry, Scene,
  ShaderMaterial, Texture, TextureLoader, Vector2, WebGLRenderer, WebGLRenderTarget,
} from 'three';

export const GLASS_DEFAULTS = {
  intensity: 1,       // 0 = original image, 1 = full effect
  columns: 7.1,       // vertical flutes across the width
  ribs: 54,           // horizontal ribs over the height
  refraction: 0.09,   // vertical reach of a rib, as a fraction of the height
  flatten: 0.94,      // 1 = each flute samples a single x of the image
  edge: 0.9,          // folding of the image along the flute edges
  irregularity: 0.95, // 0 = evenly spaced ribs
  dispersion: 0.2,    // red / blue separation
  grain: 0.35,        // fine horizontal striations
  relief: 0.42,       // engraved outline of the ribs, visible even on flat colours
  sharpness: 1.4,     // halo around the edges
  speed: 0.25,        // 0 = still
};

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Pass 1: refraction. Lengths are in units of the canvas height.
const refractionShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uResolution;
  uniform float uImageAspect, uTime;
  uniform float intensity, columns, ribs, refraction, flatten, edge;
  uniform float irregularity, dispersion, grain, relief;
  varying vec2 vUv;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1, 0)), f.x),
      mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }

  // Displacement caused by the glass at point p (xy) and its shading (z).
  vec3 lens(vec2 p, float aspect) {
    // Vertical flute: u goes from -1 to 1 across it.
    float width = aspect / columns;
    float cx = (p.x - aspect * 0.5) / width;
    float column = floor(cx);
    float u = fract(cx) * 2.0 - 1.0;
    float au = abs(u);
    float side = u < 0.0 ? -1.0 : 1.0;

    // Uneven ribs. The noise is constant inside a flute and only slides
    // towards the neighbour's value at the edge, which bends the rib ends.
    float nx = column + 0.5 * side * pow(au, 22.0);
    float wobble = noise(vec2(nx * 1.7 + 11.0, p.y * 7.0 + uTime * 0.35))
                 + 0.35 * noise(vec2(nx * 2.3 + 47.0, p.y * 19.0 - uTime * 0.5));
    float v = fract(p.y * ribs + wobble * irregularity * ribs * 0.075) * 2.0 - 1.0;

    // Each rib is a capsule; r is the vector from its axis, 1 at its outline.
    float hx = width * 0.5;
    float hy = 0.5 / ribs;
    float cap = hy * 0.86;
    float axis = max(hx * 0.9 - cap, 0.0);
    float x = u * hx;
    vec2 r = vec2(x - clamp(x, -axis, axis), v * hy) / cap;
    float len = length(r);
    // Past the outline the glass slopes back, folding the image on itself.
    float slope = len < 1.0 ? pow(len, 1.35) : cos((len - 1.0) * 3.14159);
    vec2 bend = r / max(len, 1e-4) * slope;

    vec2 d;
    d.x = -x * flatten
        + side * pow(au, 16.0) * edge * width
        + bend.x * edge * width * 0.22;
    // Extra pleats in the thin strip between two flutes.
    d.x += side * sin((au - 0.9) * 94.0) * smoothstep(0.9, 0.93, au) * edge * width * 0.35;
    d.y = bend.y * refraction;
    d.y += (fract(p.y * ribs * 7.0) - 0.5) * grain * refraction * 0.3;

    // Light comes from above: each rib is lit on top and dark underneath.
    float rim = exp(-pow((len - 1.0) / 0.13, 2.0));
    float crease = exp(-pow((au - 0.965) / 0.012, 2.0));
    float shade = -0.75 * rim + 0.22 * v * smoothstep(1.0, 0.3, len) - 0.5 * crease;
    return vec3(d, shade * relief) * intensity;
  }

  // object-fit: cover, with mirrored borders.
  vec2 cover(vec2 p, float aspect) {
    vec2 uv = vec2(p.x / aspect, p.y) - 0.5;
    uv *= aspect > uImageAspect
      ? vec2(1.0, uImageAspect / aspect)
      : vec2(aspect / uImageAspect, 1.0);
    uv = abs(uv + 0.5);
    return 1.0 - abs(1.0 - uv);
  }

  void main() {
    float aspect = uResolution.x / uResolution.y;
    vec3 color = vec3(0.0);
    // 2x2 supersampling: the folds are thinner than a pixel.
    for (int i = 0; i < 4; i++) {
      vec2 jitter = (vec2(float(i % 2), float(i / 2)) - 0.5) * 0.5;
      vec2 p = (vUv + jitter / uResolution) * vec2(aspect, 1.0);
      vec3 glass = lens(p, aspect);
      vec2 d = glass.xy;
      vec3 c;
      c.r = texture2D(uMap, cover(p + d * (1.0 - dispersion), aspect)).r;
      c.g = texture2D(uMap, cover(p + d, aspect)).g;
      c.b = texture2D(uMap, cover(p + d * (1.0 + dispersion), aspect)).b;
      color += c * (1.0 + glass.z);
    }
    gl_FragColor = vec4(color * 0.25, 1.0);
  }
`;

// Pass 2: unsharp mask, for the engraved outlines.
const sharpenShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uResolution;
  uniform float sharpness, intensity;
  varying vec2 vUv;
  void main() {
    vec2 px = max(1.0, uResolution.y / 1350.0) / uResolution;
    vec3 c = texture2D(uMap, vUv).rgb;
    vec3 blur = (
      texture2D(uMap, vUv + vec2(px.x, 0.0)).rgb +
      texture2D(uMap, vUv - vec2(px.x, 0.0)).rgb +
      texture2D(uMap, vUv + vec2(0.0, px.y)).rgb +
      texture2D(uMap, vUv - vec2(0.0, px.y)).rgb) * 0.25;
    gl_FragColor = vec4(clamp(c + (c - blur) * sharpness * intensity, 0.0, 1.0), 1.0);
  }
`;

/**
 * Renders an image seen through fluted glass into a canvas.
 * The canvas must be sized by CSS; its resolution follows automatically.
 */
export function createGlassEffect(canvas, options = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: false });
  const target = new WebGLRenderTarget(1, 1, { depthBuffer: false });
  const resolution = new Vector2(1, 1);
  const values = Object.fromEntries(
    Object.entries({ ...GLASS_DEFAULTS, ...options }).map(([k, value]) => [k, { value }])
  );
  const shared = { ...values, uResolution: { value: resolution } };
  const material = (fragmentShader, uniforms) => new ShaderMaterial({
    vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false,
  });
  const refraction = material(refractionShader, {
    ...shared, uMap: { value: null }, uImageAspect: { value: 1 }, uTime: { value: 0 },
  });
  const sharpen = material(sharpenShader, { ...shared, uMap: { value: target.texture } });

  const camera = new OrthographicCamera();
  const geometry = new PlaneGeometry(2, 2);
  const quad = new Mesh(geometry, refraction);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);

  let frame = 0;
  let last = 0;
  let visible = true;
  let disposed = false;
  let request = 0;

  function draw(now) {
    frame = 0;
    const { uMap, uTime } = refraction.uniforms;
    if (!uMap.value) return;
    if (last) uTime.value += Math.min((now - last) / 1000, 0.1) * values.speed.value;
    last = now;
    quad.material = refraction;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    quad.material = sharpen;
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    if (values.speed.value > 0) invalidate();
    else last = 0;
  }

  function invalidate() {
    if (!frame && visible && !disposed) frame = requestAnimationFrame(draw);
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    renderer.getDrawingBufferSize(resolution);
    target.setSize(resolution.x, resolution.y);
    invalidate();
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  const visibilityObserver = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    last = 0;
    invalidate();
  });
  visibilityObserver.observe(canvas);

  function show(texture) {
    // Colours go through untouched, and the folds need the full resolution.
    texture.colorSpace = NoColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = LinearFilter;
    texture.needsUpdate = true;
    refraction.uniforms.uMap.value?.dispose();
    refraction.uniforms.uMap.value = texture;
    const { width, height } = texture.image;
    refraction.uniforms.uImageAspect.value = width / height;
    invalidate();
  }

  return {
    /** Accepts a URL, or an already loaded image or canvas. */
    async setImage(source) {
      const id = ++request;
      const texture = typeof source === 'string'
        ? await new TextureLoader().loadAsync(source)
        : new Texture(source);
      // Ignore an image that finished loading after a newer request.
      if (disposed || id !== request) texture.dispose();
      else show(texture);
    },
    setOptions(next) {
      for (const [key, value] of Object.entries(next)) {
        if (key in values && value !== undefined) values[key].value = value;
      }
      invalidate();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      refraction.uniforms.uMap.value?.dispose();
      refraction.dispose();
      sharpen.dispose();
      geometry.dispose();
      target.dispose();
      renderer.dispose();
    },
  };
}
