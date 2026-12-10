/**
 * Пози манекена. Кожен суглоб — локальні кути Ейлера (°, порядок XYZ) відносно батьківського суглоба.
 * Модель дивиться в +Z, ліва рука — на +X.
 *  - плече: z — відведення вбік (L: +, R: −), x — вперед (−) / назад (+), y — ротація
 *  - лікоть: x — згин (−)
 *  - стегно: x — вперед (−); коліно: x — згин (+)
 *  - голова: y — поворот (+ — до лівого плеча), x — нахил униз (+), z — нахил до плеча
 */
export type JointId =
  | 'pelvis'
  | 'spine'
  | 'neck'
  | 'head'
  | 'shoulderL'
  | 'elbowL'
  | 'wristL'
  | 'shoulderR'
  | 'elbowR'
  | 'wristR'
  | 'hipL'
  | 'kneeL'
  | 'ankleL'
  | 'hipR'
  | 'kneeR'
  | 'ankleR'

export type Euler3 = [number, number, number]
export type PoseJoints = Partial<Record<JointId, Euler3>>

export const JOINT_NAMES: Record<JointId, string> = {
  pelvis: 'Таз',
  spine: 'Корпус',
  neck: 'Шия',
  head: 'Голова',
  shoulderL: 'Ліве плече',
  elbowL: 'Лівий лікоть',
  wristL: 'Ліва кисть',
  shoulderR: 'Праве плече',
  elbowR: 'Правий лікоть',
  wristR: 'Права кисть',
  hipL: 'Ліве стегно',
  kneeL: 'Ліве коліно',
  ankleL: 'Ліва стопа',
  hipR: 'Праве стегно',
  kneeR: 'Праве коліно',
  ankleR: 'Права стопа',
}

export const REST: Record<JointId, Euler3> = {
  pelvis: [0, 0, 0],
  spine: [0, 0, 0],
  neck: [0, 0, 0],
  head: [0, 0, 0],
  shoulderL: [0, 0, 7.5],
  elbowL: [-10, 0, 0],
  wristL: [0, 0, 0],
  shoulderR: [0, 0, -7.5],
  elbowR: [-10, 0, 0],
  wristR: [0, 0, 0],
  hipL: [0, 0, 1],
  kneeL: [0, 0, 0],
  ankleL: [0, 0, 0],
  hipR: [0, 0, -1],
  kneeR: [0, 0, 0],
  ankleR: [0, 0, 0],
}

export interface PoseDef {
  id: string
  name: string
  group: 'Стоячи' | 'Сидячи' | 'Fashion'
  joints: PoseJoints
  /** наскільки опустити таз (м, для моделі 1.70) — для сидячих поз */
  hipDrop?: number
  /** підказка, що потрібен реквізит */
  seat?: 'cube' | 'chair' | 'stool'
}

