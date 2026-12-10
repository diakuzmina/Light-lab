/** Вбудовані реалістичні моделі людей зі скелетом (пози працюють). Microsoft Rocketbox, ліцензія MIT — див. public/models/people/LICENSE.txt. */
export const PEOPLE = [
  { id: 'female-01', name: 'Жінка · рожева сорочка', meta: '1.74 м · пози', female: true, height: 1.74 },
  { id: 'female-04', name: 'Жінка · шкіряна куртка', meta: '1.76 м · пози', female: true, height: 1.76 },
  { id: 'female-09', name: 'Жінка · кардиган', meta: '1.73 м · пози', female: true, height: 1.73 },
  { id: 'male-02', name: 'Чоловік · светр', meta: '1.82 м · пози', female: false, height: 1.82 },
  { id: 'male-08', name: 'Чоловік · блакитна сорочка', meta: '1.83 м · пози', female: false, height: 1.83 },
  { id: 'male-12', name: 'Чоловік · джинсова куртка', meta: '1.81 м · пози', female: false, height: 1.81 },
]

/** Файли моделей можуть бути не опубліковані — перевіряємо один раз, чи вони є на сайті. */
let available: Promise<boolean> | null = null
export function peopleAvailable(): Promise<boolean> {
  available ??= fetch(import.meta.env.BASE_URL + 'models/people/' + PEOPLE[0].id + '.glb', { method: 'HEAD' })
    .then((r) => r.ok && !(r.headers.get('content-type') ?? '').includes('text/html'))
    .catch(() => false)
  return available
}
