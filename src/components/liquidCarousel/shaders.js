export const cardVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Image "cover" à coins arrondis, découpée par une distance signée (bords toujours nets).
export const cardFragment = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uSize;        // taille de la carte, en pixels
uniform float uMapAspect;
uniform float uRadius;     // fraction du petit côté, 0.5 = gélule
varying vec2 vUv;

void main() {
  float aspect = uSize.x / uSize.y;
  vec2 cover = uMapAspect > aspect
    ? vec2(aspect / uMapAspect, 1.0)
    : vec2(1.0, uMapAspect / aspect);
  vec3 color = texture2D(uMap, (vUv - 0.5) * cover + 0.5).rgb;

  vec2 p = abs((vUv - 0.5) * uSize);
  float r = min(uSize.x, uSize.y) * uRadius;
  float d = length(max(p - (uSize * 0.5 - r), 0.0)) - r;
  gl_FragColor = vec4(color, clamp(0.5 - d, 0.0, 1.0));
}`;

export const glassVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// Bords en verre : plus on approche du haut ou du bas, plus la lecture de
// l'image est ramenée vers l'intérieur. Le profil circulaire a une pente
// infinie au bord : l'image s'étire, puis se replie en miroir (l'entonnoir).
// Chaque échantillon correspond à une longueur d'onde, réfractée différemment :
// leur somme donne à la fois le flou liquide et les franges colorées.
export const glassFragment = /* glsl */ `
#define SAMPLES 40
uniform sampler2D uScene;
uniform float uZone;       // hauteur de la lentille (fraction de la demi-hauteur)
uniform float uStrength;   // étirement vertical
uniform float uFlare;      // évasement horizontal
uniform float uDispersion; // écart entre rouge et bleu
uniform vec2 uAmount;      // intensité du verre : bas, haut
varying vec2 vUv;

float hash(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

vec3 spectrum(float t) {
  vec3 x = (t - vec3(0.12, 0.5, 0.88)) / 0.42;
  return exp(-x * x);
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float e = clamp((abs(p.y) - 1.0 + uZone) / uZone, 0.0, 1.0);

  float amount = p.y < 0.0 ? uAmount.x : uAmount.y;

  if (e <= 0.0 || amount < 0.001) {
    gl_FragColor = vec4(texture2D(uScene, vUv).rgb, 1.0);
    return;
  }

  float lens = amount * (1.0 - sqrt(1.0 - e * e));
  float jitter = hash(gl_FragCoord.xy);
  vec3 sum = vec3(0.0);
  vec3 total = vec3(0.0);

  for (int i = 0; i < SAMPLES; i++) {
    float t = (float(i) + jitter) / float(SAMPLES);
    float bend = lens * (1.0 + (t - 0.5) * uDispersion);
    vec2 q = vec2(p.x * (1.0 - uFlare * bend), p.y - sign(p.y) * uStrength * bend);
    vec3 w = spectrum(t);
    sum += texture2D(uScene, q * 0.5 + 0.5).rgb * w;
    total += w;
  }
  gl_FragColor = vec4(sum / total, 1.0);
}`;
