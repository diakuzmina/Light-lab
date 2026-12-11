/**
 * Обстановка надворі, зібрана з простих частин у кілька обʼєднаних мешів (один на матеріал):
 * дерева з листям, ялини, трава, кущі, доріжки, лавки, ліхтарі, вулиця з будинками, пагорби, море.
 * Звичайні меші без інстансів — їх однаково бачать і вʼюпорт, і точний рендер.
 */
import * as THREE from 'three'
import type { GroundId, SceneryId } from '../../lib/sky'
import {
  FACADE_COUNT, asphaltTex, barkTex, facadeTex, foamTex, grassClumpTex, grassGroundTex, gravelTex, leavesTex, needlesTex,
  paversTex, rng, sandTex, shopfrontTex, snowTex, waveNormalTex,
} from './textures'

/** Накопичувач геометрії: позиції, нормалі, UV, індекси. */
class GB {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  idx: number[] = []
  private v = new THREE.Vector3()
  private n = new THREE.Vector3()
  private nm = new THREE.Matrix3()
  /** Додати геометрію з матрицею; normal — сталий або від позиції; uvScale — масштаб UV. */
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, normal?: THREE.Vector3 | ((p: THREE.Vector3) => THREE.Vector3), uvScale?: [number, number]) {
    const base = this.pos.length / 3
    const p = g.attributes.position
    const nn = g.attributes.normal
    const uv = g.attributes.uv
    this.nm.getNormalMatrix(m)
    for (let i = 0; i < p.count; i++) {
      this.v.fromBufferAttribute(p, i).applyMatrix4(m)
      this.pos.push(this.v.x, this.v.y, this.v.z)
      if (typeof normal === 'function') this.n.copy(normal(this.v))
      else if (normal) this.n.copy(normal)
      else this.n.fromBufferAttribute(nn, i).applyMatrix3(this.nm).normalize()
      this.nor.push(this.n.x, this.n.y, this.n.z)
      this.uv.push(uv.getX(i) * (uvScale?.[0] ?? 1), uv.getY(i) * (uvScale?.[1] ?? 1))
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i))
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i)
  }
  get empty() {
    return this.idx.length === 0
  }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
}

const M4 = () => new THREE.Matrix4()
const Q = new THREE.Quaternion()
const E = new THREE.Euler()
const PLANE = new THREE.PlaneGeometry(1, 1)
const BOX = new THREE.BoxGeometry(1, 1, 1)
const UP = new THREE.Vector3(0, 1, 0)

/** Матеріали обстановки з відбиттям неба (envMap). */
const SKY_LIT = new Set<THREE.MeshStandardMaterial>()
/** Робоче світло у виді для розстановки: обстановка бере освітлення від нього, а не від неба. */
export function outdoorWorkLight(on: boolean) {
  for (const m of SKY_LIT) {
    if (on) {
      m.userData.skyEnv = m.envMap ?? m.userData.skyEnv
      m.envMap = null
    } else if (m.userData.skyEnv) m.envMap = m.userData.skyEnv
    m.userData.dvIbl.value = on ? 1 : 0
  }
}

