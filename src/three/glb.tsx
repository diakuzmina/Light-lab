import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { transKindOf, translucentMaterial } from './translucency'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import type { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { create } from 'zustand'
import type { ModelItem } from '../store/scene'
import type { JointId } from '../data/poses'
import { editorOnly, rig } from './editorObjects'
import { windAt } from './effects'
import { useScene } from '../store/scene'

const DEG = Math.PI / 180

/* ───────── Сховище файлів (IndexedDB) ───────── */

const DB = 'light-studio-assets'
function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore('files')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}
export async function saveAsset(blob: Blob): Promise<string> {
  const id = 'glb-' + Math.random().toString(36).slice(2, 10)
  const d = await db()
  await new Promise<void>((res, rej) => {
    const tx = d.transaction('files', 'readwrite')
    tx.objectStore('files').put(blob, id)
    tx.oncomplete = () => res()
    tx.onerror = () => rej(tx.error)
  })
  return id
}
async function loadAsset(id: string): Promise<Blob | null> {
  const d = await db()
  return new Promise((res, rej) => {
    const r = d.transaction('files').objectStore('files').get(id)
    r.onsuccess = () => res((r.result as Blob) ?? null)
    r.onerror = () => rej(r.error)
  })
}

/* ───────── Завантаження (Draco / KTX2, ліниво) ───────── */

let loader: Promise<GLTFLoader> | null = null
/** Завантажувачі підтягуються окремим чанком лише коли в сцені є .glb. */
function getLoader(gl: THREE.WebGLRenderer) {
  loader ??= Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/loaders/DRACOLoader.js'),
    import('three/examples/jsm/loaders/KTX2Loader.js'),
  ]).then(([{ GLTFLoader }, { DRACOLoader }, { KTX2Loader }]) => {
    const base = import.meta.env.BASE_URL + 'decoders/'
    const draco = new DRACOLoader().setDecoderPath(base + 'draco/')
    const ktx2 = new KTX2Loader().setTranscoderPath(base + 'basis/').detectSupport(gl)
    return new GLTFLoader().setDRACOLoader(draco).setKTX2Loader(ktx2)
  })
  return loader
}

const cache = new Map<string, Promise<GLTF>>()
function loadGltf(id: string, gl: THREE.WebGLRenderer) {
  let p = cache.get(id)
  if (!p) {
    // вбудовані моделі людей лежать на сайті: builtin:<імʼя> → models/people/<імʼя>.glb
    const src = id.startsWith('builtin:')
      ? fetch(import.meta.env.BASE_URL + 'models/people/' + id.slice(8) + '.glb').then((r) => (r.ok ? r.blob() : null))
      : loadAsset(id)
    p = src.then(async (blob) => {
      if (!blob) throw new Error('Файл моделі не знайдено')
      const url = URL.createObjectURL(blob)
      try {
        return await (await getLoader(gl)).loadAsync(url)
      } finally {
        URL.revokeObjectURL(url)
      }
    })
    cache.set(id, p)
  }
  return p
}

/** Імена морф-таргетів (вирази обличчя) для інспектора. */
export const useMorphNames = create<{ names: Record<string, string[]>; set: (id: string, n: string[]) => void }>((set) => ({
  names: {},
  set: (id, n) => set((s) => ({ names: { ...s.names, [id]: n } })),
}))
const EMPTY: string[] = []
export function useGlbMorphs(assetId?: string) {
  return useMorphNames((s) => (assetId ? (s.names[assetId] ?? EMPTY) : EMPTY))
}

/* ───────── Відповідність кісток ───────── */

