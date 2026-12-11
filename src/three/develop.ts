import * as THREE from 'three'

/**
 * «Проявка» кадру: лінійне HDR-зображення сцени (кд/м²) → експозиція камери →
 * баланс білого → ACES Filmic → sRGB. Один і той самий шейдер для вʼюпорта, видошукача і знімка,
 * тому все, що видно в редакторі, збігається з кадром.
 */
const vertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const fragment = /* glsl */ `
precision highp float;
precision highp sampler2DShadow;
uniform sampler2D tSrc;
uniform float uExposure;
uniform vec3 uWB;
varying vec2 vUv;

// --- Haze: обʼємне розсіювання (одноразове), промені спотів із тінями й гобо ---
#define PI 3.14159265
#define STEPS 40
uniform float uHaze;
uniform sampler2D tDepth;
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform vec3 uVeil;
uniform float uJitter;
uniform int uSpotCount;
uniform vec3 uSpotPos[4];
uniform vec3 uSpotDir[4];
uniform vec2 uSpotCos[4];
uniform vec3 uSpotCol[4];
uniform mat4 uSpotMat[4];
uniform vec2 uSpotFlags[4];
uniform sampler2DShadow uShadow0;
uniform sampler2DShadow uShadow1;
uniform sampler2DShadow uShadow2;
uniform sampler2DShadow uShadow3;
uniform sampler2D uMap0;
uniform sampler2D uMap1;
uniform sampler2D uMap2;
uniform sampler2D uMap3;
uniform vec4 uPrism;
uniform vec4 uFrame;
uniform float uAssist;
uniform vec4 uAssistFrame;

float hg(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(max(1e-4, 1.0 + g2 - 2.0 * g * c), 1.5));
}

vec3 spotIn(int i, vec3 p, vec3 rd, sampler2DShadow sm, sampler2D mp) {
  vec3 L = p - uSpotPos[i];
  float d2 = max(dot(L, L), 0.01);
  vec3 l = L * inversesqrt(d2);
  float c = dot(l, uSpotDir[i]);
  float cone = smoothstep(uSpotCos[i].x, uSpotCos[i].y, c);
  if (cone <= 0.0) return vec3(0.0);
  vec3 v = uSpotCol[i] * cone / d2 * hg(dot(l, -rd), 0.55);
  if (uSpotFlags[i].x > 0.5 || uSpotFlags[i].y > 0.5) {
    vec4 sc = uSpotMat[i] * vec4(p, 1.0);
    sc.xyz /= sc.w;
    bool inside = sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0 && sc.z < 1.0;
    if (uSpotFlags[i].x > 0.5 && inside) v *= texture(sm, vec3(sc.xy, sc.z - 0.0008));
    if (uSpotFlags[i].y > 0.5) v *= inside ? texture2D(mp, sc.xy).rgb : vec3(0.0);
  }
  return v;
}

// interleaved gradient noise — рівномірніший за білий шум
float hash(vec2 p) { return fract(52.9829189 * fract(0.06711056 * p.x + 0.00583715 * p.y) + uJitter); }

vec3 applyHaze(vec3 hdr) {
  float depth = texture2D(tDepth, vUv).r;
  vec4 vp = uInvProj * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vp /= vp.w;
  vec3 wp = (uCamWorld * vec4(vp.xyz, 1.0)).xyz;
  vec3 rd = wp - uCamPos;
  float len = min(length(rd), 30.0);
  rd = normalize(rd);
  float T = exp(-uHaze * len);
  // ізотропне розсіяне світло приміщення: L = E0/(4π)·(1 − T)
  vec3 ins = uVeil / (4.0 * PI) * (1.0 - T);
  if (uSpotCount > 0) {
    float dt = len / float(STEPS);
    float j = hash(gl_FragCoord.xy);
    vec3 acc = vec3(0.0);
    for (int k = 0; k < STEPS; k++) {
      float t = (float(k) + j) * dt;
      vec3 p = uCamPos + rd * t;
      vec3 s = vec3(0.0);
      s += spotIn(0, p, rd, uShadow0, uMap0);
      if (uSpotCount > 1) s += spotIn(1, p, rd, uShadow1, uMap1);
      if (uSpotCount > 2) s += spotIn(2, p, rd, uShadow2, uMap2);
      if (uSpotCount > 3) s += spotIn(3, p, rd, uShadow3, uMap3);
      acc += s * exp(-uHaze * t);
    }
    ins += acc * uHaze * dt;
  }
  return hdr * T + ins;
}

vec3 RRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 ACESFilmic(vec3 color) {
  const mat3 ACESInputMat = mat3(
    vec3(0.59719, 0.07600, 0.02840),
    vec3(0.35458, 0.90834, 0.13383),
    vec3(0.04823, 0.01566, 0.83777));
  const mat3 ACESOutputMat = mat3(
    vec3( 1.60475, -0.10208, -0.00327),
    vec3(-0.53108,  1.10813, -0.07276),
    vec3(-0.07367, -0.00605,  1.07602));
  color /= 0.6;
  color = ACESInputMat * color;
  color = RRTAndODTFit(color);
  color = ACESOutputMat * color;
  return clamp(color, 0.0, 1.0);
}
vec3 sRGBEncode(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
vec3 spectrum(float x) {
  // м'яка веселка 0…1: червоний → фіолетовий
  return clamp(vec3(1.5 - abs(4.0 * x - 1.0), 1.5 - abs(4.0 * x - 2.0), 1.5 - abs(4.0 * x - 3.0)), 0.0, 1.0);
}
/* Призма перед обʼєктивом: біля краю кадру — віддзеркалена й розкладена в спектр частина сцени. */
vec3 applyPrism(vec3 hdr) {
  vec2 f = (vUv - uFrame.xy) / uFrame.zw;
  if (f.x < 0.0 || f.y < 0.0 || f.x > 1.0 || f.y > 1.0) return hdr;
  vec2 d = vec2(cos(uPrism.y), sin(uPrism.y));
  // відстань від краю кадру вздовж d (0 — край, що закритий призмою)
  float s = dot(f - 0.5, -d) + 0.5 * (abs(d.x) + abs(d.y));
  float cov = uPrism.z;
  float m = 1.0 - smoothstep(cov * 0.7, cov * 1.08, s);
  if (m <= 0.0) return hdr;
  vec2 dirUv = -d * uFrame.zw;
  vec2 tang = vec2(-d.y, d.x) * uFrame.zw;
  // дзеркальне відображення відносно ребра призми
  vec2 refl = vUv + dirUv * 2.0 * (cov - s);
  float disp = uPrism.w * 0.045;
  vec3 acc = vec3(0.0);
  for (int i = -2; i <= 2; i++) {
    vec2 o = tang * float(i) * 0.006;
    acc.r += texture2D(tSrc, clamp(refl + o + dirUv * disp, 0.0, 1.0)).r;
    acc.g += texture2D(tSrc, clamp(refl + o, 0.0, 1.0)).g;
    acc.b += texture2D(tSrc, clamp(refl + o - dirUv * disp, 0.0, 1.0)).b;
  }
  acc /= 5.0;
  float lum = dot(acc, vec3(0.2126, 0.7152, 0.0722));
  // веселкова смуга вздовж ребра, яскравіша на світлих ділянках
  float band = exp(-pow((s - cov * 0.85) / (cov * 0.18 + 1e-3), 2.0));
  vec3 rainbow = spectrum(clamp((s / max(cov, 1e-3)) * 1.25 - 0.1, 0.0, 1.0)) * band * lum * uPrism.w * 2.5;
  vec3 ghost = acc * uPrism.x + rainbow * uPrism.x;
  return mix(hdr, hdr * (1.0 - 0.35 * uPrism.x) + ghost, m);
}
/*
 * Допоміжні режими кадру.
 * Зебра: смуги там, де яскравість ≥ 95% або канал у кліпінгу.
 * False color: зони в ступенях відносно середнього сірого (лінійне 0.18 = правильна експозиція картки 18%).
 */
vec3 assist(vec3 outc, vec3 lin, vec3 tone) {
  float luma = dot(outc, vec3(0.2126, 0.7152, 0.0722));
  bool clip = max(tone.r, max(tone.g, tone.b)) >= 0.995;
  if (uAssist < 1.5) {
    if (luma >= 0.95 || clip) {
      float s = step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) / 10.0));
      return mix(outc, vec3(0.886, 0.137, 0.102), s * 0.9);
    }
    return outc;
  }
  float st = log2(max(dot(lin, vec3(0.2126, 0.7152, 0.0722)) / 0.18, 1e-5));
  vec3 g = vec3(luma * 0.85);
  if (clip) return vec3(0.886, 0.137, 0.102);         // кліпінг
  if (st < -5.0) return vec3(0.36, 0.16, 0.52);       // провал у чорне
  if (st < -3.5) return vec3(0.12, 0.30, 0.82);       // глибокі тіні
  if (st < -2.5) return vec3(0.11, 0.54, 0.60);       // тіні з деталями
  if (st > -0.5 && st < 0.5) return vec3(0.25, 0.74, 0.25); // середній сірий ±½ ступеня
  if (st > 0.7 && st < 1.3) return vec3(0.91, 0.54, 0.66);  // шкіра: +1 ступінь
  if (st > 2.3) return vec3(0.90, 0.82, 0.23);        // світла майже без деталей
  return g;
}

void main() {
  vec3 hdr = texture2D(tSrc, vUv).rgb;
  // запасний half-float буфер (пристрої без float): яскраві відблиски переповнюються (Inf),
  // а Inf/NaN після тон-мапінгу дають чорні плями. Переповнення = пересвіт, тож обмежуємо.
  hdr = mix(hdr, vec3(65504.0), vec3(isnan(hdr)));
  hdr = clamp(hdr, vec3(0.0), vec3(65504.0));
  if (uHaze > 0.0) hdr = applyHaze(hdr);
  if (uPrism.x > 0.0) hdr = applyPrism(hdr);
  vec3 lin = hdr * uExposure * uWB;
  vec3 tone = ACESFilmic(lin);
  vec3 outc = sRGBEncode(tone);
  if (uAssist > 0.5) {
    vec2 f = (vUv - uAssistFrame.xy) / uAssistFrame.zw;
    if (f.x >= 0.0 && f.y >= 0.0 && f.x <= 1.0 && f.y <= 1.0) outc = assist(outc, lin, tone);
  }
  gl_FragColor = vec4(outc, 1.0);
}
`