/** Патч матеріалу: макро-плями проти повторюваності, IBL лише для відблисків, без перевертання нормалі (листя). */
export function patchMaterial(mat: THREE.MeshStandardMaterial, o: { macro?: number; specOnly?: boolean; noFlip?: boolean }) {
  if (o.specOnly) {
    mat.userData.dvIbl = { value: 0 }
    SKY_LIT.add(mat)
    const d = mat.dispose.bind(mat)
    mat.dispose = () => (SKY_LIT.delete(mat), d())
  }
  mat.onBeforeCompile = (sh) => {
    if (o.macro) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vDvW;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvDvW = (modelMatrix * vec4(transformed, 1.0)).xz;')
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vDvW;
float dvH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float dvN(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(dvH(i), dvH(i+vec2(1,0)), f.x), mix(dvH(i+vec2(0,1)), dvH(i+vec2(1,1)), f.x), f.y); }`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
{ float m = dvN(vDvW / 7.0) * 0.55 + dvN(vDvW / 23.0) * 0.45;
  diffuseColor.rgb *= mix(${(1 - o.macro).toFixed(2)}, ${(1 + o.macro * 0.6).toFixed(2)}, m); }`,
        )
    }
    if (o.specOnly) {
      // розсіяне світло неба вже дає hemisphereLight (як і експонометр); IBL — лише для відблисків.
      // У виді для розстановки з робочим світлом dvIbl = 1: обстановку видно, як і решту сцени.
      sh.uniforms.dvIbl = mat.userData.dvIbl
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float dvIbl;')
        .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', 'iblIrradiance += getIBLIrradiance( geometryNormal ) * dvIbl;')
    }
    if (o.noFlip) sh.fragmentShader = sh.fragmentShader.replace('normal *= faceDirection;', '')
  }
  mat.customProgramCacheKey = () => `dv-out-${o.macro ?? 0}-${o.specOnly ? 1 : 0}-${o.noFlip ? 1 : 0}`
  return mat
}

// ---------- рослини ----------

/** Листяне дерево: стовбур, кілька гілок, крона з карток листя. */
function deciduous(r: () => number, x: number, z: number, scale: number, cards: number, trunk: GB, leaves: GB, bare = false) {
  const trunkH = (3 + r() * 2.2) * scale
  const R = (1.9 + r() * 1.3) * scale
  const rad = 0.16 * scale + 0.05
  const t = new THREE.CylinderGeometry(rad * 0.55, rad, trunkH + R * 0.6, 7, 1, true)
  t.translate(0, (trunkH + R * 0.6) / 2, 0)
  trunk.add(t, M4().makeTranslation(x, 0, z), undefined, [2, (trunkH + R) / 2])
  t.dispose()
  const cy = trunkH + R * 0.75
  const c = new THREE.Vector3(x, cy, z)
  // гілки
  const nb = bare ? 7 : 4
  for (let i = 0; i < nb; i++) {
    const a = r() * Math.PI * 2
    const len = R * (0.7 + r() * 0.4)
    const b = new THREE.CylinderGeometry(rad * 0.18, rad * 0.4, len, 5, 1, true)
    b.translate(0, len / 2, 0)
    E.set(0.5 + r() * 0.5, a, 0, 'YXZ')
    const m = M4().compose(new THREE.Vector3(x, trunkH * (0.75 + r() * 0.3), z), Q.setFromEuler(E), new THREE.Vector3(1, 1, 1))
    trunk.add(b, m, undefined, [1, len / 2])
    b.dispose()
  }
  if (bare) return
  const p = new THREE.Vector3()
  const n = new THREE.Vector3()
  for (let i = 0; i < cards; i++) {
    const u = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1)
    if (u.lengthSq() > 1 || u.lengthSq() < 0.01) {
      i--
      continue
    }
    u.normalize()
    const d = R * (0.4 + 0.6 * Math.cbrt(r()))
    p.set(c.x + u.x * d, c.y + u.y * d * 0.78, c.z + u.z * d)
    const s = R * (0.55 + r() * 0.4)
    Q.setFromEuler(E.set(r() * Math.PI * 2, r() * Math.PI * 2, r() * Math.PI * 2))
    // нормаль від центру крони (і трохи вгору): крона освітлюється як обʼємна куля
    n.subVectors(p, c).setY((p.y - c.y) + R * 0.35).normalize()
    leaves.add(PLANE, M4().compose(p, Q, new THREE.Vector3(s, s, 1)), n.clone())
  }
}

