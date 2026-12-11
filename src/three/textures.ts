import * as THREE from 'three'

const cache = new Map<string, THREE.Texture>()

function rand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function makeCanvas(size: number) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return c
}

/** Паркет «ялинкою»: короткі дощечки під 45°, тон кожної трохи свій, тонкі шви. */
export function parquetTexture() {
  if (cache.has('parquet')) return cache.get('parquet')!
  const size = 1024
  const c = makeCanvas(size)
  const g = c.getContext('2d')!
  const r = rand(33)
  g.fillStyle = '#5a3a22'
  g.fillRect(0, 0, size, size)
  // «французька ялинка»: смуги шириною 25 см, у сусідніх смугах дощечки під +45° і −45°
  const cw = 256
  const per = size / 12 // крок дощечок по вертикалі, ціле число на плитку — без шва
  const Wd = per / Math.SQRT2
  const L = (cw / Math.SQRT1_2) * 1.02
  for (let col = 0; col < size / cw; col++) {
    const dir = col % 2 ? 1 : -1
    g.save()
    g.beginPath()
    g.rect(col * cw, 0, cw, size)
    g.clip()
    for (let row = -2; row < 15; row++) {
      g.save()
      g.translate(col * cw + cw / 2, row * per + (col % 2) * per * 0.5)
      g.rotate((dir * Math.PI) / 4)
      const b = 70 + r() * 45
      g.fillStyle = `rgb(${b + 52},${b + 18},${b - 22})`
      g.fillRect(-L / 2, -Wd / 2, L, Wd)
      for (let k = 0; k < 10; k++) {
        const yy = -Wd / 2 + r() * Wd
        g.strokeStyle = `rgba(${40 + r() * 30},${24 + r() * 16},10,${0.1 + r() * 0.15})`
        g.lineWidth = 0.6 + r() * 1.2
        g.beginPath()
        g.moveTo(-L / 2, yy)
        for (let xx = -L / 2; xx <= L / 2; xx += 24) g.lineTo(xx, yy + Math.sin(xx * 0.03 + k) * 1.5)
        g.stroke()
      }
      g.strokeStyle = 'rgba(20,12,6,0.8)'
      g.lineWidth = 2
      g.strokeRect(-L / 2, -Wd / 2, L, Wd)
      g.restore()
    }
    g.restore()
    g.fillStyle = 'rgba(20,12,6,0.8)'
    g.fillRect(col * cw, 0, 2, size)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  cache.set('parquet', t)
  return t
}

/** Бетон: шумові плями + дрібне зерно + тонкі тріщини. */
export function concreteTexture() {
  if (cache.has('concrete')) return cache.get('concrete')!
  const size = 1024
  const c = makeCanvas(size)
  const g = c.getContext('2d')!
  const r = rand(7)
  g.fillStyle = '#8d8a85'
  g.fillRect(0, 0, size, size)
  for (let i = 0; i < 900; i++) {
    const x = r() * size
    const y = r() * size
    const rad = 20 + r() * 140
    const v = 120 + r() * 40
    const grd = g.createRadialGradient(x, y, 0, x, y, rad)
    grd.addColorStop(0, `rgba(${v},${v - 3},${v - 6},0.10)`)
    grd.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grd
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
  }
  const img = g.getImageData(0, 0, size, size)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * 22
    img.data[i] += n
    img.data[i + 1] += n
    img.data[i + 2] += n
  }
  g.putImageData(img, 0, 0)
  g.strokeStyle = 'rgba(60,58,55,0.35)'
  g.lineWidth = 1
  for (let i = 0; i < 6; i++) {
    g.beginPath()
    let x = r() * size
    let y = r() * size
    g.moveTo(x, y)
    for (let k = 0; k < 40; k++) {
      x += (r() - 0.5) * 30
      y += (r() - 0.3) * 20
      g.lineTo(x, y)
    }
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  cache.set('concrete', t)
  return t
}

/** Дерев'яна дошка: смуги з волокнами. */
export function woodTexture() {
  if (cache.has('wood')) return cache.get('wood')!
  const size = 1024
  const c = makeCanvas(size)
  const g = c.getContext('2d')!
  const r = rand(21)
  const planks = 8
  const pw = size / planks
  for (let p = 0; p < planks; p++) {
    const base = 95 + r() * 35
    g.fillStyle = `rgb(${base + 40},${base + 8},${base - 30})`
    g.fillRect(p * pw, 0, pw, size)
    for (let k = 0; k < 70; k++) {
      const x = p * pw + r() * pw
      g.strokeStyle = `rgba(${50 + r() * 30},${30 + r() * 20},${15},${0.08 + r() * 0.12})`
      g.lineWidth = 0.6 + r() * 1.8
      g.beginPath()
      g.moveTo(x, 0)
      for (let y = 0; y <= size; y += 32) g.lineTo(x + Math.sin(y * 0.01 + k) * (2 + r() * 3), y)
      g.stroke()
    }
    // торцеві шви
    const seam = r() * size
    g.fillStyle = 'rgba(25,15,8,0.6)'
    g.fillRect(p * pw, seam, pw, 2)
    g.fillStyle = 'rgba(20,12,6,0.7)'
    g.fillRect(p * pw, 0, 2, size)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  cache.set('wood', t)
  return t
}
