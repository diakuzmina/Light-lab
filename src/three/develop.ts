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
uniform sampler2D tSrc;
uniform float uExposure;
uniform vec3 uWB;
varying vec2 vUv;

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
void main() {
  vec3 hdr = texture2D(tSrc, vUv).rgb;
  vec3 c = hdr * uExposure * uWB;
  c = ACESFilmic(c);
  gl_FragColor = vec4(sRGBEncode(c), 1.0);
}
`

export function createDevelopPass() {
  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      tSrc: { value: null },
      uExposure: { value: 1 },
      uWB: { value: new THREE.Vector3(1, 1, 1) },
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
    render(gl: THREE.WebGLRenderer, src: THREE.Texture, target: THREE.WebGLRenderTarget | null, exposure: number, wb: [number, number, number]) {
      material.uniforms.tSrc.value = src
      material.uniforms.uExposure.value = exposure
      material.uniforms.uWB.value.set(...wb)
      gl.setRenderTarget(target)
      gl.render(scene, camera)
    },
    dispose() {
      material.dispose()
      geometry.dispose()
    },
  }
}

export function createHdrTarget(w: number, h: number, samples = 4) {
  return new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    samples,
    depthBuffer: true,
  })
}

export function createLdrTarget(w: number, h: number) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false })
  return rt
}