/** Ялина: стовбур і яруси хвойних лап, що звисають донизу. */
function conifer(r: () => number, x: number, z: number, scale: number, trunk: GB, needles: GB, tiersN = 11) {
  const H = (7 + r() * 6) * scale
  const t = new THREE.CylinderGeometry(0.05 * scale, 0.22 * scale, H, 7, 1, true)
  t.translate(0, H / 2, 0)
  trunk.add(t, M4().makeTranslation(x, 0, z), undefined, [2, H / 2])
  t.dispose()
  for (let k = 0; k < tiersN; k++) {
    const f = k / tiersN
    const y = H * (0.14 + 0.82 * f)
    const rad = Math.pow(1 - f, 0.9) * H * 0.27 + 0.25 * scale
    const n = Math.round(6 + rad * 3)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.5
      const g = PLANE.clone()
      g.scale(1, 0.55, 1)
      g.translate(0.5, 0, 0)
      g.rotateX(-Math.PI / 2)
      g.rotateZ(-0.25 - r() * 0.25)
      g.rotateY(-a)
      g.scale(rad, 1, rad)
      const nn = new THREE.Vector3(Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6).normalize()
      needles.add(g, M4().makeTranslation(x, y + (r() - 0.5) * 0.15, z), nn)
      g.dispose()
    }
  }
}

/** Кущики трави: дві схрещені картки; нормаль угору (рівне освітлення, як у справжньої трави). */
function grassClumps(r: () => number, n: number, where: () => [number, number] | null, hMin: number, hMax: number, out: GB) {
  for (let i = 0; i < n; i++) {
    const at = where()
    if (!at) continue
    const h = hMin + r() * (hMax - hMin)
    const w = h * (1.1 + r() * 0.6)
    const yaw = r() * Math.PI
    for (let k = 0; k < 2; k++) {
      Q.setFromEuler(E.set(0, yaw + (k * Math.PI) / 2, 0))
      out.add(PLANE, M4().compose(new THREE.Vector3(at[0], h / 2, at[1]), Q, new THREE.Vector3(w, h, 1)), UP)
    }
  }
}

// ---------- предмети ----------

function box(out: GB, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, yaw = 0, uv?: [number, number]) {
  const m = M4().compose(new THREE.Vector3(cx, cy, cz), Q.setFromEuler(E.set(0, yaw, 0)), new THREE.Vector3(sx, sy, sz))
  out.add(BOX, m, undefined, uv)
}

function cyl(out: GB, x: number, y0: number, z: number, h: number, r0: number, r1 = r0) {
  const g = new THREE.CylinderGeometry(r1, r0, h, 10, 1)
  g.translate(x, y0 + h / 2, z)
  out.add(g, M4())
  g.dispose()
}

function bench(out: GB, metal: GB, x: number, z: number, yaw: number) {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const at = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c]
  for (let i = 0; i < 3; i++) {
    const [px, pz] = at(0, -0.18 + i * 0.16)
    box(out, px, 0.45, pz, 1.8, 0.04, 0.12, yaw)
  }
  for (let i = 0; i < 2; i++) {
    const [px, pz] = at(0, 0.26)
    box(out, px, 0.62 + i * 0.16, pz + 0, 1.8, 0.1, 0.035, yaw)
  }
  for (const lx of [-0.75, 0.75]) {
    const [px, pz] = at(lx, 0.03)
    box(metal, px, 0.4, pz, 0.06, 0.8, 0.55, yaw)
  }
}

/** Ліхтар: стовп, кронштейн, плафон; light — світна нижня поверхня плафона. */
function streetLamp(metal: GB, light: GB, x: number, z: number, dirX: number, h = 7.5) {
  cyl(metal, x, 0, z, h, 0.09, 0.06)
  const armL = 1.5
  box(metal, x + (dirX * armL) / 2, h - 0.05, z, armL, 0.07, 0.07)
  box(metal, x + dirX * armL, h - 0.15, z, 0.62, 0.14, 0.3)
  const g = PLANE.clone()
  g.rotateX(Math.PI / 2)
  light.add(g, M4().compose(new THREE.Vector3(x + dirX * armL, h - 0.225, z), new THREE.Quaternion(), new THREE.Vector3(0.55, 1, 0.25)))
  g.dispose()
}

function parkLamp(metal: GB, light: GB, x: number, z: number) {
  cyl(metal, x, 0, z, 3.6, 0.07, 0.05)
  box(metal, x, 3.75, z, 0.34, 0.06, 0.34)
  box(metal, x, 4.12, z, 0.38, 0.05, 0.38)
  const g = new THREE.BoxGeometry(0.28, 0.32, 0.28)
  g.translate(x, 3.94, z)
  light.add(g, M4())
  g.dispose()
}