export const POSES: PoseDef[] = [
  { id: 'stand', name: 'Стоячи, нейтрально', group: 'Стоячи', joints: {} },
  {
    id: 'contrapposto',
    name: 'Контрапост',
    group: 'Стоячи',
    joints: { pelvis: [0, 0, 4], spine: [0, 0, -6], head: [0, 0, 4], hipL: [-4, 0, 3], kneeL: [9, 0, 0], ankleL: [-4, 0, 0], hipR: [0, 0, -4], shoulderR: [0, 0, -10], elbowR: [-18, 0, 0] },
  },
  { id: 'threequarter', name: '¾ до камери', group: 'Стоячи', joints: { pelvis: [0, 38, 0], spine: [0, -8, 0], head: [0, -22, 0], hipL: [-3, 0, 2], kneeL: [5, 0, 0] } },
  { id: 'profile', name: 'Профіль', group: 'Стоячи', joints: { pelvis: [0, 90, 0], head: [0, 0, 0], hipL: [-6, 0, 1], kneeL: [8, 0, 0] } },
  { id: 'lookback', name: 'Погляд через плече', group: 'Стоячи', joints: { pelvis: [0, 150, 0], spine: [0, -25, 0], neck: [0, -20, 0], head: [-5, -40, 0] } },
  {
    id: 'handsface',
    name: 'Руки біля обличчя',
    group: 'Стоячи',
    joints: { head: [6, 0, 0], shoulderL: [-38, 0, -20], elbowL: [-138, 0, 0], wristL: [0, 0, -10], shoulderR: [-38, 0, 20], elbowR: [-138, 0, 0], wristR: [0, 0, 10] },
  },
  {
    id: 'chin',
    name: 'Рука під підборіддям',
    group: 'Стоячи',
    joints: { head: [4, 8, 4], spine: [0, 0, 0], shoulderL: [-30, 0, -14], elbowL: [-140, 0, 0], shoulderR: [-20, 0, 10], elbowR: [-95, 0, 0] },
  },
  { id: 'armsup', name: 'Руки за головою', group: 'Fashion', joints: { head: [-6, 0, 0], shoulderL: [-10, 0, 150], elbowL: [-125, 0, 0], shoulderR: [-10, 0, -150], elbowR: [-125, 0, 0], spine: [-4, 0, 0] } },
  {
    id: 'handhip',
    name: 'Рука на поясі',
    group: 'Fashion',
    joints: { pelvis: [0, 12, 5], spine: [0, -6, -5], head: [-3, -10, 4], shoulderL: [8, -80, 42], elbowL: [-100, 0, 0], hipR: [-6, 0, -4], kneeR: [10, 0, 0] },
  },
  {
    id: 'handships',
    name: 'Обидві руки на поясі',
    group: 'Fashion',
    joints: { shoulderL: [8, -80, 42], elbowL: [-100, 0, 0], shoulderR: [8, 80, -42], elbowR: [-100, 0, 0], hipL: [0, 0, 6], hipR: [0, 0, -6], head: [-4, 0, 0] },
  },
  {
    id: 'walk',
    name: 'Fashion-крок',
    group: 'Fashion',
    joints: { pelvis: [0, 6, 0], spine: [0, -10, 0], hipL: [-22, 0, 0], kneeL: [12, 0, 0], ankleL: [6, 0, 0], hipR: [14, 0, 0], kneeR: [18, 0, 0], ankleR: [-12, 0, 0], shoulderL: [14, 0, 9], shoulderR: [-16, 0, -9], elbowR: [-22, 0, 0] },
  },
  {
    id: 'crossed',
    name: 'Схрещені руки',
    group: 'Fashion',
    joints: { shoulderL: [-38, 30, -18], elbowL: [-112, 0, 0], shoulderR: [-34, -30, 18], elbowR: [-112, 0, 0], head: [-2, 0, 0] },
  },
  {
    id: 'sitcube',
    name: 'Сидячи на кубі',
    group: 'Сидячи',
    seat: 'cube',
    hipDrop: 0.43,
    joints: { spine: [6, 0, 0], hipL: [-88, 0, 6], kneeL: [86, 0, 0], hipR: [-88, 0, -6], kneeR: [86, 0, 0], shoulderL: [-22, 0, 4], elbowL: [-42, 0, 0], shoulderR: [-22, 0, -4], elbowR: [-42, 0, 0], head: [4, 0, 0] },
  },
  {
    id: 'sitchair',
    name: 'Сидячи на стільці, нога на ногу',
    group: 'Сидячи',
    seat: 'chair',
    hipDrop: 0.43,
    joints: { spine: [-6, 0, 0], hipL: [-95, 0, -12], kneeL: [80, 0, 0], hipR: [-84, 0, -2], kneeR: [86, 0, 0], shoulderL: [-14, 0, 6], elbowL: [-55, 0, 0], shoulderR: [-10, 0, -6], elbowR: [-50, 0, 0] },
  },
  {
    id: 'sitstool',
    name: 'На високому табуреті',
    group: 'Сидячи',
    seat: 'stool',
    hipDrop: 0.2,
    joints: { hipL: [-75, 0, 4], kneeL: [65, 0, 0], hipR: [-55, 0, -4], kneeR: [30, 0, 0], ankleR: [10, 0, 0], shoulderL: [-15, 0, 6], elbowL: [-45, 0, 0], shoulderR: [-15, 0, -6], elbowR: [-45, 0, 0], head: [2, 10, 0] },
  },
  {
    id: 'sitfloor',
    name: 'Сидячи на підлозі',
    group: 'Сидячи',
    hipDrop: 0.86,
    joints: { spine: [-10, 0, 0], hipL: [-80, 0, 12], kneeL: [110, 0, 0], hipR: [-88, 0, -10], kneeR: [20, 0, 0], shoulderL: [20, 0, 18], elbowL: [-5, 0, 0], shoulderR: [-35, 0, -6], elbowR: [-40, 0, 0], head: [-4, 12, 0] },
  },
]

export function getPose(id: string) {
  return POSES.find((p) => p.id === id) ?? POSES[0]
}

/** Повна поза (усі суглоби) з пресету. */
export function poseJoints(id: string): Record<JointId, Euler3> {
  const p = getPose(id)
  const out = { ...REST }
  for (const k of Object.keys(p.joints) as JointId[]) out[k] = p.joints[k]!
  return out
}
