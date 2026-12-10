/**
 * Колір абсолютно чорного тіла (Tanner Helland approximation) у лінійному sRGB,
 * нормований на яскравість (Y = 1), щоб температура не змінювала експозицію.
 */
export function kelvinToLinearRGB(kelvin: number): [number, number, number] {
  const t = Math.min(40000, Math.max(1000, kelvin)) / 100
  let r: number, g: number, b: number
  if (t <= 66) {
    r = 255
    g = 99.4708025861 * Math.log(t) - 161.1195681661
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592)
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492)
    b = 255
  }
  const toLin = (v: number) => {
    const c = Math.min(255, Math.max(0, v)) / 255
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  const lr = toLin(r)
  const lg = toLin(g)
  const lb = toLin(b)
  const y = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
  return [lr / y, lg / y, lb / y]
}

/** Підсилення каналів камери для балансу білого (нормоване на зелений). */
export function whiteBalanceGain(kelvin: number): [number, number, number] {
  const [r, g, b] = kelvinToLinearRGB(kelvin)
  return [g / r, 1, g / b]
}

export function hexToLinear(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16)
  const toLin = (v: number) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  return [toLin((n >> 16) & 255), toLin((n >> 8) & 255), toLin(n & 255)]
}
