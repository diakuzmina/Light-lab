/**
 * Експонометр (інцидентний вимір) і співвідношення ключ/заливка.
 *
 * Сумуємо освітленість від реальних джерел сцени (ті самі RectAreaLight / SpotLight / PointLight,
 * що світять у Live, у фізичних одиницях кд/м² і кд) на площадку, повернуту до камери, як купол
 * інцидентного експонометра. Перекриття (прапори, модель) перевіряємо променями до джерела.
 * Імпульсні прилади в цій моделі вже «розмазані» на час витримки, тому однакова формула
 * N = √(E·t·ISO / C) дає правильне число діафрагми і для спалаху, і для постійного світла.
 */
import { skyIlluminance, skyState } from './sky'
import * as THREE from 'three'
import { INCIDENT_C } from './optics'
import type { SceneState } from '../store/scene'
import { getFixture, getModifier } from '../data/fixtures'
import { getPanel } from '../data/panels'
import { getProp } from '../data/props'
import { computeBounce } from './bounce'

export interface MeterPart {
  id: string
  name: string
  lux: number
  /** частка, перекрита іншими обʼєктами (0…1) */
  blocked: number
}

export interface MeterReading {
  point: THREE.Vector3
  lux: number
  parts: MeterPart[]
  ambient: number
  /** число діафрагми для правильної експозиції при поточних витримці та ISO */
  fstop: number
  /** на скільки ступенів кадр буде пере- (+) чи недоекспонований (−) з поточною діафрагмою */
  deltaEv: number
}

const tmp = new THREE.Vector3()
const ray = new THREE.Raycaster()

function worldVisible(o: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false
  return true
}

/** Меші, що можуть затінити: ті, що відкидають тінь у Live. */
function occluders(scene: THREE.Scene) {
  const out: THREE.Object3D[] = []
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh && m.castShadow && !isEditor(m) && worldVisible(m)) out.push(m)
  })
  return out
}

function isEditor(o: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.userData.editorOnly) return true
  return false
}

/** Частка променів від точки до набору точок джерела, які перекрито. */
function blockedShare(from: THREE.Vector3, targets: THREE.Vector3[], occ: THREE.Object3D[]) {
  if (!occ.length) return 0
  let blocked = 0
  for (const t of targets) {
    tmp.subVectors(t, from)
    const d = tmp.length()
    if (d < 0.08) continue
    ray.set(from, tmp.divideScalar(d))
    ray.near = 0.02
    ray.far = d - 0.06 // не чіпляти сам дифузор/корпус
    if (ray.intersectObjects(occ, false).length) blocked++
  }
  return blocked / targets.length
}

function sourceName(id: string, st: SceneState) {
  if (id === 'sun') return 'Сонце'
  const l = st.lights.find((x) => x.id === id)
  if (l) return l.name || `${getFixture(l.fixtureId).short} · ${getModifier(l.modifierId).name}`
  const p = st.panels.find((x) => x.id === id)
  if (p) return p.name || getPanel(p.typeId).name
  const pr = st.props.find((x) => x.id === id)
  if (pr) return pr.name || getProp(pr.type).name
  return id
}

/**
 * Освітленість у точці на площадку з нормаллю n (лк).
 * occlusion: перевіряти перекриття променями.
 * dome: відгук купола інцидентного експонометра (≈ (1 + cos θ) / 2) замість плоскої площадки —
 * бокове світло купол «бачить» наполовину, як справжній замір із куполом до камери.
 */