const BONE_PATTERNS: [JointId, RegExp][] = [
  ['pelvis', /^(mixamorig\d*[:_]?|bip0?1[_]?)?(hips?|pelvis|root_?hips?)$/i],
  ['spine', /^(mixamorig\d*[:_]?|bip0?1[_]?)?(spine0?2|spine_?02|chest|upperchest|spine1)$/i],
  ['neck', /^(mixamorig\d*[:_]?|bip0?1[_]?)?neck(0?1)?$/i],
  ['head', /^(mixamorig\d*[:_]?|bip0?1[_]?)?head$/i],
  ['shoulderL', /^(mixamorig\d*[:_]?|bip0?1[_]?)?(left_?(arm|upperarm)|upperarm[._]?l|upper_arm[._]?l|l_?upperarm)$/i],
  ['shoulderR', /^(mixamorig\d*[:_]?|bip0?1[_]?)?(right_?(arm|upperarm)|upperarm[._]?r|upper_arm[._]?r|r_?upperarm)$/i],
  ['elbowL', /^(mixamorig\d*[:_]?|bip0?1[_]?)?(left_?(forearm|lowerarm)|(fore|lower)arm[._]?l|l_?forearm)$/i],
  ['elbowR', /^(mixamorig\d*[:_]?|bip0?1[_]?)?(right_?(forearm|lowerarm)|(fore|lower)arm[._]?r|r_?forearm)$/i],
  ['wristL', /^(mixamorig\d*[:_]?|bip0?1[_]?)?(left_?hand|hand[._]?l|l_?hand)$/i],
  ['wristR', /^(mixamorig\d*[:_]?|bip0?1[_]?)?(right_?hand|hand[._]?r|r_?hand)$/i],
  ['hipL', /^(mixamorig\d*[:_]?|bip0?1[_]?)?(left_?(upleg|thigh|upperleg)|(thigh|upperleg)[._]?l|l_?thigh)$/i],
  ['hipR', /^(mixamorig\d*[:_]?|bip0?1[_]?)?(right_?(upleg|thigh|upperleg)|(thigh|upperleg)[._]?r|r_?thigh)$/i],
  ['kneeL', /^(mixamorig\d*[:_]?|bip0?1[_]?)?(left_?(leg|shin|calf|lowerleg)|(shin|calf|lowerleg)[._]?l|l_?calf)$/i],
  ['kneeR', /^(mixamorig\d*[:_]?|bip0?1[_]?)?(right_?(leg|shin|calf|lowerleg)|(shin|calf|lowerleg)[._]?r|r_?calf)$/i],
  ['ankleL', /^(mixamorig\d*[:_]?|bip0?1[_]?)?(left_?foot|foot[._]?l|l_?foot)$/i],
  ['ankleR', /^(mixamorig\d*[:_]?|bip0?1[_]?)?(right_?foot|foot[._]?r|r_?foot)$/i],
]
const PARENT: Partial<Record<JointId, JointId>> = {
  spine: 'pelvis',
  neck: 'spine',
  head: 'neck',
  shoulderL: 'spine',
  shoulderR: 'spine',
  elbowL: 'shoulderL',
  elbowR: 'shoulderR',
  wristL: 'elbowL',
  wristR: 'elbowR',
  hipL: 'pelvis',
  hipR: 'pelvis',
  kneeL: 'hipL',
  kneeR: 'hipR',
  ankleL: 'kneeL',
  ankleR: 'kneeR',
}
const ORDER: JointId[] = ['pelvis', 'spine', 'neck', 'head', 'shoulderL', 'elbowL', 'wristL', 'shoulderR', 'elbowR', 'wristR', 'hipL', 'kneeL', 'ankleL', 'hipR', 'kneeR', 'ankleR']
const UP = new THREE.Vector3(0, 1, 0)
const DOWN = new THREE.Vector3(0, -1, 0)
const REST_DIR: Partial<Record<JointId, THREE.Vector3>> = {
  pelvis: UP,
  spine: UP,
  neck: UP,
  head: UP,
  shoulderL: DOWN,
  shoulderR: DOWN,
  elbowL: DOWN,
  elbowR: DOWN,
  wristL: DOWN,
  wristR: DOWN,
  hipL: DOWN,
  hipR: DOWN,
  kneeL: DOWN,
  kneeR: DOWN,
}

interface Rig {
  root: THREE.Object3D
  /** розмір у метрах до масштабу */
  height: number
  minY: number
  center: THREE.Vector3
  bones: Partial<Record<JointId, THREE.Bone>>
  /** у просторі моделі: орієнтація кістки в стані привʼязки */
  bind: Map<THREE.Object3D, THREE.Quaternion>
  bindLocal: Map<THREE.Object3D, THREE.Quaternion>
  /** поправка «напрям кістки в привʼязці → напрям манекена» */
  corr: Partial<Record<JointId, THREE.Quaternion>>
  hipsBindLocal: THREE.Vector3 | null
  hipsParentInv: THREE.Matrix4 | null
  meshes: THREE.Mesh[]
  morphNames: string[]
  origMats: Map<THREE.Mesh, THREE.Material | THREE.Material[]>
}

