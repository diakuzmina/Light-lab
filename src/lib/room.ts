import type { Studio } from '../store/scene'

/** Задня стіна циклорами (z), модель стоїть у z = 0. */
export const CYC_Z_BACK = -3

/** Центр приміщення по z. З циклорамою кімната тягнеться від задньої стіни; без неї модель — трохи за центром кімнати. */
export function roomCenterZ(st: Pick<Studio, 'roomDepth'> & { cyc?: boolean }) {
  return st.cyc === false ? st.roomDepth * 0.1 : CYC_Z_BACK + st.roomDepth / 2 - 1
}
