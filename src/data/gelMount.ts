import { getFixture, getModifier } from './fixtures'

/** Як і куди реально кріплять фільтр на цю комбінацію приладу й насадки. */
export interface GelMount {
  /** чи ставлять фільтри на цей прилад узагалі */
  ok: boolean
  /** куди кріпиться гель */
  where: string
  /** попередження про нагрів */
  heat?: string
  /** порада */
  tip?: string
}

/** Галоген / вольфрам: низька світловіддача на ват. */
const isHot = (efficacy: number) => efficacy < 30

export function gelMount(fixtureId: string, modifierId: string): GelMount {
  const fx = getFixture(fixtureId)
  const mod = getModifier(modifierId)
  if (fx.id === 'candle') return { ok: false, where: 'Свічку не гелюють: колір полумʼя дає лише кольорове скло свічника. Потрібен інший колір — постав окремий прилад.' }
  if (fx.head === 'neon') return { ok: false, where: 'Неон світить кольором самої трубки (або з меню RGB). Гель на неон не ставлять.' }

  let where: string
  switch (mod.kind) {
    case 'bare':
      where =
        fx.head === 'speedlight' ? 'Гель на гумці або кліпсі прямо на голові спідлайта.'
        : fx.head === 'ringflash' ? 'Кліпсовий гель-кільце на фронт кільцевого спалаху.'
        : fx.head === 'fresnel' || fx.head === 'hmi' ? 'Гель у рамці, вставленій у пази шторок перед лінзою.'
        : fx.head === 'panel' || fx.head === 'ringlamp' ? 'Лист гелю на дифузор панелі (липучки або магнітна рамка).'
        : fx.head === 'tube' ? 'Гель-«рукав» (трубка з гелю), натягнутий на лампу.'
        : fx.head === 'bulb' ? 'Кольорова лампа або гель-«рукав» навколо плафона.'
        : 'Гель у магнітному або кліпсовому тримачі на лампі.'
      break
    case 'reflector':
    case 'barndoors':
      where = 'Гель у кліпсах (прищіпках) на шторках або в гель-рамці рефлектора.'
      break
    case 'snoot':
      where = 'Гель-диск усередині тубуса, між лампою і сотами.'
      break
    case 'fresnel':
      where = 'Гель у рамці перед лінзою, у пазах шторок.'
      break
    case 'optical':
      where = 'Фільтр у слоті оптичної насадки, поруч із гобо-тримачем.'
      break
    case 'softbox':
    case 'octa':
    case 'strip':
    case 'lantern':
      where = 'Гель на лампі всередині (магнітний або кліпсовий тримач) — кольором світиться весь фронт. Для невеликих боксів кладуть і лист гелю поверх зовнішнього дифузора.'
      break
    case 'para':
      where = 'Гель на лампі всередині параболи (тримач на штанзі фокусування). Лист на весь фронт не ставлять — занадто великий.'
      break
    case 'beauty':
      where = 'Гель на лампі під дефлектором або лист гелю поверх білої шкарпетки.'
      break
    case 'umbrella':
      where = 'Гель на лампі (кліпса на рефлекторі) — кольором світить уся парасоля.'
      break
    case 'tubediff':
      where = 'Гель-«рукав» на трубці під дифузором.'
      break
    case 'paneldiff':
      where = 'Гель між панеллю й дифузором (на липучках).'
      break
    default:
      where = 'Гель у рамці перед приладом.'
  }

  let heat: string | undefined
  let tip: string | undefined
  if (fx.category === 'impulse') {
    heat = 'Сам спалах гель не плавить, гріє пілотне світло: галогенову пілотку вимкни або постав на мінімум, гель кріпи не впритул до колби (3–5 см). LED-пілот безпечний.'
  } else if (fx.head === 'hmi' || isHot(fx.efficacy)) {
    heat = 'Вольфрам і HMI дуже гріються: лише термостійкий гель і лише в рамці на шторках, не на лінзі чи колбі. Насичені кольори вигоряють за кілька годин — міняй гель.'
  } else {
    tip = 'LED майже не гріється — гель можна кріпити прямо на прилад.'
  }
  if (fx.rgb) tip = 'RGB-прилад: колір зазвичай ставлять у меню приладу. Гель — коли потрібен конкретний відтінок або корекція.'
  return { ok: true, where, heat, tip }
}
