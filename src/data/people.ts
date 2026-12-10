/** Вбудовані реалістичні моделі людей (3D-скани з текстурами, зі скелетом — пози працюють). */
export const PEOPLE = [
  { id: 'carla', name: 'Жінка · жакет', meta: '1.70 м · 3D-скан · пози', female: true, height: 1.7 },
  { id: 'claudia', name: 'Жінка · блуза', meta: '1.72 м · 3D-скан · пози', female: true, height: 1.72 },
  { id: 'eric', name: 'Чоловік · жилет', meta: '1.86 м · 3D-скан · пози', female: false, height: 1.86 },
]

/** Файли моделей можуть бути не опубліковані — перевіряємо один раз, чи вони є на сайті. */
let available: Promise<boolean> | null = null
export function peopleAvailable(): Promise<boolean> {
  available ??= fetch(import.meta.env.BASE_URL + 'models/people/' + PEOPLE[0].id + '.glb', { method: 'HEAD' })
    .then((r) => r.ok && !(r.headers.get('content-type') ?? '').includes('text/html'))
    .catch(() => false)
  return available
}