function buildRig(src: GLTF): Rig {
  const root = skeletonClone(src.scene)
  root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(root, true)
  const bones: Partial<Record<JointId, THREE.Bone>> = {}
  const meshes: THREE.Mesh[] = []
  const morph = new Set<string>()
  const origMats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>()
  root.traverse((o) => {
    const b = o as THREE.Bone
    if (b.isBone) {
      for (const [j, re] of BONE_PATTERNS) if (!bones[j] && re.test(b.name.replace(/\s+/g, ''))) bones[j] = b
    }
    const m = o as THREE.Mesh
    if (m.isMesh) {
      m.castShadow = true
      m.receiveShadow = true
      m.frustumCulled = false
      meshes.push(m)
      origMats.set(m, m.material)
      if (m.morphTargetDictionary) Object.keys(m.morphTargetDictionary).forEach((k) => morph.add(k))
    }
  })
  const bind = new Map<THREE.Object3D, THREE.Quaternion>()
  const bindLocal = new Map<THREE.Object3D, THREE.Quaternion>()
  root.traverse((o) => {
    bind.set(o, o.getWorldQuaternion(new THREE.Quaternion()))
    bindLocal.set(o, o.quaternion.clone())
  })
  const corr: Partial<Record<JointId, THREE.Quaternion>> = {}
  const wp = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3())
  for (const j of ORDER) {
    const b = bones[j]
    const rest = REST_DIR[j]
    if (!b) continue
    // напрям кістки: до дочірньої кістки, що найближча до очікуваного напрямку
    // (у деяких скелетах першою дочірньою у голови є око чи щелепа — їх пропускаємо)
    // голова в привʼязці зазвичай уже рівна, а її дочірні кістки (очі, щелепа) напрямку не задають
    if (rest && j !== 'head') {
      let best: THREE.Vector3 | null = null
      let bestDot = Math.cos((75 * Math.PI) / 180)
      for (const c of b.children) {
        if (!(c as THREE.Bone).isBone) continue
        const dir = wp(c).sub(wp(b))
        if (dir.lengthSq() < 1e-10) continue
        dir.normalize()
        const d = dir.dot(rest)
        if (d > bestDot) {
          bestDot = d
          best = dir
        }
      }
      if (best) corr[j] = new THREE.Quaternion().setFromUnitVectors(best, rest)
    }
    corr[j] ??= new THREE.Quaternion()
  }
  const hips = bones.pelvis
  return {
    root,
    height: box.max.y - box.min.y,
    minY: box.min.y,
    center: box.getCenter(new THREE.Vector3()),
    bones,
    bind,
    bindLocal,
    corr,
    hipsBindLocal: hips ? hips.position.clone() : null,
    hipsParentInv: hips?.parent ? hips.parent.matrixWorld.clone().invert() : null,
    meshes,
    morphNames: [...morph],
    origMats,
  }
}

/** Сила просвічування: задана вручну або 0.6 для вбудованих людей. */
export function modelTranslucency(m: { assetId?: string; translucency?: number }): number {
  return m.translucency ?? (m.assetId?.startsWith('builtin:') ? 0.6 : 0)
}

const greyMat = new THREE.MeshStandardMaterial({ color: '#7b7b7b', roughness: 0.55 })
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _v = new THREE.Vector3()
const _w = new THREE.Vector3()