/** Будинок: чотири стіни з фасадом у світових розмірах (вікна однакові), дах, вітрини. */
function building(walls: GB, roof: GB, shops: GB | null, x0: number, x1: number, z0: number, z1: number, h: number) {
  const W = x1 - x0
  const D = z1 - z0
  const faces: [THREE.Vector3, number, number][] = [
    [new THREE.Vector3((x0 + x1) / 2, h / 2, z1), 0, W],
    [new THREE.Vector3((x0 + x1) / 2, h / 2, z0), Math.PI, W],
    [new THREE.Vector3(x1, h / 2, (z0 + z1) / 2), Math.PI / 2, D],
    [new THREE.Vector3(x0, h / 2, (z0 + z1) / 2), -Math.PI / 2, D],
  ]
  for (const [c, yaw, w] of faces) {
    Q.setFromEuler(E.set(0, yaw, 0))
    walls.add(PLANE, M4().compose(c, Q, new THREE.Vector3(w, h, 1)), undefined, [w / 12, h / 25.6])
    if (shops) {
      const n = new THREE.Vector3(0, 0, 1).applyQuaternion(Q)
      const p = c.clone().addScaledVector(n, 0.06).setY(2)
      shops.add(PLANE, M4().compose(p, Q, new THREE.Vector3(w, 4, 1)), undefined, [w / 12, 1])
    }
  }
  const g = PLANE.clone()
  g.rotateX(-Math.PI / 2)
  roof.add(g, M4().compose(new THREE.Vector3((x0 + x1) / 2, h, (z0 + z1) / 2), new THREE.Quaternion(), new THREE.Vector3(W, 1, D)), undefined, [W / 4, D / 4])
  g.dispose()
}

function hill(out: GB, x: number, z: number, R: number, H: number, uvRep: number) {
  const g = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2)
  out.add(g, M4().compose(new THREE.Vector3(x, -H * 0.08, z), new THREE.Quaternion(), new THREE.Vector3(R, H, R)), undefined, [uvRep, uvRep / 3])
  g.dispose()
}

// ---------- збирання ----------

export interface Part {
  geom: THREE.BufferGeometry
  mat: THREE.Material
  castShadow?: boolean
  receiveShadow?: boolean
  /** світні частини: яскравість задається ззовні (кд/м²) */
  emissiveRole?: 'lamp' | 'window'
}

const GROUND_TILE: Record<GroundId, number> = { grass: 3, asphalt: 4, concrete: 2.4, sand: 3, snow: 4 }

export function groundTexture(g: GroundId) {
  switch (g) {
    case 'grass':
      return grassGroundTex()
    case 'asphalt':
      return asphaltTex()
    case 'concrete':
      return paversTex()
    case 'sand':
      return sandTex()
    case 'snow':
      return snowTex()
  }
}

/** Земля: велике коло з UV у метрах (тайл фактури має реальний розмір). */
export function groundGeometry(ground: GroundId, R = 650) {
  const g = new THREE.CircleGeometry(R, 96)
  g.rotateX(-Math.PI / 2)
  const tile = GROUND_TILE[ground]
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / tile, -p.getZ(i) / tile)
  return g
}

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o)

/** Камера стоїть з боку +z і дивиться на модель у центрі; ця зона лишається вільною. */
const inCameraZone = (x: number, z: number, halfW = 7) => z > -3 && z < 14 && Math.abs(x) < halfW