export function measure(scene: THREE.Scene, st: SceneState, point: THREE.Vector3, n: THREE.Vector3, occlusion = true, dome = false): Omit<MeterReading, 'fstop' | 'deltaEv'> {
  const occ = occlusion ? occluders(scene) : []
  const parts = new Map<string, MeterPart>()
  const add = (id: string, lux: number, blocked: number) => {
    const p = parts.get(id) ?? { id, name: sourceName(id, st), lux: 0, blocked: 0 }
    // зважене середнє перекриття
    const tot = p.lux + lux
    p.blocked = tot > 0 ? (p.blocked * p.lux + blocked * lux) / tot : 0
    p.lux = tot
    parts.set(id, p)
  }
  const origin = point.clone().addScaledVector(n, 0.03)
  const lp = new THREE.Vector3()
  const ld = new THREE.Vector3()
  const resp = (c: number) => (dome ? (1 + c) / 2 : c)

  scene.traverse((o) => {
    const light = o as THREE.Light
    if (!light.isLight || !worldVisible(light)) return
    const ud = light.userData
    if (ud.meterSkip || !ud.meter) return
    light.updateMatrixWorld()
    lp.setFromMatrixPosition(light.matrixWorld)

    if ((light as THREE.RectAreaLight).isRectAreaLight) {
      const r = light as THREE.RectAreaLight
      const L = (ud.shotIntensity as number | undefined) ?? r.intensity
      if (L <= 0) return
      // нормаль випромінювання — локальна −Z (як у камери)
      const q = new THREE.Quaternion()
      r.getWorldQuaternion(q)
      const nl = new THREE.Vector3(0, 0, -1).applyQuaternion(q)
      const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(q)
      const ay = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
      const N = 4
      const dA = (r.width * r.height) / (N * N)
      const samples: THREE.Vector3[] = []
      let E = 0
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          const s = lp
            .clone()
            .addScaledVector(ax, ((i + 0.5) / N - 0.5) * r.width)
            .addScaledVector(ay, ((j + 0.5) / N - 0.5) * r.height)
          ld.subVectors(point, s)
          const d2 = Math.max(ld.lengthSq(), 0.0025)
          ld.normalize()
          const cl = ld.dot(nl)
          const cr = resp(-ld.dot(n))
          if (cl <= 0 || cr <= 0) continue
          E += (L * cl * cr * dA) / d2
          samples.push(s)
        }
      if (E <= 0) return
      const b = occlusion ? blockedShare(origin, samples.filter((_, k) => k % 2 === 0), occ) : 0
      add(ud.meter, E * (1 - b), b)
      return
    }

    if ((light as THREE.DirectionalLight).isDirectionalLight) {
      // сонце: паралельні промені, освітленість = E · cos
      const dl = light as THREE.DirectionalLight
      dl.target.updateMatrixWorld()
      const toSun = lp.clone().sub(new THREE.Vector3().setFromMatrixPosition(dl.target.matrixWorld)).normalize()
      const cr = resp(toSun.dot(n))
      if (cr <= 0 || dl.intensity <= 0) return
      const b = occlusion ? blockedShare(origin, [origin.clone().addScaledVector(toSun, 40)], occ) : 0
      add(ud.meter, dl.intensity * cr * (1 - b), b)
      return
    }

    const I0 = light.intensity
    if (I0 <= 0) return
    ld.subVectors(point, lp)
    const d2 = Math.max(ld.lengthSq(), 0.0025)
    ld.normalize()
    const cr = resp(-ld.dot(n))
    if (cr <= 0) return
    let I = I0
    if ((light as THREE.SpotLight).isSpotLight) {
      const sp = light as THREE.SpotLight
      sp.target.updateMatrixWorld()
      const dir = new THREE.Vector3().setFromMatrixPosition(sp.target.matrixWorld).sub(lp).normalize()
      const c = ld.dot(dir)
      const outer = Math.cos(sp.angle)
      const inner = Math.cos(sp.angle * (1 - sp.penumbra))
      const t = THREE.MathUtils.clamp((c - outer) / Math.max(1e-4, inner - outer), 0, 1)
      I *= t * t * (3 - 2 * t)
    }
    if (I <= 0) return
    const E = (I * cr) / d2
    const b = occlusion ? blockedShare(origin, [lp], occ) : 0
    add(ud.meter, E * (1 - b), b)
  })

  // навколишнє світло + перевідбите від стін і циклорами (та сама оцінка, що й для «вуалі» haze),
  // з урахуванням негативної заливки; на площадку припадає приблизно половина півсфери
  const ambient = st.studio.outdoor ? skyIlluminance(skyState(st.studio), dome ? 0 : n.y) * computeBounce(st).ambientFactor : computeBounce(st).veilE * 0.5
  const list = [...parts.values()].filter((p) => p.lux > 0.05 || p.blocked > 0.5).sort((a, b) => b.lux - a.lux)
  const lux = list.reduce((s, p) => s + p.lux, 0) + ambient
  return { point: point.clone(), lux, parts: list, ambient }
}

export function fstopFor(lux: number, t: number, iso: number) {
  return Math.sqrt((Math.max(lux, 1e-6) * t * iso) / INCIDENT_C)
}