/** Застосувати позу манекена до скелета: F_j — орієнтація суглоба манекена в просторі моделі. */
function applyPose(r: Rig, pose: ModelItem['pose'], headOverride: THREE.Euler | null) {
  const F: Partial<Record<JointId, THREE.Quaternion>> = {}
  for (const j of ORDER) {
    const e = j === 'head' && headOverride ? headOverride : _e.set(pose[j][0] * DEG, pose[j][1] * DEG, pose[j][2] * DEG, 'XYZ')
    const local = new THREE.Quaternion().setFromEuler(e)
    const par = PARENT[j]
    F[j] = par && F[par] ? F[par]!.clone().multiply(local) : local
  }
  // обхід зверху вниз: модельна орієнтація для кожного вузла
  const model = new Map<THREE.Object3D, THREE.Quaternion>()
  const byBone = new Map<THREE.Object3D, JointId>()
  for (const j of ORDER) if (r.bones[j]) byBone.set(r.bones[j]!, j)
  const visit = (o: THREE.Object3D, parentQ: THREE.Quaternion) => {
    const j = byBone.get(o)
    let q: THREE.Quaternion
    if (j) {
      // модельна = F · C · B
      q = F[j]!.clone().multiply(r.corr[j]!).multiply(r.bind.get(o)!)
      o.quaternion.copy(parentQ.clone().invert().multiply(q))
    } else {
      o.quaternion.copy(r.bindLocal.get(o)!)
      q = parentQ.clone().multiply(o.quaternion)
    }
    model.set(o, q)
    for (const c of o.children) visit(c, q)
  }
  visit(r.root, new THREE.Quaternion())
}

type Props = { model: ModelItem; selected: boolean; onSelect: (e: ThreeEvent<MouseEvent>) => void }

type WindUniforms = { uWind: { value: THREE.Vector3 }; uTime: { value: number }; uCrown: { value: number } }

/**
 * Вітер від вентилятора у волоссі: пасма зміщуються за вітром у вершинному шейдері.
 * Біля маківки волосся тримається (брови й вії майже не рухаються), кінці довгого волосся — найсильніше.
 */