export function buildScenery(kind: SceneryId, ground: GroundId, snow: boolean): Part[] {
  const r = rng(kind === 'park' ? 7 : kind === 'city' ? 13 : 19)
  const parts: Part[] = []
  const trunk = new GB()
  const leaves = new GB()
  const needles = new GB()
  const clumps = new GB()
  const clumpsDry = new GB()
  const metal = new GB()
  const wood = new GB()
  const lampLight = new GB()
  const evergreen = snow

  const addTree = (x: number, z: number, scale: number, cards: number) => {
    if (evergreen) conifer(r, x, z, scale, trunk, needles)
    else deciduous(r, x, z, scale, cards, trunk, leaves)
  }
  const treeRing = (n: number, r0: number, r1: number, s0: number, s1: number, cards: number) => {
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2
      const d = r0 + r() * (r1 - r0)
      const x = Math.sin(a) * d
      const z = Math.cos(a) * d
      if (evergreen || r() < 0.25) conifer(r, x, z, s0 + r() * (s1 - s0), trunk, needles, 8)
      else deciduous(r, x, z, s0 + r() * (s1 - s0), cards, trunk, leaves)
    }
  }

  if (kind === 'park') {
    // доріжка: плавна крива позаду моделі та бічна
    const pathPts = [
      [new THREE.Vector3(-90, 0, -2), new THREE.Vector3(-40, 0, -9), new THREE.Vector3(-12, 0, -7.5), new THREE.Vector3(10, 0, -8), new THREE.Vector3(32, 0, -18), new THREE.Vector3(70, 0, -45)],
      [new THREE.Vector3(9, 0, -8.5), new THREE.Vector3(13, 0, 8), new THREE.Vector3(14, 0, 30), new THREE.Vector3(8, 0, 70)],
    ]
    const path = new GB()
    const samples: THREE.Vector3[] = []
    for (const pts of pathPts) {
      const curve = new THREE.CatmullRomCurve3(pts)
      const N = 160
      const len = curve.getLength()
      const geo = new THREE.BufferGeometry()
      const pos: number[] = []
      const uv: number[] = []
      const idx: number[] = []
      for (let i = 0; i <= N; i++) {
        const t = i / N
        const p = curve.getPointAt(t)
        const tg = curve.getTangentAt(t)
        const side = new THREE.Vector3(-tg.z, 0, tg.x).multiplyScalar(1.25)
        pos.push(p.x + side.x, 0.012, p.z + side.z, p.x - side.x, 0.012, p.z - side.z)
        uv.push(0, (t * len) / 1.5, 2.5 / 1.5, (t * len) / 1.5)
        if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
        samples.push(p)
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geo.setIndex(idx)
      path.add(geo, M4())
      geo.dispose()
    }
    const nearPath = (x: number, z: number, d: number) => samples.some((p) => Math.abs(p.x - x) < d && Math.abs(p.z - z) < d && Math.hypot(p.x - x, p.z - z) < d)
    const free = (x: number, z: number, d: number) => !inCameraZone(x, z, 8) && !nearPath(x, z, d)
    parts.push({
      geom: path.build(),
      mat: patchMaterial(std({ map: snow ? snowTex() : gravelTex(), roughness: 0.95, color: snow ? '#e9eef4' : '#ffffff', polygonOffset: true, polygonOffsetFactor: -2 }), { macro: 0.2 }),
      receiveShadow: true,
    })
    // дерева поблизу
    let placed = 0
    for (let tries = 0; placed < 24 && tries < 400; tries++) {
      const a = r() * Math.PI * 2
      const d = 9 + r() * 24
      const x = Math.sin(a) * d
      const z = Math.cos(a) * d
      if (!free(x, z, 3.5)) continue
      addTree(x, z, 0.85 + r() * 0.5, 170)
      placed++
    }
    treeRing(80, 42, 95, 1.1, 1.7, 70)
    // кущі
    if (!snow)
      for (let i = 0, k = 0; k < 22 && i < 300; i++) {
        const a = r() * Math.PI * 2
        const d = 6 + r() * 16
        const x = Math.sin(a) * d
        const z = Math.cos(a) * d
        if (!free(x, z, 2.2)) continue
        const R = 0.7 + r() * 0.7
        const c = new THREE.Vector3(x, R * 0.55, z)
        for (let j = 0; j < 40; j++) {
          const u = new THREE.Vector3(r() * 2 - 1, r() * 1.2 - 0.3, r() * 2 - 1).normalize()
          const p = c.clone().addScaledVector(u, R * (0.3 + 0.7 * r()))
          const s = R * (0.6 + r() * 0.4)
          Q.setFromEuler(E.set(r() * 6.28, r() * 6.28, r() * 6.28))
          leaves.add(PLANE, M4().compose(p, Q, new THREE.Vector3(s, s, 1)), p.clone().sub(c).normalize())
        }
        k++
      }
    // трава
    if (!snow) {
      grassClumps(r, 9000, () => {
        const a = r() * Math.PI * 2
        const d = 1.2 + Math.sqrt(r()) * 30
        const x = Math.sin(a) * d
        const z = Math.cos(a) * d
        return nearPath(x, z, 1.5) ? null : [x, z]
      }, 0.12, 0.3, clumps)
    }
    // лавки й ліхтарі вздовж доріжки
    const c0 = new THREE.CatmullRomCurve3(pathPts[0])
    for (const t of [0.34, 0.47, 0.62]) {
      const p = c0.getPointAt(t)
      const tg = c0.getTangentAt(t)
      const yaw = Math.atan2(-tg.z, tg.x)
      const side = new THREE.Vector3(-tg.z, 0, tg.x).multiplyScalar(-2.1)
      if (!inCameraZone(p.x + side.x, p.z + side.z, 4)) bench(wood, metal, p.x + side.x, p.z + side.z, yaw)
    }
    for (const t of [0.28, 0.4, 0.55, 0.7]) {
      const p = c0.getPointAt(t)
      const tg = c0.getTangentAt(t)
      const side = new THREE.Vector3(-tg.z, 0, tg.x).multiplyScalar(1.9)
      parkLamp(metal, lampLight, p.x + side.x, p.z + side.z)
    }
  }

  if (kind === 'city') {
    const walls = Array.from({ length: FACADE_COUNT }, () => new GB())
    const roof = new GB()
    const shops = new GB()
    const sidewalk = new GB()
    const curb = new GB()
    const marks = new GB()
    const street = ground === 'asphalt'
    const zMin = -260
    const zMax = 85
    for (const side of [-1, 1]) {
      let z = zMax
      while (z > zMin) {
        if (z < -88 && z > -104) {
          z = -104 // перехресна вулиця
          continue
        }
        const w = 9 + r() * 13
        const h = 11 + r() * 26 + (r() < 0.15 ? 20 : 0)
        const depth = 16
        const xIn = side * 9.5
        const xOut = side * (9.5 + depth)
        building(walls[Math.floor(r() * FACADE_COUNT)], roof, shops, Math.min(xIn, xOut), Math.max(xIn, xOut), z - w, z, h)
        z -= w
      }
    }
    // закриття перспективи: ряди будинків поперек вулиці
    for (const [zc, dz] of [[zMin - 8, -16], [zMax + 4, 16]] as const) {
      let x = -70
      while (x < 70) {
        const w = 10 + r() * 12
        const h = 14 + r() * 24
        building(walls[Math.floor(r() * FACADE_COUNT)], roof, shops, x, x + w, Math.min(zc, zc + dz), Math.max(zc, zc + dz), h)
        x += w
      }
    }
    if (street) {
      for (const side of [-1, 1]) {
        // тротуар (піднятий на 15 см) і бордюр
        const xa = side * 4.6
        const xb = side * 9.5
        const L = zMax - zMin
        const top = PLANE.clone()
        top.rotateX(-Math.PI / 2)
        sidewalk.add(top, M4().compose(new THREE.Vector3((xa + xb) / 2, 0.15, (zMax + zMin) / 2), new THREE.Quaternion(), new THREE.Vector3(Math.abs(xb - xa), 1, L)), undefined, [Math.abs(xb - xa) / 2.4, L / 2.4])
        top.dispose()
        box(curb, side * 4.52, 0.075, (zMax + zMin) / 2, 0.16, 0.15, L, 0, [1, L / 2])
        // розмітка: суцільна біля бордюру
        box(marks, side * 4.15, 0.004, (zMax + zMin) / 2, 0.12, 0.008, L)
      }
      // осьова переривчаста
      for (let z = zMax; z > zMin; z -= 9) box(marks, 0, 0.004, z - 1.5, 0.12, 0.008, 3)
      // пішохідний перехід позаду моделі
      for (let x = -3.6; x <= 3.6; x += 1) box(marks, x, 0.004, -14, 0.5, 0.008, 4)
      // ліхтарі та дерева на тротуарах
      for (const side of [-1, 1]) {
        for (let z = zMax - 6 + (side > 0 ? 12 : 0); z > zMin; z -= 24) {
          if (inCameraZone(side * 5.1, z)) continue
          streetLamp(metal, lampLight, side * 5.1, z, -side)
        }
        for (let z = zMax - 14 + (side > 0 ? 6 : 0); z > zMin; z -= 16) {
          if (z > -10 && z < 14) continue
          deciduous(r, side * 7.4, z, 0.62 + r() * 0.15, 110, trunk, leaves, snow)
        }
      }
    } else {
      // площа з плиткою: ліхтарі й дерева в кадках
      for (const side of [-1, 1])
        for (let z = zMax - 6; z > zMin; z -= 20) {
          if (inCameraZone(side * 6, z)) continue
          streetLamp(metal, lampLight, side * 6.5, z, -side, 6)
          if (z < -12 || z > 14) {
            box(metal, side * 4.5, 0.3, z - 10, 1.4, 0.6, 1.4)
            deciduous(r, side * 4.5, z - 10, 0.5, 90, trunk, leaves, snow)
          }
        }
    }
    walls.forEach((w, i) => {
      if (w.empty) return
      const f = facadeTex(i)
      parts.push({ geom: w.build(), mat: patchMaterial(std({ map: f.map, roughnessMap: f.rough, roughness: 1, metalness: 0, emissiveMap: f.emissive, emissive: '#ffffff', emissiveIntensity: 0 }), { specOnly: true }), castShadow: true, receiveShadow: true, emissiveRole: 'window' })
    })
    const sh = shopfrontTex()
    parts.push({ geom: shops.build(), mat: patchMaterial(std({ map: sh.map, roughnessMap: sh.rough, roughness: 1, emissiveMap: sh.emissive, emissive: '#ffffff', emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -1 }), { specOnly: true }), receiveShadow: true, emissiveRole: 'window' })
    parts.push({ geom: roof.build(), mat: std({ map: asphaltTex(), color: '#777777', roughness: 0.95 }), receiveShadow: true })
    if (!sidewalk.empty) parts.push({ geom: sidewalk.build(), mat: patchMaterial(std({ map: paversTex(), roughness: 0.9 }), { macro: 0.1, specOnly: true }), receiveShadow: true })
    if (!curb.empty) parts.push({ geom: curb.build(), mat: std({ color: '#a7a49d', roughness: 0.9 }), receiveShadow: true, castShadow: true })
    if (!marks.empty) parts.push({ geom: marks.build(), mat: std({ color: '#d9d8d2', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }), receiveShadow: true })
  }

  if (kind === 'open') {
    const hills = new GB()
    if (ground === 'sand') {
      // море
      const seaG = PLANE.clone()
      seaG.rotateX(-Math.PI / 2)
      const sea = new GB()
      sea.add(seaG, M4().compose(new THREE.Vector3(0, 0.03, -320), new THREE.Quaternion(), new THREE.Vector3(1400, 1, 600)), UP, [350, 150])
      const foam = new GB()
      foam.add(seaG, M4().compose(new THREE.Vector3(0, 0.035, -20.6), new THREE.Quaternion(), new THREE.Vector3(1400, 1, 1.4)), UP, [300, 1])
      seaG.dispose()
      parts.push({ geom: sea.build(), mat: patchMaterial(std({ color: '#1d4650', roughness: 0.08, metalness: 0, normalMap: waveNormalTex(), normalScale: new THREE.Vector2(0.35, 0.35) }), { specOnly: true, macro: 0.35 }), receiveShadow: true })
      parts.push({ geom: foam.build(), mat: std({ map: foamTex(), transparent: true, depthWrite: false, roughness: 0.6 }) })
      // дюни позаду камери
      for (let i = 0; i < 11; i++) hill(hills, -90 + i * 18 + r() * 8, 26 + r() * 22, 9 + r() * 10, 2.5 + r() * 4, 6)
      grassClumps(r, 900, () => {
        const x = (r() - 0.5) * 180
        const z = 18 + r() * 30
        return [x, z]
      }, 0.3, 0.7, clumpsDry)
      parts.push({ geom: hills.build(), mat: patchMaterial(std({ map: sandTex(), roughness: 0.95 }), { macro: 0.25 }), receiveShadow: true, castShadow: true })
    } else {
      // поле: трава, ліс на обрії, пагорби
      if (ground === 'grass' && !snow) {
        grassClumps(r, 7000, () => {
          const a = r() * Math.PI * 2
          const d = 1.2 + Math.sqrt(r()) * 34
          return [Math.sin(a) * d, Math.cos(a) * d]
        }, 0.22, 0.55, clumps)
        grassClumps(r, 1200, () => {
          const a = r() * Math.PI * 2
          const d = 2 + Math.sqrt(r()) * 30
          return [Math.sin(a) * d, Math.cos(a) * d]
        }, 0.3, 0.6, clumpsDry)
      }
      treeRing(110, 70, 150, 1.2, 1.9, 50)
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + r() * 0.4
        const d = 220 + r() * 160
        hill(hills, Math.sin(a) * d, Math.cos(a) * d, 90 + r() * 110, 16 + r() * 30, 40)
      }
      const ht = ground === 'snow' || snow ? snowTex() : ground === 'grass' ? grassGroundTex() : grassGroundTex()
      parts.push({ geom: hills.build(), mat: patchMaterial(std({ map: ht, roughness: 0.95, color: '#c8c8c8' }), { macro: 0.3 }), receiveShadow: true })
      if (ground === 'asphalt' || ground === 'concrete') {
        // майданчик: світлові щогли
        for (const [x, z] of [[-14, -16], [14, -16], [-22, 10], [22, 10]]) streetLamp(metal, lampLight, x, z, x > 0 ? -1 : 1, 9)
      }
    }
  }

  // матеріали рослин і предметів
  const leafMat = patchMaterial(std({ map: leavesTex(kind === 'park' && !snow ? 'summer' : 'summer'), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 }), { noFlip: true })
  if (!trunk.empty) parts.push({ geom: trunk.build(), mat: std({ map: barkTex(), roughness: 0.95, color: snow ? '#9a9a9a' : '#ffffff' }), castShadow: true, receiveShadow: true })
  if (!leaves.empty) parts.push({ geom: leaves.build(), mat: leafMat, castShadow: true, receiveShadow: true })
  if (!needles.empty)
    parts.push({ geom: needles.build(), mat: patchMaterial(std({ map: needlesTex(snow), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }), { noFlip: true }), castShadow: true, receiveShadow: true })
  if (!clumps.empty) parts.push({ geom: clumps.build(), mat: patchMaterial(std({ map: grassClumpTex('green'), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }), { noFlip: true }), receiveShadow: true })
  if (!clumpsDry.empty)
    parts.push({ geom: clumpsDry.build(), mat: patchMaterial(std({ map: grassClumpTex(ground === 'sand' ? 'dune' : 'dry'), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }), { noFlip: true }), receiveShadow: true })
  if (!metal.empty) parts.push({ geom: metal.build(), mat: std({ color: '#2b2d30', roughness: 0.55, metalness: 0.6 }), castShadow: true, receiveShadow: true })
  if (!wood.empty) parts.push({ geom: wood.build(), mat: std({ color: '#7a5636', roughness: 0.8 }), castShadow: true, receiveShadow: true })
  if (!lampLight.empty) parts.push({ geom: lampLight.build(), mat: new THREE.MeshBasicMaterial({ color: '#fff2d8', toneMapped: false }), emissiveRole: 'lamp' })
  return parts
}
