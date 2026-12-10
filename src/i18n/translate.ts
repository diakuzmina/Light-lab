// UA/EN interface switch. The UI is written in Ukrainian; for English, a DOM
// translator rewrites text nodes and a few attributes in place (and restores
// them when switching back), and canvas text drawn by the diagram and the
// lighting sheet goes through the same phrase dictionary.
import dict from './en'

export type Lang = 'uk' | 'en'

const exact = new Map<string, string>()
const lower = new Map<string, string>()
for (const line of dict.split('\n')) {
  const i = line.indexOf(' | ')
  if (i <= 0) continue
  const uk = line.slice(0, i).trim()
  const en = line.slice(i + 3).trim()
  if (!exact.has(uk)) exact.set(uk, en)
  const k = uk.toLocaleLowerCase('uk')
  if (!lower.has(k)) lower.set(k, en)
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const keys = [...lower.keys()].sort((a, b) => b.length - a.length)
const RE = new RegExp(`(?<![\\p{L}ʼ'])(?:${keys.map(esc).join('|')})(?![\\p{L}ʼ'])`, 'giu')
const CYR = /[Ѐ-ӿ]/

const isUpper = (s: string) => s === s.toLocaleUpperCase('uk') && s !== s.toLocaleLowerCase('uk')

function pick(m: string): string {
  const e = exact.get(m)
  if (e !== undefined) return e
  const en = lower.get(m.toLocaleLowerCase('uk'))
  if (en === undefined) return m
  // Whole-caps source → caps output (labels like "FR.01 — ОБЛАДНАННЯ");
  // a one-letter caps word ("З", "М") is just sentence case.
  if (m.length > 1 && isUpper(m)) return en.toUpperCase()
  if (m[0] !== m[0].toLocaleLowerCase('uk')) return en[0].toUpperCase() + en.slice(1)
  return en
}

const cache = new Map<string, string>()
/** Translate Ukrainian UI text to English, phrase by phrase. */
export function toEn(s: string): string {
  if (!CYR.test(s)) return s
  const hit = cache.get(s)
  if (hit !== undefined) return hit
  const out = s.replace(RE, pick)
  if (cache.size > 5000) cache.clear()
  cache.set(s, out)
  return out
}

let current: Lang = 'uk'
export const getLang = () => current
/** Translate a string for the current language (for code that builds text itself). */
export const tr = (s: string) => (current === 'en' ? toEn(s) : s)

// ---------------------------------------------------------------- DOM side

const ATTRS = ['title', 'placeholder', 'aria-label'] as const
const textOrig = new WeakMap<Text, string>()
const attrOrig = new WeakMap<Element, Map<string, string>>()
let observer: MutationObserver | null = null
let writing = false
if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__i18n = { textOrig, toEn }

function doText(n: Text) {
  const v = n.data
  if (!CYR.test(v)) return
  const t = toEn(v)
  if (t === v) return
  textOrig.set(n, v)
  n.data = t
}

function doAttrs(el: Element) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a)
    if (!v || !CYR.test(v)) continue
    const t = toEn(v)
    if (t === v) continue
    let m = attrOrig.get(el)
    if (!m) attrOrig.set(el, (m = new Map()))
    m.set(a, v)
    el.setAttribute(a, t)
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return doText(root as Text)
  if (root.nodeType !== Node.ELEMENT_NODE) return
  const el = root as Element
  if (el.closest('[data-no-tr]')) return
  doAttrs(el)
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) =>
      n.nodeType === Node.ELEMENT_NODE && ((n as Element).tagName === 'SCRIPT' || (n as Element).tagName === 'STYLE' || (n as Element).hasAttribute('data-no-tr'))
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  })
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) doText(n as Text)
    else doAttrs(n as Element)
  }
}

function startObserver() {
  observer = new MutationObserver((recs) => {
    if (writing) return
    writing = true
    try {
      for (const r of recs) {
        if (r.type === 'characterData') doText(r.target as Text)
        else if (r.type === 'attributes') doAttrs(r.target as Element)
        else r.addedNodes.forEach((n) => n.isConnected && walk(n))
      }
    } finally {
      writing = false
    }
  })
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...ATTRS],
  })
}

function restore() {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) {
      const t = n as Text
      const o = textOrig.get(t)
      // React may have rewritten the node since; only restore what we wrote.
      if (o !== undefined && t.data === toEn(o)) t.data = o
      textOrig.delete(t)
    } else {
      const el = n as Element
      const m = attrOrig.get(el)
      if (!m) continue
      for (const [a, o] of m) if (el.getAttribute(a) === toEn(o)) el.setAttribute(a, o)
      attrOrig.delete(el)
    }
  }
}

// ------------------------------------------------------------- canvas side

let canvasPatched = false
function patchCanvas() {
  if (canvasPatched) return
  canvasPatched = true
  const P = CanvasRenderingContext2D.prototype
  const fill = P.fillText
  const stroke = P.strokeText
  const measure = P.measureText
  P.fillText = function (t: string, ...rest: [number, number, number?]) {
    return fill.call(this, tr(String(t)), ...rest)
  }
  P.strokeText = function (t: string, ...rest: [number, number, number?]) {
    return stroke.call(this, tr(String(t)), ...rest)
  }
  P.measureText = function (t: string) {
    return measure.call(this, tr(String(t)))
  }
}

/** Switch the interface language. Safe to call repeatedly. */
export function applyLang(lang: Lang) {
  patchCanvas()
  document.documentElement.lang = lang
  if (lang === current && (lang === 'uk' || observer)) return
  current = lang
  if (lang === 'en') {
    writing = true
    walk(document.body)
    writing = false
    if (!observer) startObserver()
  } else {
    observer?.disconnect()
    observer = null
    restore()
  }
}