function addHairWind(m: THREE.Material, u: WindUniforms): THREE.Material {
  const prev = m.onBeforeCompile
  const prevKey = m.customProgramCacheKey()
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r)
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uWind;\nuniform float uTime;\nuniform float uCrown;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
	{
		float dvS = length( uWind );
		if ( dvS > 0.002 ) {
			vec4 dvWp = modelMatrix * vec4( transformed, 1.0 );
			float dvK = smoothstep( 0.08, 0.5, uCrown - dvWp.y ) * 2.0;
			float dvF = 0.7 + 0.45 * sin( uTime * 9.0 + dvWp.y * 17.0 + dvWp.x * 11.0 ) + 0.2 * sin( uTime * 23.0 + dvWp.z * 31.0 );
			vec3 dvD = uWind * ( 0.05 * dvK * dvF );
			dvD.y += dvS * 0.025 * dvK;
			mvPosition.xyz += ( viewMatrix * vec4( dvD, 0.0 ) ).xyz;
			gl_Position = projectionMatrix * mvPosition;
		}
	}`,
      )
  }
  m.customProgramCacheKey = () => prevKey + '-wind'
  return m
}

export function GlbModel({ model, selected, onSelect }: Props) {
  const gl = useThree((s) => s.gl)
  const [gltf, setGltf] = useState<GLTF | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const setNames = useMorphNames((s) => s.set)
  useEffect(() => {
    if (!model.assetId) return
    let live = true
    loadGltf(model.assetId, gl).then(
      (g) => live && setGltf(g),
      (e: Error) => live && setErr(e.message),
    )
    return () => {
      live = false
    }
  }, [model.assetId, gl])
  const r = useMemo(() => (gltf ? buildRig(gltf) : null), [gltf])
  useEffect(() => {
    if (r && model.assetId) setNames(model.assetId, r.morphNames)
  }, [r, model.assetId, setNames])

  // матеріали
  const wind = useMemo<WindUniforms>(() => ({ uWind: { value: new THREE.Vector3() }, uTime: { value: 0 }, uCrown: { value: 1.7 } }), [])
  useEffect(() => {
    if (!r) return
    const tr = modelTranslucency(model)
    const made: THREE.Material[] = []
    for (const m of r.meshes) {
      const orig = r.origMats.get(m)!
      if (model.glbMaterial === 'grey') m.material = greyMat
      else {
        const one = (x: THREE.Material) => {
          const hair = transKindOf(x) === 'hair'
          if (tr <= 0 && !hair) return x
          const t = tr > 0 ? translucentMaterial(x, { kind: transKindOf(x), strength: tr }) : x.clone()
          if (hair) addHairWind(t, wind)
          made.push(t)
          return t
        }
        m.material = Array.isArray(orig) ? orig.map(one) : one(orig)
      }
    }
    return () => made.forEach((x) => x.dispose())
  }, [r, model.glbMaterial, model.translucency, model.assetId])
  // морф-таргети
  useEffect(() => {
    if (!r) return
    for (const m of r.meshes) {
      if (!m.morphTargetDictionary || !m.morphTargetInfluences) continue
      for (const [k, i] of Object.entries(m.morphTargetDictionary)) m.morphTargetInfluences[i] = model.morphs?.[k] ?? 0
    }
  }, [r, model.morphs])

  const scale = r ? model.height / Math.max(0.01, r.height) : 1
  const hasSkel = !!r && Object.keys(r.bones).length >= 6
  const group = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    // вітер від вентиляторів на рівні голови
    const crown = model.position[1] + model.height - model.hipDrop
    wind.uCrown.value = crown
    wind.uTime.value = clock.elapsedTime
    const w = windAt(_v.set(model.position[0], crown - 0.25, model.position[2]), useScene.getState().props)
    wind.uWind.value.lerp(w, 0.08)
    if (!r || !hasSkel) return
    let head: THREE.Euler | null = null
    const neck = r.bones.neck ?? r.bones.head
    if (model.gaze === 'camera' && rig.physCamera && neck && group.current) {
      // камера в системі шиї манекена
      rig.physCamera.getWorldPosition(_v)
      neck.getWorldPosition(_w)
      _v.sub(_w)
      group.current.getWorldQuaternion(_q)
      _v.applyQuaternion(_q.invert())
      const qN = new THREE.Quaternion()
      for (const j of ['pelvis', 'spine', 'neck'] as JointId[]) qN.multiply(new THREE.Quaternion().setFromEuler(_e.set(model.pose[j][0] * DEG, model.pose[j][1] * DEG, model.pose[j][2] * DEG)))
      _v.applyQuaternion(qN.invert())
      const yaw = THREE.MathUtils.clamp(Math.atan2(_v.x, _v.z), -75 * DEG, 75 * DEG)
      const pitch = THREE.MathUtils.clamp(-Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -40 * DEG, 45 * DEG)
      head = new THREE.Euler(pitch, yaw, model.pose.head[2] * DEG)
    }
    applyPose(r, model.pose, head)
    // сидіння: опускаємо таз
    const hips = r.bones.pelvis
    if (hips && r.hipsBindLocal && r.hipsParentInv) {
      // у просторі моделі (до масштабу): точка тазу в привʼязці мінус опускання
      const bindModel = r.hipsBindLocal.clone().applyMatrix4(r.hipsParentInv.clone().invert())
      bindModel.y -= model.hipDrop / scale
      hips.position.copy(bindModel.applyMatrix4(r.hipsParentInv))
    }
  })

  return (
    <group ref={group} position={model.position} rotation-y={(model.rotationY * Math.PI) / 180} visible={model.visible} onClick={onSelect} name="glb-model">
      {r && (
        <group scale={scale} position={[-r.center.x * scale, -r.minY * scale, -r.center.z * scale]}>
          <primitive object={r.root} />
        </group>
      )}
      {!r && !err && (
        <mesh position-y={model.height / 2} {...editorOnly}>
          <boxGeometry args={[0.4, model.height, 0.25]} />
          <meshBasicMaterial color="#E2231A" wireframe />
        </mesh>
      )}
      {err && (
        <mesh position-y={model.height / 2} {...editorOnly}>
          <boxGeometry args={[0.4, model.height, 0.25]} />
          <meshBasicMaterial color="#555" wireframe />
        </mesh>
      )}
      {selected && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.004} {...editorOnly} renderOrder={10}>
          <ringGeometry args={[0.38, 0.405, 48]} />
          <meshBasicMaterial color="#E2231A" transparent opacity={0.9} depthTest={false} />
        </mesh>
      )}
    </group>
  )
}