/** Інцидентний вимір: купол повернутий до камери. */
export function meterAt(scene: THREE.Scene, st: SceneState, point: THREE.Vector3): MeterReading {
  const cam = new THREE.Vector3(...st.camera.position)
  const n = cam.sub(point).normalize()
  const m = measure(scene, st, point, n, true, true)
  const fstop = fstopFor(m.lux, st.camera.shutter, st.camera.iso)
  const deltaEv = 2 * Math.log2(fstop / st.camera.aperture)
  return { ...m, fstop, deltaEv }
}

/** «f/5.6 +0.3» — як на дисплеї експонометра (третини ступеня від повних чисел). */
export function formatFstop(N: number) {
  const full = [0.7, 1, 1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22, 32, 45, 64, 90, 128]
  const stops = 2 * Math.log2(N)
  const base = Math.floor(stops + 1e-6)
  const tenth = Math.round((stops - base) * 10)
  const b = base + (tenth === 10 ? 1 : 0)
  const t = tenth === 10 ? 0 : tenth
  const idx = b + 1
  const name = idx >= 0 && idx < full.length ? full[idx] : Math.pow(2, b / 2)
  const label = name < 10 ? String(name).replace('.', ',') : String(Math.round(name))
  return t ? `f/${label} +0,${t}` : `f/${label}`
}

export interface RatioReading {
  key: MeterPart | null
  keyLux: number
  fillLux: number
  /** (ключ + заливка) : заливка */
  ratio: number
  stops: number
}

/**
 * Співвідношення ключ/заливка в точці обличчя: ключ — найсильніше джерело,
 * заливка — решта світла (включно з навколишнім), що падає на обличчя з боку камери.
 */
export function keyFillRatio(scene: THREE.Scene, st: SceneState): RatioReading | null {
  const m = st.models.find((x) => x.visible)
  if (!m) return null
  const face = new THREE.Vector3(m.position[0], m.position[1] + m.height * 0.93 - (m.hipDrop ?? 0) * (m.height / 1.7), m.position[2])
  const cam = new THREE.Vector3(...st.camera.position)
  const n = cam.clone().sub(face).normalize()
  // точка трохи перед обличчям, щоб голова не перекривала саму себе
  const p = face.clone().addScaledVector(n, 0.13)
  const r = measure(scene, st, p, n, true, true)
  const key = r.parts[0] ?? null
  const keyLux = key?.lux ?? 0
  const fillLux = Math.max(1e-3, r.lux - keyLux)
  const ratio = (keyLux + fillLux) / fillLux
  return { key, keyLux, fillLux, ratio, stops: Math.log2(ratio) }
}

/**
 * Підбирає діафрагму (а за потреби ISO) так, щоб обличчя першої моделі було в правильній
 * експозиції за інцидентним виміром. Повертає зміни для камери або null.
 */
export function autoExposure(scene: THREE.Scene, st: SceneState, apertures: number[], isos: number[], maxAperture: number) {
  const m = st.models.find((x) => x.visible)
  if (!m) return null
  const face = new THREE.Vector3(m.position[0], m.position[1] + m.height * 0.93 - (m.hipDrop ?? 0) * (m.height / 1.7), m.position[2])
  const n = new THREE.Vector3(...st.camera.position).sub(face).normalize()
  const r = measure(scene, st, face.clone().addScaledVector(n, 0.13), n, true, true)
  if (r.lux < 0.5) return null
  let iso = st.camera.iso
  // спершу ISO 100, якщо світла вистачає
  iso = isos.includes(100) ? 100 : iso
  const pick = (iso: number) => {
    const N = fstopFor(r.lux, st.camera.shutter, iso)
    const usable = apertures.filter((a) => a >= maxAperture - 1e-6)
    return { N, a: usable.reduce((best, a) => (Math.abs(Math.log2(a / N)) < Math.abs(Math.log2(best / N)) ? a : best), usable[0]) }
  }
  let { N, a } = pick(iso)
  // замало світла навіть на відкритій діафрагмі — піднімаємо ISO
  for (const s of isos) {
    if (N >= maxAperture * 0.95 || s <= iso) continue
    iso = s
    ;({ N, a } = pick(iso))
    if (N >= maxAperture * 0.95) break
  }
  return { aperture: a, iso }
}
