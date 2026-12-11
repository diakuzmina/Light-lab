import { getFixture, getModifier, type EmitMode, type Fixture, type Modifier } from '../data/fixtures'
import type { LightItem, PhysCamera } from '../store/scene'
import { kelvinToLinearRGB } from './color'
import { syncSpeedFor } from '../data/camera'
import { combineFilters } from '../data/filters'

const DEG = Math.PI / 180

/** Тілесний кут конуса з повним кутом beam (°). Для 120° це π — як у ламбертівського джерела. */
export function coneSolidAngle(beamDeg: number) {
  const half = Math.min(179, beamDeg) / 2
  return 2 * Math.PI * (1 - Math.cos(half * DEG))
}

export interface Emission {
  color: [number, number, number]
  /** Еквівалентний світловий потік за час витримки, лм (імпульс уже переведено) */
  flux: number
  /** Потік на виході приладу без насадки, лм */
  fluxBare: number
  mode: EmitMode
  areaW: number
  areaH: number
  /** Яскравість RectAreaLight, кд/м² */
  areaL: number
  /** Яскравість площі без частки тіньового спота — для path tracing, де площа сама дає тіні */
  areaLFull: number
  /** Сила світла спота, кд */
  spotI: number
  spotHalf: number // рад
  spotPenumbra: number
  /** Сила світла точкового джерела, кд */
  pointI: number
  /** Яскравість видимої світної поверхні, кд/м² */
  faceL: number
  /** Від точки кріплення до світної поверхні, м */
  emitOffset: number
  beamDeg: number
  /** Ефективний розмір джерела (визначає мʼякість), м */
  sizeM: number
  lossStops: number
  shadowRadius: number
  /** Частка запису спалаху при витримці коротшій за синхронізацію */
  syncFactor: number
  /** Повна імпульсна енергія на поточній потужності, Дж */
  joules?: number
  /** Споживання постійного світла, Вт */
  wattsNow?: number
  /** Чи є маска (шторки/ножі) */
  masked: boolean
  /** Втрати у фільтрах, ступені */
  filterLoss: number
  /** Підсумковий колір фільтрів (лінійний, Y = 1) */
  filterColor: [number, number, number]
  /** Сумарна дифузія фільтрів 0…1 */
  filterSpread: number
  /** соти на м'якій насадці: віртуальна вершина за фронтом (м), півкут (рад), розміри та форма джерела */
  grid?: { half: number; apex: number; w: number; h: number; round: boolean }
}

function hueToRGB(h: number): [number, number, number] {
  const k = (n: number) => (n + h / 60) % 6
  const f = (n: number) => 1 - Math.max(0, Math.min(k(n), 4 - k(n), 1))
  // HSV→RGB (V = 1) у гамма-просторі, переводимо в лінійний
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  return [lin(f(5)), lin(f(3)), lin(f(1))]
}

export function lightColor(l: LightItem, fx: Fixture, mod: Modifier): [number, number, number] {
  let [r, g, b] = kelvinToLinearRGB(l.cct)
  // tint: + у бік пурпурного (менше зеленого), − у бік зеленого
  g *= 1 - l.tint * 0.15
  if (fx.rgb && l.colorMode === 'hsi') {
    const h = hueToRGB(l.hue)
    const yh = 0.2126 * h[0] + 0.7152 * h[1] + 0.0722 * h[2]
    // насичені кольори в HSI-приладах дають менше люменів, ніж білий
    const k = 1 / (0.3 + 0.7 * yh)
    r = r * (1 - l.sat) + h[0] * k * l.sat
    g = g * (1 - l.sat) + h[1] * k * l.sat
    b = b * (1 - l.sat) + h[2] * k * l.sat
  }
  if (mod.surface === 'gold') {
    r *= 1.15
    g *= 0.92
    b *= 0.55
  }
  return [r, g, b]
}

export function impulseFraction(stops: number) {
  return Math.pow(2, stops)
}

/** «1/4 +0.3» — як на дисплеї спалаху. */
export function formatImpulse(stops: number) {
  const whole = Math.floor(stops + 1e-6)
  const tenth = Math.round((stops - whole) * 10)
  const frac = whole === 0 ? '1/1' : `1/${Math.pow(2, -whole)}`
  return tenth ? `${frac} +0.${tenth}` : frac
}