export interface HazeSpot {
  light: THREE.SpotLight
}

export interface HazeParams {
  /** коефіцієнт розсіювання, 1/м */
  sigma: number
  /** скалярна освітленість розсіяного світла, лк */
  veil: number
  spots: THREE.SpotLight[]
  camera: THREE.Camera
  depth: THREE.Texture | null
}

export interface PrismParams {
  enabled: boolean
  strength: number
  angle: number
  coverage: number
  dispersion: number
  /** прямокутник кадру в UV вʼюпорта */
  frame?: [number, number, number, number]
}

export interface AssistParams {
  /** 1 — зебра, 2 — false color */
  mode: number
  frame?: [number, number, number, number]
}

const v3 = () => [0, 1, 2, 3].map(() => new THREE.Vector3())

export function createDevelopPass() {
  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      tSrc: { value: null },
      uExposure: { value: 1 },
      uWB: { value: new THREE.Vector3(1, 1, 1) },
      uHaze: { value: 0 },
      tDepth: { value: null },
      uInvProj: { value: new THREE.Matrix4() },
      uCamWorld: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
      uVeil: { value: new THREE.Vector3() },
      uJitter: { value: 0 },
      uSpotCount: { value: 0 },
      uSpotPos: { value: v3() },
      uSpotDir: { value: v3() },
      uSpotCos: { value: [0, 1, 2, 3].map(() => new THREE.Vector2()) },
      uSpotCol: { value: v3() },
      uSpotMat: { value: [0, 1, 2, 3].map(() => new THREE.Matrix4()) },
      uSpotFlags: { value: [0, 1, 2, 3].map(() => new THREE.Vector2()) },
      uShadow0: { value: null },
      uShadow1: { value: null },
      uShadow2: { value: null },
      uShadow3: { value: null },
      uMap0: { value: null },
      uMap1: { value: null },
      uMap2: { value: null },
      uMap3: { value: null },
      uPrism: { value: new THREE.Vector4() },
      uFrame: { value: new THREE.Vector4(0, 0, 1, 1) },
      uAssist: { value: 0 },
      uAssistFrame: { value: new THREE.Vector4(0, 0, 1, 1) },
    },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  })
  const geometry = new THREE.BufferGeometry()
  // повноекранний трикутник
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  const scene = new THREE.Scene()
  scene.add(mesh)
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  return {
    material,
    render(gl: THREE.WebGLRenderer, src: THREE.Texture, target: THREE.WebGLRenderTarget | null, exposure: number, wb: [number, number, number], haze?: HazeParams, prism?: PrismParams, assist?: AssistParams) {
      const u = material.uniforms
      u.uAssist.value = assist ? assist.mode : 0
      if (assist) u.uAssistFrame.value.set(...(assist.frame ?? [0, 0, 1, 1]))
      if (prism && prism.enabled && prism.strength > 0) {
        u.uPrism.value.set(prism.strength, (prism.angle * Math.PI) / 180, prism.coverage, prism.dispersion)
        u.uFrame.value.set(...(prism.frame ?? [0, 0, 1, 1]))
      } else u.uPrism.value.set(0, 0, 0, 0)
      u.tSrc.value = src
      u.uExposure.value = exposure
      u.uWB.value.set(...wb)
      u.uHaze.value = haze && haze.depth && haze.sigma > 0 ? haze.sigma : 0
      if (haze && u.uHaze.value > 0) {
        const cam = haze.camera
        cam.updateMatrixWorld()
        u.tDepth.value = haze.depth
        u.uInvProj.value.copy((cam as THREE.PerspectiveCamera).projectionMatrixInverse)
        u.uCamWorld.value.copy(cam.matrixWorld)
        u.uCamPos.value.setFromMatrixPosition(cam.matrixWorld)
        u.uVeil.value.setScalar(haze.veil)
        u.uJitter.value = (u.uJitter.value + 0.618) % 10
        const n = Math.min(4, haze.spots.length)
        u.uSpotCount.value = n
        for (let i = 0; i < 4; i++) {
          const l = haze.spots[i]
          const shadowTex = l && l.castShadow ? (l.shadow.map?.depthTexture ?? null) : null
          u['uShadow' + i].value = shadowTex
          u['uMap' + i].value = l?.map ?? null
          if (!l) continue
          l.updateMatrixWorld()
          l.target.updateMatrixWorld()
          const pos = u.uSpotPos.value[i].setFromMatrixPosition(l.matrixWorld)
          u.uSpotDir.value[i].setFromMatrixPosition(l.target.matrixWorld).sub(pos).normalize()
          u.uSpotCos.value[i].set(Math.cos(l.angle), Math.cos(l.angle * (1 - l.penumbra)))
          u.uSpotCol.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity)
          u.uSpotMat.value[i].copy(l.shadow.matrix)
          u.uSpotFlags.value[i].set(shadowTex ? 1 : 0, l.map && l.castShadow ? 1 : 0)
        }
      }
      gl.setRenderTarget(target)
      gl.render(scene, camera)
    },
    dispose() {
      material.dispose()
      geometry.dispose()
    },
  }
}

/** 32-бітний буфер, якщо пристрій уміє в нього рендерити: фізичні яскравості
 *  під жорстким світлом виходять за межу half-float (65504) і дають плями. */
let floatOk: boolean | null = null
export function hdrType(gl?: THREE.WebGLRenderer): THREE.TextureDataType {
  if (floatOk === null && gl) floatOk = gl.extensions.has('EXT_color_buffer_float')
  return floatOk ? THREE.FloatType : THREE.HalfFloatType
}

export function createHdrTarget(w: number, h: number, samples = 4) {
  // depthTexture — для haze (відновлення світових координат пікселя)
  const depthTexture = new THREE.DepthTexture(w, h)
  depthTexture.type = THREE.UnsignedIntType
  return new THREE.WebGLRenderTarget(w, h, {
    type: hdrType(),
    format: THREE.RGBAFormat,
    samples,
    depthBuffer: true,
    depthTexture,
  })
}

export function createLdrTarget(w: number, h: number) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false })
  return rt
}