export function computeEmission(l: LightItem, cam: PhysCamera): Emission {
  const fx = getFixture(l.fixtureId)
  const mod = getModifier(l.modifierId)
  const o = l.mod

  // 1. Вихід приладу
  let fluxBare: number
  let syncFactor = 1
  let joules: number | undefined
  let wattsNow: number | undefined
  if (fx.category === 'impulse') {
    joules = (fx.energy ?? 0) * impulseFraction(l.power)
    // Енергію спалаху «розмазуємо» на час витримки: тоді спільна формула експозиції k·t
    // дає результат, що не залежить від витримки — як у реальній камері.
    const sync = syncSpeedFor(cam.bodyId)
    syncFactor = cam.shutter < sync - 1e-9 ? cam.shutter / sync : 1
    fluxBare = (joules * fx.efficacy * syncFactor) / cam.shutter
    // пілотне світло (галоген ~6 лм на кожен Дж максимальної енергії) — майже не впливає на кадр
    if (l.modeling) fluxBare += (fx.energy ?? 0) * 6 * (l.power + 9) / 9
  } else {
    wattsNow = (fx.watts ?? 0) * (l.power / 100)
    fluxBare = wattsNow * fx.efficacy
  }

  // 2. Насадка та опції
  let T = mod.transmission
  let beam = mod.beam || fx.bareBeam
  let mode: EmitMode = mod.emit
  let sizeFactor = 1
  let penumbra = 0.5
  let w = mod.w
  let h = mod.h
  let emitOffset = mod.depth
  let masked = false

  switch (mod.kind) {
    case 'bare': {
      w = h = fx.bareSize
      emitOffset = fx.head === 'tube' || fx.head === 'neon' || fx.head === 'bulb' ? 0 : 0.03
      if (fx.head === 'speedlight') {
        beam = 80 - o.zoom * 55 // зум голови 24 → 105 мм
        mode = 'spot'
        penumbra = 0.55
      } else if (fx.head === 'tube' || fx.head === 'neon') {
        mode = 'area'
        w = fx.bareSize
        h = fx.length ?? 1
      } else if (fx.head === 'panel' || fx.head === 'ringflash' || fx.head === 'ringlamp') {
        mode = 'area'
        if (fx.panelSize) [w, h] = fx.panelSize
      } else if (fx.head === 'fresnel' || fx.head === 'hmi') {
        mode = 'spot'
        penumbra = 0.6
      } else if (fx.bareBeam >= 170) {
        mode = 'point'
      } else {
        mode = 'spot'
        penumbra = 0.8
      }
      break
    }
    case 'softbox':
    case 'octa':
    case 'strip': {
      if (o.innerDiff) T *= 0.7
      if (o.outerDiff) T *= 0.7
      sizeFactor = o.outerDiff ? (o.innerDiff ? 1 : 0.92) : o.innerDiff ? 0.7 : 0.42
      break
    }
    case 'beauty': {
      if (o.sock) {
        T *= 0.62
        beam += 15
      } else sizeFactor = 0.8
      if (!o.deflector) {
        // без дефлектора — гаряча пляма по центру
        sizeFactor *= 0.6
        beam -= 15
      }
      break
    }
    case 'umbrella':
    case 'para': {
      if (mod.focusable) {
        beam = 22 + (mod.beam * 1.35 - 22) * o.focus
        sizeFactor = 0.35 + 0.65 * o.focus
      }
      break
    }
    case 'reflector':
    case 'snoot': {
      penumbra = mod.kind === 'snoot' ? 0.3 : 0.5
      break
    }
    case 'barndoors': {
      penumbra = 0.4
      masked = o.doors.some((d) => d > 2)
      break
    }
    case 'fresnel': {
      beam = 14 + o.zoom * 48
      penumbra = 0.35 + o.zoom * 0.25
      masked = o.doors.some((d) => d > 2)
      // у споті та сама енергія в меншому куті — френель «збирає» світло
      break
    }
    case 'optical': {
      const base = mod.zoomRange ? mod.zoomRange[0] + (mod.zoomRange[1] - mod.zoomRange[0]) * o.zoom : mod.beam
      beam = base * (0.25 + 0.75 * o.iris)
      penumbra = 0.4 - 0.38 * o.edge
      masked = o.blades.some((b) => b > 0.01)
      break
    }
    case 'lantern': {
      if (o.skirt) T *= 0.8
      emitOffset = mod.depth / 2 + 0.12
      break
    }
    case 'tubediff':
      w = mod.w
      h = fx.length ?? 1
      emitOffset = 0
      break
    case 'paneldiff':
      if (fx.panelSize) {
        w = fx.panelSize[0] + 0.02
        h = fx.panelSize[1] + 0.02
      }
      break
  }

  // Соти: кожна точка світної поверхні світить лише в межах ±кут сот.
  // Пляма = форма джерела, «розмита» конусом сот: м'яке плато + рівний спад до краю, не круглий спот.
  let gridded = false
  if (o.grid && mod.grids?.includes(o.grid)) {
    beam = Math.min(beam, o.grid)
    T *= 0.7
    if (mode === 'area') {
      mode = 'spot'
      gridded = true
    } else penumbra = Math.max(penumbra, 0.65)
  }

  // 3. Фільтри в рамці: колір і втрати перемножуються, дифузія розширює промінь і збільшує джерело
  const fs = combineFilters(l.filters, l.cct)
  const fY = Math.pow(2, -fs.lossStops)
  const filterColor: [number, number, number] = [fs.color[0] / fY, fs.color[1] / fY, fs.color[2] / fY]
  T *= fY
  if (fs.spread > 0) {
    if (mode !== 'area') {
      beam += (Math.min(170, Math.max(beam * 2.2, 100)) - beam) * fs.spread
      sizeFactor *= 1 + fs.spread * 1.4
    } else sizeFactor *= 1 + fs.spread * 0.1
    penumbra = Math.min(1, Math.max(penumbra, 0.35 + fs.spread * 0.6))
  }

  const flux = fluxBare * T
  const lossStops = Math.log2(1 / T)
  w *= sizeFactor
  h *= sizeFactor
  const sizeM = Math.max(w, h)

  // Площа випромінювача: коло й октагон — через еквівалентний квадрат
  const shapeArea = mod.shape === 'disc' ? (Math.PI / 4) * w * h : mod.shape === 'octa' ? 0.828 * w * h : w * h
  let areaW = w
  let areaH = h
  if (mod.shape === 'disc' || mod.shape === 'octa') areaW = areaH = Math.sqrt(shapeArea)
  const A = Math.max(1e-4, areaW * areaH)
  const isLinear = (fx.head === 'tube' || fx.head === 'neon') && (mod.kind === 'bare' || mod.kind === 'tubediff')

  let areaL = 0
  let areaLFull = 0
  let spotI = 0
  let pointI = 0
  let faceL: number
  let spotHalf = (Math.min(170, beam) / 2) * DEG

  const lc = lightColor(l, fx, mod)
  const r = lc[0] * filterColor[0]
  const g = lc[1] * filterColor[1]
  const b = lc[2] * filterColor[2]
  if (mode === 'area') {
    // RectAreaLight у three.js не відкидає тіней: частину потоку несе співвісний тіньовий спот.
    const share = l.castShadow ? Math.min(0.6, Math.max(0.35, 0.35 + (120 - beam) / 200)) : 0
    if (isLinear) {
      // ламбертівський циліндр: L = Φ / (π² · d · довжина)
      areaL = (flux * (1 - share)) / (Math.PI * Math.PI * A)
      areaLFull = flux / (Math.PI * Math.PI * A)
      faceL = flux / (Math.PI * Math.PI * A)
    } else {
      areaL = (flux * (1 - share)) / (Math.PI * A)
      areaLFull = flux / (Math.PI * A)
      faceL = flux / (Math.PI * shapeArea)
    }
    spotI = (share * flux) / coneSolidAngle(Math.max(beam, 60))
    spotHalf = Math.min(80, Math.max(beam, 100) / 2) * DEG
    penumbra = 1
  } else if (mode === 'spot') {
    spotI = flux / coneSolidAngle(beam)
    // дрібна світна поверхня (відбивач/лінза) — дуже яскрава
    faceL = flux / (Math.PI * Math.max(0.004, shapeArea || fx.bareSize * fx.bareSize))
  } else {
    pointI = flux / (4 * Math.PI)
    const rad = mod.kind === 'lantern' ? mod.w / 2 : fx.bareSize / 2
    faceL = flux / (Math.PI * 4 * Math.PI * rad * rad)
  }

  // Віртуальна вершина за фронтом: звідси зовнішній кут плями дорівнює куту сот, а розмір на фронті — розміру джерела
  let grid: Emission['grid']
  if (gridded) {
    const half = (beam / 2) * DEG
    const apex = sizeM / 2 / Math.tan(half)
    grid = { half, apex, w, h, round: mod.shape !== 'rect' }
  }

  const shadowRadius = Math.min(26, 1.5 + sizeM * 13)
  return {
    grid,
    color: [r, g, b],
    flux,
    fluxBare,
    mode,
    areaW,
    areaH,
    areaL,
    areaLFull,
    spotI,
    spotHalf,
    spotPenumbra: penumbra,
    pointI,
    faceL,
    emitOffset,
    beamDeg: beam,
    sizeM,
    lossStops,
    shadowRadius,
    syncFactor,
    joules,
    wattsNow,
    masked,
    filterLoss: fs.lossStops,
    filterColor,
    filterSpread: fs.spread,
  }
}

/** Освітленість (лк) у точці на осі на відстані d від світної поверхні. */
export function illuminanceOnAxis(e: Emission, d: number) {
  const dd = Math.max(0.05, d)
  let E = 0
  if (e.areaL > 0) {
    const A = e.areaW * e.areaH
    E += (e.areaL * A) / (dd * dd + A / Math.PI)
  }
  const ds = dd + (e.grid?.apex ?? 0)
  E += e.spotI / (ds * ds)
  E += e.pointI / (dd * dd)
  return E
}
